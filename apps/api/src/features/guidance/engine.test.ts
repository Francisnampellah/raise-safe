import { describe, expect, it } from 'vitest';
import { parsePlan, writePlan } from './engine';
import { rankMemories } from '../conversation/context';
import { createSafetyEscalationReply } from '../safety/escalation';
import type { ChatModelProvider, CoachingContext } from '../conversation/responder';

const context = { name: 'Amani', age: 6, gender: 'boy', interests: 'drawing', challenges: 'bedtime', goals: 'calmer evenings', history: [], recentFeedback: [], memories: [] } as unknown as CoachingContext;
const good = '{"daily_focus":"Calm evening","activity":"Draw together for ten minutes.","conversation_starter":"What did you draw?","reflection":"What helped him settle?"}';

describe('plan engine', () => {
  it('parses a complete model answer and keeps the safety note', () => {
    const plan = parsePlan(good, context, 'en');
    expect(plan?.activity).toBe('Draw together for ten minutes.');
    expect(plan?.safetyNote).toBeTruthy();
  });
  it('rejects an incomplete answer', () => {
    expect(parsePlan('{"daily_focus":"x"}', context, 'en')).toBeNull();
    expect(parsePlan('not json', context, 'en')).toBeNull();
  });
  it('returns null when the model throws, so the caller falls back to the template', async () => {
    const down: ChatModelProvider = { async generate() { throw new Error('down'); } } as ChatModelProvider;
    expect(await writePlan(down, context, { language: 'en', candidates: [] })).toBeNull();
    const ok: ChatModelProvider = { async generate() { return { text: good }; } } as ChatModelProvider;
    expect((await writePlan(ok, context, { language: 'en', candidates: [] }))?.dailyFocus).toBe('Calm evening');
  });
});

describe('memory ranking', () => {
  const notes = Array.from({ length: 12 }, (_, i) => ({ note: i === 11 ? 'Loves swimming at the lake' : `Note number ${i} about something else` }));
  it('returns everything when under the limit', () => {
    expect(rankMemories(notes.slice(0, 5), 'swimming')).toHaveLength(5);
  });
  it('brings an old, relevant fact into the set', () => {
    expect(rankMemories(notes, 'he wants to go swimming', 8).map((m) => m.note)).toContain('Loves swimming at the lake');
  });
});

describe('safety wording', () => {
  it('says the provider did not see a keyword-stopped message', () => {
    expect(createSafetyEscalationReply('en').why).toContain('did not send it');
  });
  it('admits the provider saw a message the AI screen caught', () => {
    expect(createSafetyEscalationReply('en', { sentToModel: true }).why).toContain('did see it');
  });
});
