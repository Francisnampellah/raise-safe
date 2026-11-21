import { describe, expect, it } from 'vitest';
import { decideNudge, isWakingHour, topicInterval, type NudgeState } from './rules';
import { composeNudge, fallbackNudge, pickTopic, TOPICS } from './compose';
import { registerPushToken, sendPush, TOKEN_PATTERN } from './push';
import { FOLLOW_UP_DELAY_MS, scheduleFollowUp } from './schedule';

// 10:00 in Dar es Salaam (UTC+3) on Monday 2026-11-23.
const MONDAY_10AM = new Date('2026-11-23T07:00:00.000Z');
const daysAgo = (days: number, from = MONDAY_10AM) => new Date(from.getTime() - days * 86_400_000);
const base = (over: Partial<NudgeState> = {}): NudgeState => ({
  now: MONDAY_10AM, rhythm: 'normal', timezone: 'Africa/Dar_es_Salaam', accountCreatedAt: daysAgo(30),
  lastSentAt: daysAgo(4), lastCheckInNudgeAt: null, unanswered: 0, dueFollowUp: null, weekly: null, ...over,
});

describe('when the coach may start a conversation', () => {
  it('stays quiet when muted', () => {
    expect(decideNudge(base({ rhythm: 'off', dueFollowUp: { id: 'f' } }))).toBeNull();
  });
  it('only speaks in waking hours, in the parent time zone', () => {
    expect(isWakingHour(new Date('2026-11-23T07:00:00.000Z'), 'Africa/Dar_es_Salaam')).toBe(true);
    expect(isWakingHour(new Date('2026-11-23T20:30:00.000Z'), 'Africa/Dar_es_Salaam')).toBe(false); // 23:30 local
    expect(isWakingHour(new Date('2026-11-23T04:30:00.000Z'), 'Africa/Dar_es_Salaam')).toBe(false); // 07:30 local
    expect(decideNudge(base({ now: new Date('2026-11-23T20:30:00.000Z') }))).toBeNull();
  });
  it('never sends two in a day', () => {
    expect(decideNudge(base({ lastSentAt: new Date(MONDAY_10AM.getTime() - 3 * 3_600_000), dueFollowUp: { id: 'f' } }))).toBeNull();
  });
  it('sends a conversation topic about every three days', () => {
    expect(decideNudge(base({ lastSentAt: daysAgo(2) }))).toBeNull();
    expect(decideNudge(base({ lastSentAt: daysAgo(3.1) }))).toEqual({ kind: 'topic' });
  });
  it('is gentler on the light rhythm', () => {
    expect(decideNudge(base({ rhythm: 'light', lastSentAt: daysAgo(4) }))).toBeNull();
    expect(decideNudge(base({ rhythm: 'light', lastSentAt: daysAgo(6.5) }))).toEqual({ kind: 'topic' });
  });
  it('asks about a plan before anything else, ahead of the topic rhythm', () => {
    expect(decideNudge(base({ lastSentAt: daysAgo(1), dueFollowUp: { id: 'f1' } }))).toEqual({ kind: 'followup', nudgeId: 'f1' });
  });
  it('anchors on the weekly check-in on the chosen day, from the chosen hour', () => {
    const weekly = { enabled: true, weekday: 1, hour: 8 };
    expect(decideNudge(base({ weekly, lastSentAt: daysAgo(1) }))).toEqual({ kind: 'checkin' });
    expect(decideNudge(base({ weekly: { ...weekly, hour: 12 }, lastSentAt: daysAgo(1) }))).toBeNull();
    expect(decideNudge(base({ weekly: { ...weekly, enabled: false }, lastSentAt: daysAgo(1) }))).toBeNull();
  });
  it('keeps the check-in open the next day if the daily cap held it back, but not a third day', () => {
    const weekly = { enabled: true, weekday: 0, hour: 8 }; // Sunday; today is Monday
    expect(decideNudge(base({ weekly, lastSentAt: daysAgo(2) }))).toEqual({ kind: 'checkin' });
    expect(decideNudge(base({ weekly: { ...weekly, weekday: 6 }, lastSentAt: daysAgo(2) }))).toBeNull();
  });
  it('does not repeat the check-in within the week', () => {
    expect(decideNudge(base({ weekly: { enabled: true, weekday: 1, hour: 8 }, lastCheckInNudgeAt: daysAgo(2), lastSentAt: daysAgo(2) }))).toBeNull();
  });
  it('backs off from a parent who is not replying, then stops', () => {
    expect(topicInterval('normal', 0)).toBe(3 * 86_400_000);
    expect(topicInterval('normal', 2)).toBe(6 * 86_400_000);
    expect(decideNudge(base({ unanswered: 2, lastSentAt: daysAgo(4) }))).toBeNull();
    expect(decideNudge(base({ unanswered: 2, lastSentAt: daysAgo(6.5) }))).toEqual({ kind: 'topic' });
    expect(decideNudge(base({ unanswered: 3, lastSentAt: daysAgo(30), dueFollowUp: { id: 'f' } }))).toBeNull();
  });
  it('lets a brand-new account settle in before the first message', () => {
    expect(decideNudge(base({ lastSentAt: null, accountCreatedAt: daysAgo(1) }))).toBeNull();
    expect(decideNudge(base({ lastSentAt: null, accountCreatedAt: daysAgo(3) }))).toEqual({ kind: 'topic' });
  });
});

