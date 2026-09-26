import { describe, expect, it } from 'vitest';
import { coachResponder } from './responder';

describe('coachResponder', () => {
  it('returns transparent, profile-based guidance with a safety boundary', () => {
    const reply = coachResponder.reply('How can we make bedtime easier?', {
      name: 'Amani', age: 7, interests: 'drawing', challenges: 'bedtime transitions', goals: 'feel settled at night',
      latestFeedback: { status: 'helpful', note: 'A short drawing break helped.' },
    });

    expect(reply.content).toContain('drawing');
    expect(reply.content).toContain('urgent safety concerns');
    expect(reply.why).toContain('bedtime easier');
    expect(reply.source).toContain('deterministic guidance');
  });
});
