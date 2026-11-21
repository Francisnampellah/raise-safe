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

describe('a plan needs a request or a yes to an offer', async () => {
  const { planAllowed } = await import('../features/conversation/responder');
  const coach = (content: string) => [{ role: 'coach' as const, content }];
  it('refuses a plan after a bare yes to a general invitation', () => {
    expect(planAllowed('Yeah', coach("I'm here when you want to talk about Ivoni or anything else."))).toBe(false);
    expect(planAllowed('ok', [])).toBe(false);
    expect(planAllowed('it is the same', coach('How are things?'))).toBe(false);
  });
  it('allows one when the parent asks for it', () => {
    expect(planAllowed('can you give me a plan for bedtime', [])).toBe(true);
    expect(planAllowed('any ideas?', [])).toBe(true);
    expect(planAllowed('naomba mpango', [])).toBe(true);
  });
  it('allows one when the parent says yes to a plan the coach offered', () => {
    expect(planAllowed('yes please', coach('Want me to put together a small plan for this?'))).toBe(true);
    expect(planAllowed('sawa', coach('Ungependa mpango mdogo?'))).toBe(true);
    expect(planAllowed('yes', coach('Do you want to tell me more?'))).toBe(false);
  });
});

describe('a bare yes is not new information', async () => {
  const { turnGuidance } = await import('../features/conversation/responder');
  it('keeps the coach from giving advice after a bare yes', () => {
    expect(turnGuidance('ok', [{ role: 'coach', content: "I'm here when you're ready." }])).toMatch(/Do not give advice, ideas or a plan/);
  });
  it('lets a yes to an offered idea through', () => {
    expect(turnGuidance('yes', [{ role: 'coach', content: 'Would you like a couple of ideas?' }])).not.toMatch(/Do not give advice/);
  });
});