describe('writing the message', () => {
  const context = { name: 'Amani Joseph', age: 5, interests: null, challenges: null, goals: null, language: 'en' } as never;
  it('has fixed wording in both languages for every kind', () => {
    for (const language of ['en', 'sw'] as const) {
      for (const kind of ['followup', 'checkin', 'topic'] as const) {
        const text = fallbackNudge(kind, language, { name: 'Amani Joseph', topic: TOPICS[0] });
        expect(text).toContain('Amani');
        expect(text).not.toContain('Joseph');
        expect(text.length).toBeGreaterThan(20);
      }
    }
    expect(fallbackNudge('followup', 'sw', { name: 'Amani' })).toMatch(/Mpango/);
  });
  it('picks a topic that fits the age', () => {
    for (let i = 0; i < 20; i++) expect(['colour', 'friends', 'funny', 'proud', 'brave', 'helper', 'kindness', 'mornings', 'worry']).toContain(pickTopic(5, () => i / 20).key);
    expect(pickTopic(15, () => 0).ageMax).toBeGreaterThanOrEqual(15);
  });
  it('uses the model text, and the fixed wording if the model is missing, fails or says nothing useful', async () => {
    const ok = { async generate() { return { text: 'How did the bedtime plan go with Amani last night?' }; } } as never;
    expect(await composeNudge(ok, { kind: 'followup', language: 'en', context })).toEqual({ text: 'How did the bedtime plan go with Amani last night?', written: true });
    const down = { async generate() { throw new Error('down'); } } as never;
    expect((await composeNudge(down, { kind: 'followup', language: 'en', context })).written).toBe(false);
    expect((await composeNudge(undefined, { kind: 'checkin', language: 'sw', context })).text).toMatch(/Amani/);
    const empty = { async generate() { return { text: ' ' }; } } as never;
    expect((await composeNudge(empty, { kind: 'topic', language: 'en', context })).written).toBe(false);
  });
});

