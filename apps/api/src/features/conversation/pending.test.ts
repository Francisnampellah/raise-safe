import { beforeEach, describe, expect, it, vi } from 'vitest';
import { processPending } from './pending';
import { clientIp, hitLimit } from '../../lib/rateLimit';
import { coachResponder, describeDelay, latenessGuidance, type CoachingContext } from './responder';

const turn = vi.hoisted(() => ({ runTurn: vi.fn(), storeCoachReply: vi.fn() }));
vi.mock('./turn', () => ({ runTurn: turn.runTurn, storeCoachReply: turn.storeCoachReply }));

type Row = { id: string; content: string; createdAt: Date; pending: number; claimed: boolean; conversation: unknown };
const conversation = { id: 'c1', userId: 'u1', childId: 'k1', summary: null, summarizedMessages: 0, child: { name: 'Amani' } };

function fakeDb(rows: Row[]) {
  const updates: { id: string; data: Record<string, unknown> }[] = [];
  const db = {
    conversationMessage: {
      findMany: async () => rows.filter((row) => row.pending > 0).sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime()),
      updateMany: async ({ where }: { where: { id: string } }) => {
        const row = rows.find((item) => item.id === where.id);
        if (!row || row.pending === 2) return { count: 0 };
        row.pending = 2;
        return { count: 1 };
      },
      update: async ({ where, data }: { where: { id: string }; data: { pending: number } }) => {
        const row = rows.find((item) => item.id === where.id)!;
        row.pending = data.pending;
        updates.push({ id: where.id, data });
        return row;
      },
      count: async () => rows.filter((row) => row.pending > 0).length,
    },
  };
  return { db, updates };
}

const deps = (db: unknown) => ({ db: db as never, d1: {} as never, router: {} as never, defer: () => undefined });
const message = (id: string, minutesAgo: number): Row => ({ id, content: `message ${id}`, createdAt: new Date(Date.now() - minutesAgo * 60_000), pending: 1, claimed: false, conversation });
const answered = { kind: 'answered', reply: { content: 'Sorry for the delay.', source: 's', why: 'w', attachments: [] }, flagged: false, notes: 'on' };

describe('processing delayed messages', () => {
  beforeEach(() => { turn.runTurn.mockReset(); turn.storeCoachReply.mockReset(); });

  it('answers waiting messages oldest first and marks them done', async () => {
    const rows = [message('b', 5), message('a', 60)];
    const { db } = fakeDb(rows);
    const order: string[] = [];
    turn.runTurn.mockImplementation(async (_d, input) => { order.push(input.message); return answered; });
    const result = await processPending(deps(db));
    expect(order).toEqual(['message a', 'message b']);
    expect(result).toEqual({ processed: 2, remaining: 0 });
    expect(rows.every((row) => row.pending === 0)).toBe(true);
    expect(turn.runTurn.mock.calls[0][1]).toMatchObject({ late: true, sentAt: rows[1].createdAt });
  });

  it('stops at the first message that still cannot be answered and keeps it waiting', async () => {
    const rows = [message('a', 60), message('b', 5)];
    const { db } = fakeDb(rows);
    turn.runTurn.mockResolvedValue({ kind: 'unavailable' });
    const result = await processPending(deps(db));
    expect(turn.runTurn).toHaveBeenCalledTimes(1);
    expect(result).toEqual({ processed: 0, remaining: 2 });
    expect(rows[0].pending).toBe(1);
    expect(turn.storeCoachReply).not.toHaveBeenCalled();
  });

  it('treats an error while answering like an outage, not a loss', async () => {
    const rows = [message('a', 10)];
    const { db } = fakeDb(rows);
    turn.runTurn.mockRejectedValue(new Error('boom'));
    const result = await processPending(deps(db));
    expect(result.remaining).toBe(1);
    expect(rows[0].pending).toBe(1);
  });

  it('skips a message another worker already claimed', async () => {
    const rows = [message('a', 10)];
    const { db } = fakeDb(rows);
    rows[0].pending = 2; // claimed elsewhere between the read and the claim
    const original = db.conversationMessage.findMany;
    db.conversationMessage.findMany = async () => rows.map((row) => ({ ...row }));
    void original;
    const result = await processPending(deps(db));
    expect(turn.runTurn).not.toHaveBeenCalled();
    expect(result.processed).toBe(0);
  });
});

describe('late-message steering', () => {
  const context = { name: 'Amani', age: 6 } as unknown as CoachingContext;

  it('describes how late the message is in words, in both languages', () => {
    expect(describeDelay(20, 'en')).toBe('20 minutes ago');
    expect(describeDelay(180, 'en')).toBe('3 hours ago');
    expect(describeDelay(60 * 24 * 3, 'en')).toBe('3 days ago');
    expect(describeDelay(180, 'sw')).toBe('saa 3 zilizopita');
  });

  it('asks for a short sorry, matches the size of the message, and only checks for change when it matters', () => {
    const line = latenessGuidance({ minutes: 180 }, 'en');
    expect(line).toContain('3 hours ago');
    expect(line).toMatch(/sorry for the wait/);
    expect(line).toMatch(/still the same/);
    expect(latenessGuidance(undefined, 'en')).toBe('');
  });

  it('puts the steering line into the request only for late messages', async () => {
    const seen: string[] = [];
    const provider = { async generate(request: { system: string }) { seen.push(request.system); return { text: 'ok' }; } };
    await coachResponder.reply('hi', context, provider as never);
    await coachResponder.reply('hi', { ...context, lateness: { minutes: 90 } }, provider as never);
    expect(seen[0]).not.toContain('THIS MESSAGE IS LATE');
    expect(seen[1]).toContain('THIS MESSAGE IS LATE');
  });

  it('marks a reply unavailable instead of faking one when there is no model', async () => {
    expect((await coachResponder.reply('hi', context, undefined)).unavailable).toBe(true);
    const down = { async generate() { throw new Error('down'); } };
    expect((await coachResponder.reply('hi', context, down as never)).unavailable).toBe(true);
    const up = { async generate() { return { text: 'Here you go.' }; } };
    expect((await coachResponder.reply('hi', context, up as never)).unavailable).toBeUndefined();
  });
});

describe('per-IP limits', () => {
  it('reads the client address from the usual headers', () => {
    expect(clientIp(new Headers({ 'cf-connecting-ip': '1.1.1.1', 'x-forwarded-for': '2.2.2.2' }))).toBe('1.1.1.1');
    expect(clientIp(new Headers({ 'x-forwarded-for': '2.2.2.2, 3.3.3.3' }))).toBe('2.2.2.2');
    expect(clientIp(new Headers())).toBe('unknown');
  });

  it('allows up to the limit within a window and then refuses', async () => {
    const counts = new Map<string, number>();
    const db = { rateLimit: { upsert: async ({ create, where }: { create: { key: string; windowStart: string }; where: unknown }) => {
      const id = `${create.key}|${create.windowStart}`;
      counts.set(id, (counts.get(id) ?? 0) + 1);
      void where;
      return { count: counts.get(id)! };
    } } };
    const at = new Date('2026-11-21T10:10:00Z');
    const results = [];
    for (let i = 0; i < 4; i++) results.push((await hitLimit(db as never, 'chat:abc', 3, 3_600_000, at)).allowed);
    expect(results).toEqual([true, true, true, false]);
    // A new window starts fresh.
    expect((await hitLimit(db as never, 'chat:abc', 3, 3_600_000, new Date('2026-11-21T11:01:00Z'))).allowed).toBe(true);
  });
});
