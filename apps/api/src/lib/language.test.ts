import { describe, expect, it } from 'vitest';
import { asLanguage, detectLanguage, languageName } from './language';

describe('language detection', () => {
  it('reads English messages as English', () => {
    expect(detectLanguage('He keeps getting out of bed at night.')).toBe('en');
    expect(detectLanguage('How do I help my daughter share?')).toBe('en');
  });

  it('reads Swahili messages as Swahili', () => {
    expect(detectLanguage('Mtoto wangu analia kila usiku na hataki kulala.')).toBe('sw');
    expect(detectLanguage('Asante, nita Jaribu kesho.')).toBe('sw');
  });

  it('still switches on one unmistakable Swahili word in a short message', () => {
    expect(detectLanguage('Asante')).toBe('sw');
    expect(detectLanguage('Hapana')).toBe('sw');
  });

  it('keeps the current language for a message with no clues', () => {
    expect(detectLanguage('Ok', 'sw')).toBe('sw');
    expect(detectLanguage('Maya', 'en')).toBe('en');
  });

  it('follows the dominant language when a message mixes both', () => {
    expect(detectLanguage('Anapenda shule na anacheza na rafiki, but hamtaki kulala usiku.')).toBe('sw');
    expect(detectLanguage('He likes school and playing with his friends every day, lakini hataki kulala.')).toBe('en');
  });

  it('accepts only known language codes', () => {
    expect(asLanguage('sw')).toBe('sw');
    expect(asLanguage('en')).toBe('en');
    expect(asLanguage('fr')).toBe('en');
    expect(asLanguage(undefined, 'sw')).toBe('sw');
    expect(languageName('sw')).toBe('Swahili');
  });
});
