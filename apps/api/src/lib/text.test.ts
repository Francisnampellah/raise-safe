import { describe, expect, it } from 'vitest';
import { plainDashes } from './text';
import { latenessGuidance, trimReply } from '../features/conversation/responder';
import { PERSONA_SECTIONS } from '../features/coach/persona';

describe('writing like a person', () => {
  it('turns long dashes into commas', () => {
    expect(plainDashes('Thanks \u2014 glad it is steady.')).toBe('Thanks, glad it is steady.');
    expect(plainDashes('Good\u2014really good')).toBe('Good, really good');
    expect(plainDashes('Open 8 \u2013 5 today \u2013 nice')).toBe('Open 8, 5 today, nice');
    expect(plainDashes('Ages 2\u20133 are tough')).toBe('Ages 2\u20133 are tough');
  });
  it('is applied to every coach reply', () => {
    expect(trimReply('Thanks \u2014 glad it is steady.')).toBe('Thanks, glad it is steady.');
  });
  it('tells the coach to answer a late hello with a short sorry and nothing else', () => {
    const text = latenessGuidance({ minutes: 90 }, 'en');
    expect(text).toMatch(/only a greeting/);
    expect(text).toMatch(/do not ask whether anything has changed/);
  });
  it('keeps the coach from reciting the child back or pushing plans', () => {
    expect(PERSONA_SECTIONS.VOICE).toMatch(/Never use long dashes/);
    expect(PERSONA_SECTIONS.VOICE).toMatch(/Let the parent lead/);
    expect(PERSONA_SECTIONS.TOOLS).toMatch(/Never offer one after a greeting/);
  });
});
