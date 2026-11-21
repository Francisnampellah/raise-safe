import { describe, expect, it } from 'vitest';
import { assessMilestones, MILESTONES, pickMilestoneQuestion, relevantMilestones } from './milestones';
import { milestonesFor } from './milestoneStore';
import { milestoneGuidance } from '../conversation/responder';

describe('milestone list', () => {
  it('has unique keys, both languages, and a concern threshold after the usual age', () => {
    expect(new Set(MILESTONES.map((m) => m.key)).size).toBe(MILESTONES.length);
    for (const m of MILESTONES) {
      expect(m.en.length).toBeGreaterThan(3);
      expect(m.sw.length).toBeGreaterThan(3);
      expect(m.flagAfterMonths).toBeGreaterThan(m.byMonths);
    }
  });
  it('shows nothing without an age or for older children', () => {
    expect(relevantMilestones(null)).toEqual([]);
    expect(relevantMilestones(9)).toEqual([]);
    expect(relevantMilestones(2).length).toBeGreaterThan(0);
  });
});

describe('what is worth mentioning to a clinic', () => {
  it('says nothing when the parent has not answered, or when a child is still within the usual range', () => {
    expect(assessMilestones(2, [], 'en').watch).toEqual([]);
    expect(assessMilestones(1, [{ key: 'walks-alone', status: 'not_yet' }], 'en').watch).toEqual([]);
  });
  it('mentions a "not yet" only well past the usual age, using the youngest the child could be', () => {
    expect(assessMilestones(2, [{ key: 'walks-alone', status: 'not_yet' }], 'en').watch).toEqual([{ key: 'walks-alone', text: 'Walks on their own', reason: 'past_typical' }]);
    expect(assessMilestones(2, [{ key: 'runs', status: 'not_yet' }], 'en').watch).toEqual([]); // flags at 36 months
  });
  it('always mentions a lost skill, and never a skill the child has', () => {
    expect(assessMilestones(1, [{ key: 'first-words', status: 'lost' }], 'sw').watch[0]).toMatchObject({ reason: 'lost' });
    expect(assessMilestones(4, [{ key: 'walks-alone', status: 'achieved' }], 'en').watch).toEqual([]);
  });
});

describe('what the coach may ask', () => {
  it('never asks twice about the same milestone', () => {
    const answered = relevantMilestones(3).map((m) => m.key);
    expect(pickMilestoneQuestion(3, answered)).toBeNull();
    const ask = milestonesFor(3, [{ key: 'runs', status: 'achieved' }], 'en').ask;
    expect(ask.length).toBeLessThanOrEqual(12);
    expect(ask.map((a) => a.key)).not.toContain('runs');
  });
  it('tells the coach not to diagnose', () => {
    const text = milestoneGuidance({ ask: [{ key: 'runs', text: 'Runs' }], watch: [{ key: 'walks-alone', text: 'Walks', reason: 'past_typical' }] });
    expect(text).toMatch(/never a score or a diagnosis/);
    expect(text).toMatch(/Do NOT say anything is wrong/);
    expect(milestoneGuidance({ ask: [], watch: [] })).toBe('');
  });
});
