import { describe, expect, it } from 'vitest';
import { canSave, clarifyingQuestion, needsClarity, decideSubject, guessSubject, needsGuess, subjectGuidance, type Member, type ModelGuess, type RecentTurn } from './subject';

const zuri: Member = { id: 'z', name: 'Zuri Mwangi', age: 5, gender: 'girl' };
const amani: Member = { id: 'a', name: 'Amani', age: 8, gender: 'boy' };
const neema: Member = { id: 'n', name: 'Neema', age: 3, gender: 'girl' };
const juma: Member = { id: 'j', name: 'Juma', age: 11, gender: 'boy' };
const rehema: Member = { id: 'r', name: 'Rehema', age: 14, gender: 'girl' };

const NOW = new Date('2026-11-21T10:00:00.000Z');
const minutesAgo = (m: number) => new Date(NOW.getTime() - m * 60_000);
const turn = (role: 'parent' | 'coach', content: string, childId: string | null, m = 2): RecentTurn => ({ role, content, childId, at: minutesAgo(m) });
const decide = (message: string, family: Member[], turns: RecentTurn[] = [], guess?: ModelGuess | null) => decideSubject({ message, family, turns, now: NOW, guess });

describe('who a message is about', () => {
  it('uses the only child without asking', () => {
    const subject = decide('she would not eat', [zuri]);
    expect(subject.mode).toBe('only');
    expect(subject.children[0]!.id).toBe('z');
  });
  it('trusts a name in the message, even with a typo, and keeps two named children apart', () => {
    expect(decide('Zuri hit her brother', [zuri, amani])).toMatchObject({ mode: 'named', children: [{ id: 'z' }] });
    expect(decide('Amanni did not sleep', [zuri, amani])).toMatchObject({ mode: 'named', children: [{ id: 'a' }] });
    const both = decide('Zuri and Amani keep fighting', [zuri, amani]);
    expect(both.children.map((child) => child.id).sort()).toEqual(['a', 'z']);
  });
  it('lets a name override whoever was just being discussed', () => {
    const subject = decide('now Amani is the problem', [zuri, amani], [turn('parent', 'Zuri is clingy', 'z')]);
    expect(subject.children.map((child) => child.id)).toEqual(['a']);
  });
  it('carries on with the child just discussed when no name is used', () => {
    const subject = decide('she did it again this morning', [zuri, amani, neema], [turn('parent', 'Zuri screamed at bedtime', 'z'), turn('coach', 'That sounds tiring.', 'z')], { child: 'Zuri', basis: 'continuing', candidates: ['Zuri'] });
    expect(subject).toMatchObject({ mode: 'continuing', children: [{ id: 'z' }] });
    expect(canSave(subject)).toBe(true);
  });
  it('does not carry over a child discussed long ago', () => {
    const old = [turn('parent', 'Zuri screamed at bedtime', 'z', 600)];
    const subject = decide('she did it again', [zuri, amani], old, { child: 'Zuri', basis: 'continuing', candidates: ['Zuri'] });
    // The model says "continuing" but the thread is stale, so it is only a guess and must be confirmed.
    expect(subject.mode).toBe('inferred');
    expect(canSave(subject)).toBe(false);
  });
});

describe('a boy and a girl, and "she"', () => {
  it('guesses the girl from the pronoun but confirms, and saves nothing yet', () => {
    const subject = decide('she keeps refusing to share', [zuri, amani], [], { child: 'Zuri', basis: 'inferred', candidates: ['Zuri'] });
    expect(subject.mode).toBe('inferred');
    expect(subject.children[0]!.id).toBe('z');
    expect(canSave(subject)).toBe(false);
    expect(subjectGuidance(subject, [zuri, amani])).toMatch(/is this about Zuri\?/);
    expect(subjectGuidance(subject, [zuri, amani])).toMatch(/do NOT know anything about Zuri/);
  });
  it('a yes to "Is this about Zuri?" settles it without a model', () => {
    const subject = decide('yes', [zuri, amani], [turn('parent', 'she keeps refusing to share', null, 3), turn('coach', 'Is this about Zuri?', null, 2)]);
    expect(subject).toMatchObject({ mode: 'continuing', children: [{ id: 'z' }] });
  });
  it('a bare yes is not taken as a child when the coach named two', () => {
    const subject = decide('yes', [zuri, amani], [turn('coach', 'Is that Zuri or Amani?', null)]);
    expect(subject.mode).not.toBe('continuing');
  });
});

describe('five children and just "she"', () => {
  const family = [zuri, amani, neema, juma, rehema];
  it('asks, listing the children that could fit, and uses nothing', () => {
    const subject = decide('she refuses to go to school', family, [], { child: null, basis: 'inferred', candidates: ['Zuri', 'Neema', 'Rehema'] });
    expect(subject.mode).toBe('ask');
    expect(subject.candidates.map((child) => child.id)).toEqual(['z', 'n', 'r']);
    expect(canSave(subject)).toBe(false);
    const text = subjectGuidance(subject, family);
    expect(text).toMatch(/who are we talking about, Zuri, Neema or Rehema\?/);
    expect(text).toMatch(/Do NOT guess/);
  });
  it('asks about everyone when the model is unavailable and the message is about a child', () => {
    const subject = decide('he keeps hitting', family, []);
    expect(subject.mode).toBe('ask');
    expect(subject.candidates).toHaveLength(5);
  });
  it('treats a greeting as general talk', () => {
    expect(decide('hi', family).mode).toBe('general');
    expect(subjectGuidance(decide('hi', family), family)).toMatch(/not about one particular child/);
  });
  it('never trusts a model answer that is not in the family, or that picks while naming several', () => {
    expect(decide('she is rude', family, [], { child: 'Grace', basis: 'inferred', candidates: ['Grace'] }).mode).toBe('ask');
    expect(decide('she is rude', family, [], { child: 'Zuri', basis: 'inferred', candidates: ['Zuri', 'Neema'] }).mode).toBe('ask');
  });
  it('accepts "none" from the model as general talk when nothing is being discussed', () => {
    expect(decide('thanks, that helps', family, [], { child: null, basis: 'none', candidates: [] }).mode).toBe('general');
  });
});

