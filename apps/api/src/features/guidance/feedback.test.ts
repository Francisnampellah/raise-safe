import { describe, expect, it } from 'vitest';
import { activityFeedbackSchema } from './feedback';

describe('activityFeedbackSchema', () => {
  it('accepts a transparent completion with an optional reflection', () => {
    expect(activityFeedbackSchema.parse({ status: 'helpful', note: 'The short drawing break helped.' })).toEqual({
      status: 'helpful',
      note: 'The short drawing break helped.',
    });
  });

  it('rejects unknown feedback states and overly long notes', () => {
    expect(activityFeedbackSchema.safeParse({ status: 'rating' }).success).toBe(false);
    expect(activityFeedbackSchema.safeParse({ status: 'completed', note: 'x'.repeat(501) }).success).toBe(false);
  });
});
