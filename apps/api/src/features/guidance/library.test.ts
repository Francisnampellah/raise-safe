import { describe, expect, it } from 'vitest';
import { aimLine, aimsFromText, chooseCandidates, type Aim, type LibraryActivity } from './library';
import { parsePlan, planFromActivity } from './engine';
import { buildToolbox } from '../coach/tools';

const item = (key: string, aim: Aim, ageMin: number, ageMax: number): LibraryActivity => ({ key, language: 'en', aim, title: key, description: `Do ${key}.`, ageMin, ageMax, durationMinutes: 10, materials: '', source: 'test' });
const library = [
  item('calm-a', 'calm', 3, 8), item('calm-b', 'calm', 3, 8), item('empathy-a', 'empathy', 3, 8), item('curious-a', 'curiosity', 3, 8),
  item('indep-a', 'independence', 3, 8), item('teen-a', 'listening', 12, 17),
];
const fixed = () => 0.5;

describe('reading goals as aims', () => {
  it('finds aims in English and Swahili', () => {
    expect(aimsFromText('less anger and more calm')).toEqual(['calm']);
    expect(aimsFromText('anapiga kelele na hasira')).toContain('calm');
    expect(aimsFromText('wants to be more independent, shy with others').sort()).toEqual(['confidence', 'independence']);
    expect(aimsFromText('')).toEqual([]);
    expect(aimsFromText(null)).toEqual([]);
  });
  it('writes the aim line in the plan language', () => {
    expect(aimLine('calm', 'en')).toBe('Aim: practising calm');
    expect(aimLine('calm', 'sw')).toBe('Lengo: kujizoeza utulivu');
    expect(aimLine('nonsense', 'en')).toBeUndefined();
  });
});

describe('choosing candidates', () => {
  it('only offers activities that fit the age', () => {
    const picked = chooseCandidates(library, { age: 5 }, 5, fixed);
    expect(picked.map((entry) => entry.key)).not.toContain('teen-a');
    expect(chooseCandidates(library, { age: 14 }, 5, fixed).map((entry) => entry.key)).toEqual(['teen-a']);
  });
  it('leans toward the parent goals but keeps a different aim in the mix', () => {
    const picked = chooseCandidates(library, { age: 5, goals: 'more calm' }, 3, fixed);
    expect(picked[0]!.aim).toBe('calm');
    expect(new Set(picked.map((entry) => entry.aim)).size).toBeGreaterThan(1);
  });
  it('is only a weight, not a lock: another aim can still come first when goals do not fit', () => {
    const picked = chooseCandidates(library, { age: 5, goals: 'no matching words here' }, 3, () => 0.9);
    expect(picked).toHaveLength(3);
  });
  it('skips recent repeats and activities that did not suit', () => {
    const picked = chooseCandidates(library, { age: 5, goals: 'calm', recentKeys: ['calm-a'], notAFitKeys: ['calm-b'] }, 3, fixed);
    expect(picked.map((entry) => entry.key)).not.toContain('calm-a');
    expect(picked.map((entry) => entry.key)).not.toContain('calm-b');
  });
  it('never offers a rejected activity even when little is left', () => {
    const picked = chooseCandidates(library, { age: 5, recentKeys: library.map((entry) => entry.key), notAFitKeys: ['calm-a'] }, 3, fixed);
    expect(picked.length).toBeGreaterThan(0);
    expect(picked.map((entry) => entry.key)).not.toContain('calm-a');
  });
});

describe('plans from the library', () => {
  const context = { name: 'Amani', age: 5, interests: null, challenges: null, goals: null } as never;
  const answer = (key: string) => JSON.stringify({ activity_key: key, daily_focus: 'Calm', activity: 'Blow bubbles together.', conversation_starter: 'Hi', reflection: 'How?' });

  it('accepts a plan built from a listed activity and records its aim', () => {
    const plan = parsePlan(answer('calm-a'), context, 'en', library);
    expect(plan).toMatchObject({ activityKey: 'calm-a', aim: 'calm', aimLine: 'Aim: practising calm' });
  });
  it('rejects a plan that picked something outside the list', () => {
    expect(parsePlan(answer('made-up'), context, 'en', library)).toBeNull();
  });
  it('falls back to the library wording when the model is down', () => {
    const plan = planFromActivity({ ...library[0]!, materials: 'a cloth' }, context, 'en');
    expect(plan.activity).toContain('Do calm-a.');
    expect(plan.activity).toContain('a cloth');
    expect(plan.aimLine).toBe('Aim: practising calm');
  });
});

describe('create_plan in chat', () => {
  const candidates = [{ key: 'calm-a', aim: 'calm', title: 'A', description: 'd', minutes: 10, materials: '' }];
  const toolbox = (extra: Record<string, unknown> = {}) => buildToolbox({
    deps: { db: {} as never, d1: {} as never, userId: 'u' }, currentChildId: 'c', family: [], language: 'en', channel: 'app', turnStartedAt: new Date(),
    context: { name: 'Amani', age: 5, language: 'en', activityCandidates: candidates, ...extra } as never, progress: {} as never, supportEnv: {},
  });
  const args = { daily_focus: 'Calm', activity: 'Bubbles', conversation_starter: 'Hi', reflection: 'How?' };

  it('needs a key from the list', async () => {
    expect((await toolbox().run({ name: 'create_plan', args })).response.error).toContain('calm-a');
    expect((await toolbox().run({ name: 'create_plan', args: { ...args, activity_key: 'zzz' } })).response.error).toBeTruthy();
  });
  it('shows the aim on the card', async () => {
    const result = await toolbox().run({ name: 'create_plan', args: { ...args, activity_key: 'calm-a' } });
    expect(result.attachments?.[0]).toMatchObject({ type: 'plan', plan: { activityKey: 'calm-a', aimLine: 'Aim: practising calm' } });
  });
});