describe('staying with the child being discussed', () => {
  const girls = [zuri, amani, neema, rehema];
  const thread = [turn('parent', 'Neema looks weak', null, 9), turn('coach', 'Which child is this?', null, 8), turn('parent', 'Neema', 'n', 7), turn('coach', 'Sorry Neema is unwell.', 'n', 6), turn('parent', 'yeah, low energy', 'n', 5), turn('coach', 'Try small meals.', 'n', 4)];
  it('keeps going with the same child for a follow-up, without asking the model or the parent', () => {
    expect(needsGuess("she doesn't eat very well either", girls, thread, NOW)).toBe(false);
    const subject = decide("she doesn't eat very well either", girls, thread, { child: null, basis: 'none', candidates: ['Zuri', 'Neema', 'Rehema'] });
    expect(subject).toMatchObject({ mode: 'continuing', children: [{ id: 'n' }] });
  });
  it('still follows the child after a long pause in the same chat', () => {
    const later = thread.map((item) => ({ ...item, at: new Date(item.at.getTime() - 2 * 3_600_000) }));
    expect(decide('she is also very tired', girls, later).mode).toBe('continuing');
  });
  it('moves off the child only on clear evidence', () => {
    // a pronoun of the other gender
    expect(needsGuess('he hit me today', girls, thread, NOW)).toBe(true);
    expect(decide('he hit me today', girls, thread).mode).not.toBe('continuing');
    // wording that points at another child
    expect(decide('my other child has a cough', girls, thread).mode).not.toBe('continuing');
    expect(decide('mtoto mwingine ana homa', girls, thread).mode).not.toBe('continuing');
    // a name always wins
    expect(decide('Rehema is the problem now', girls, thread).children.map((child) => child.id)).toEqual(['r']);
  });
});

describe('asking before answering', () => {
  const family = [zuri, amani, neema, juma];
  it('treats "none" from the model as a question when the message is about a child', () => {
    const subject = decide('yeah. He cries all morning', family, [turn('coach', 'Anything you want to talk about today?', null)], { child: null, basis: 'none', candidates: [] });
    expect(subject.mode).toBe('ask');
    expect(needsClarity(subject)).toBe(true);
  });
  it('writes the question in code, in both languages, and never gives advice', () => {
    const ask = decide('he cries all morning', family, [], { child: null, basis: 'none', candidates: [] });
    expect(clarifyingQuestion(ask, family, 'en')).toBe('I hear you. So I understand the context, who are we talking about: Zuri, Amani, Neema or Juma?');
    expect(clarifyingQuestion(ask, family, 'sw')).toMatch(/tunamzungumzia nani: Zuri, Amani, Neema au Juma?/);
    const guess = decide('she cries', [zuri, amani], [], { child: 'Zuri', basis: 'inferred', candidates: ['Zuri'] });
    expect(clarifyingQuestion(guess, [zuri, amani], 'en')).toBe('I hear you. So I understand the context, is this about Zuri?');
  });
});

describe('when the model is asked', () => {
  const family = [zuri, amani];
  it('only for several children, no name, and talk that points at a child', () => {
    expect(needsGuess('she is rude', family, [], NOW)).toBe(true);
    expect(needsGuess('hello', family, [], NOW)).toBe(false);
    expect(needsGuess('Zuri is rude', family, [], NOW)).toBe(false);
    expect(needsGuess('she is rude', [zuri], [], NOW)).toBe(false);
    expect(needsGuess('anakataa kula, mwanangu', family, [], NOW)).toBe(true);
  });
  it('treats a broken or silent model as no guess', async () => {
    const down = { async generate() { throw new Error('down'); } } as never;
    expect(await guessSubject(down, { message: 'she is rude', family, turns: [] })).toBeNull();
    const junk = { async generate() { return { text: 'not json' }; } } as never;
    expect(await guessSubject(junk, { message: 'she is rude', family, turns: [] })).toEqual({ child: null, basis: 'none', candidates: [] });
  });
});

describe('chat bubbles', () => {
  it('splits a reply into one bubble per idea, at most three, and keeps single paragraphs whole', async () => {
    const { splitBubbles } = await import('../conversation/turn');
    expect(splitBubbles('Just one thought.')).toEqual(['Just one thought.']);
    expect(splitBubbles('That sounds hard.\n\nTry ten quiet minutes.')).toEqual(['That sounds hard.', 'Try ten quiet minutes.']);
    expect(splitBubbles('a\n\nb\n\nc\n\nd')).toEqual(['a', 'b', 'c d']);
  });
  it('keeps the paragraph breaks when a long reply is trimmed', async () => {
    const { trimReply } = await import('../conversation/responder');
    const long = `${'Word '.repeat(30).trim()}.\n\n${'More '.repeat(30).trim()}.\n\n${'Extra '.repeat(30).trim()}.`;
    expect(trimReply(long)).toContain('\n\n');
  });
});
