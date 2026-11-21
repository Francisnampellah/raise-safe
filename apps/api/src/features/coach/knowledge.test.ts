import { describe, expect, it } from 'vitest';
import { keywordHits, rankNotes, type KnowledgeNote } from './knowledge';

const note = (key: string, topic: string, keywords: string, ageMin = 2, ageMax = 8): KnowledgeNote => ({ key, source: 's', topic, keywords, note: `note ${key}`, ageMin, ageMax, reviewed: 0 });
const notes = [
  note('feel', 'feelings', 'upset|cry|tantrum'),
  note('tantrum-a', 'tantrums', 'tantrum|meltdown'),
  note('tantrum-b', 'tantrums', 'tantrum'),
  note('tantrum-c', 'tantrums', 'tantrum'),
  note('sleep', 'sleep', 'bedtime|sleep|lala'),
  note('teen', 'teenagers', 'phone|secret', 12, 17),
];

describe('knowledge retrieval', () => {
  it('matches topic words at the start of a word, in either language', () => {
    expect(keywordHits('bedtime|sleep', 'Bedtime is a struggle')).toBe(1);
    expect(keywordHits('lala', 'hataki kulala na lala')).toBe(1);
    expect(keywordHits('cry', 'a decrypted message')).toBe(0);
  });
  it('returns nothing when no topic word appears, so the prompt stays clean', () => {
    expect(rankNotes(notes, { age: 5, message: 'We went to the market today' })).toEqual([]);
  });
  it('only uses notes for the child age band', () => {
    expect(rankNotes(notes, { age: 5, message: 'she hides her phone and has secrets' })).toEqual([]);
    expect(rankNotes(notes, { age: 14, message: 'hides her phone' }).map((entry) => entry.key)).toEqual(['teen']);
  });
  it('limits the list and does not crowd one topic', () => {
    const picked = rankNotes(notes, { age: 4, message: 'big tantrum, upset and cry, then bedtime' }, 4);
    expect(picked.length).toBeLessThanOrEqual(4);
    expect(picked.filter((entry) => entry.topic === 'tantrums').length).toBeLessThanOrEqual(2);
    expect(picked.map((entry) => entry.key)).toContain('sleep');
  });
  it('needs the topic in the message, not only in the profile', () => {
    expect(rankNotes(notes, { age: 4, message: 'hello', challenges: 'tantrum every day' })).toEqual([]);
  });
});
