import { describe, expect, it } from 'vitest';
import { echoesPlan } from './screen';

const plan = 'At bedtime, ask Amani what weather his feelings are. Offer a calm corner with a cloth or cushion and drawing.';

describe('notes that repeat the coach plan', () => {
  it('drops a note copied from the plan', () => {
    expect(echoesPlan('Amani enjoys a calm bedtime corner with a cloth or cushion and drawing', plan)).toBe(true);
  });
  it('keeps a real fact the parent stated', () => {
    expect(echoesPlan('A night light helps him fall asleep', plan)).toBe(false);
  });
  it('keeps everything when there is no plan', () => {
    expect(echoesPlan('Amani enjoys a calm bedtime corner', null)).toBe(false);
  });
});
