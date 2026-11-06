import { describe, expect, it } from 'vitest';
import { createDailyGuidance } from './plan';

describe('createDailyGuidance', () => {
  it('uses saved goals, challenges, interests, and age in a practical plan', () => {
    const guidance = createDailyGuidance({
      name: 'Amani',
      age: 7,
      interests: 'drawing dragons',
      challenges: 'bedtime transitions',
      goals: 'feel more confident at school',
    });

    expect(guidance.dailyFocus).toContain('feel more confident at school');
    expect(guidance.dailyFocus).toContain('7-year-old');
    expect(guidance.activity).toContain('drawing dragons');
    expect(guidance.conversationStarter).toContain('bedtime transitions');
  });

  it('provides supportive defaults for a minimal profile', () => {
    const guidance = createDailyGuidance({ name: 'Kai', age: null, interests: null, challenges: null, goals: null });

    expect(guidance.dailyFocus).toContain('Kai');
    expect(guidance.activity).toContain('choice between two simple activities');
  });

  it('writes the whole plan in Swahili when asked', () => {
    const guidance = createDailyGuidance({
      name: 'Amani',
      age: 7,
      interests: 'kuchora',
      challenges: 'kukataa kulala',
      goals: 'kujiamini shuleni',
    }, 'sw');

    expect(guidance.dailyFocus).toContain('Leo, saidia Amani');
    expect(guidance.dailyFocus).toContain('miaka 7');
    expect(guidance.activity).toContain('kuchora');
    expect(guidance.conversationStarter).toContain('kukataa kulala');
    expect(guidance.safetyNote).toContain('Weka mpango huu');
  });
});