describe('push delivery', () => {
  const VALID = 'ExponentPushToken[abcdefghij1234567890]';
  const fakeDb = (devices: { id: string; token: string }[]) => {
    const updates: { id: string; data: Record<string, unknown> }[] = [];
    const upserts: unknown[] = [];
    return {
      updates, upserts,
      db: {
        pushToken: {
          findMany: async () => devices,
          update: async (args: { where: { id: string }; data: Record<string, unknown> }) => { updates.push({ id: args.where.id, data: args.data }); },
          upsert: async (args: unknown) => { upserts.push(args); },
        },
      } as never,
    };
  };
  const expo = (tickets: unknown[], sink: { body?: unknown[] } = {}) => (async (_url: string, init?: RequestInit) => {
    sink.body = JSON.parse(String(init?.body));
    return new Response(JSON.stringify({ data: tickets }), { status: 200 });
  }) as unknown as typeof fetch;

  it('only accepts Expo push tokens', async () => {
    expect(TOKEN_PATTERN.test(VALID)).toBe(true);
    expect(TOKEN_PATTERN.test('not-a-token')).toBe(false);
    const { db, upserts } = fakeDb([]);
    expect(await registerPushToken(db, { userId: 'u', token: 'nope', platform: 'ios' })).toBe(false);
    expect(await registerPushToken(db, { userId: 'u', token: VALID, platform: 'android' })).toBe(true);
    expect(upserts).toHaveLength(1);
  });
  it('sends a generic message that never contains the coach text, and counts accepted devices', async () => {
    const { db } = fakeDb([{ id: 'd1', token: VALID }, { id: 'd2', token: 'ExponentPushToken[zzzzzzzzzz9999999999]' }]);
    const sink: { body?: unknown[] } = {};
    const result = await sendPush(db, 'u', 'sw', { type: 'coach_message', childId: 'c' }, expo([{ status: 'ok' }, { status: 'error', details: { error: 'MessageRateExceeded' } }], sink));
    expect(result).toEqual({ sent: 1 });
    expect(JSON.stringify(sink.body)).toContain('Kocha wako amekutumia ujumbe');
  });
  it('stops using a device the push service says is gone', async () => {
    const { db, updates } = fakeDb([{ id: 'd1', token: VALID }]);
    await sendPush(db, 'u', 'en', {}, expo([{ status: 'error', details: { error: 'DeviceNotRegistered' } }]));
    expect(updates[0]?.data.disabledAt).toBeInstanceOf(Date);
  });
  it('does nothing without devices, and never throws if the service is down', async () => {
    expect(await sendPush(fakeDb([]).db, 'u', 'en', {})).toEqual({ sent: 0 });
    const boom = (async () => { throw new Error('network'); }) as unknown as typeof fetch;
    expect(await sendPush(fakeDb([{ id: 'd', token: VALID }]).db, 'u', 'en', {}, boom)).toEqual({ sent: 0 });
  });
});

describe('scheduling a follow-up', () => {
  it('replaces an unsent follow-up for the same child and sets the due time', async () => {
    const created: { data: { dueAt: Date; kind: string; planId: string } }[] = [];
    const superseded: unknown[] = [];
    const db = { nudge: { updateMany: async (args: unknown) => { superseded.push(args); }, create: async (args: { data: { dueAt: Date; kind: string; planId: string } }) => { created.push(args); } } } as never;
    const from = new Date('2026-11-23T07:00:00.000Z');
    await scheduleFollowUp(db, { userId: 'u', childId: 'c', planId: 'p', from });
    expect(superseded).toHaveLength(1);
    expect(created[0]!.data).toMatchObject({ kind: 'followup', planId: 'p' });
    expect(created[0]!.data.dueAt.getTime() - from.getTime()).toBe(FOLLOW_UP_DELAY_MS);
  });
});

describe('what the coach is told about a message it started', async () => {
  const { nudgeGuidance } = await import('../conversation/responder');
  it('says nothing when the coach did not start the chat', () => {
    expect(nudgeGuidance(undefined)).toBe('');
  });
  it('asks for the whole check-in before saving, and no plan', () => {
    const text = nudgeGuidance({ kind: 'checkin' });
    expect(text).toMatch(/save_check_in/);
    expect(text).toMatch(/ONCE/);
    expect(text).toMatch(/Do not make a plan/);
  });
  it('treats the reply to a follow-up as the answer about the plan', () => {
    expect(nudgeGuidance({ kind: 'followup' })).toMatch(/rate_plan/);
  });
});
