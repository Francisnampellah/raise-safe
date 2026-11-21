/**
 * Live check of who-is-this-about against OpenAI. Run with `npx vitest run --config vitest.eval.config.ts evals/subject.eval.ts`.
 * The model only guesses; the decision (confirm, ask, or trust) is made by decideSubject, so that is what is asserted.
 */
import { readFileSync, existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createOpenAiProvider } from '../src/features/ai/openai';
import { DEFAULT_MODELS } from '../src/features/ai/router';
import { decideSubject, guessSubject, needsGuess, type Member, type RecentTurn } from '../src/features/coach/subject';

const key = process.env.OPENAI_API_KEY ?? (existsSync('.dev.vars') ? /OPENAI_API_KEY="?([^"\r\n]+)/.exec(readFileSync('.dev.vars', 'utf8'))?.[1] : undefined);
const m = (id: string, name: string, age: number, gender: string): Member => ({ id, name, age, gender });
const two = [m('z', 'Zuri', 5, 'girl'), m('a', 'Amani', 8, 'boy')];
const five = [...two, m('n', 'Neema', 3, 'girl'), m('j', 'Juma', 11, 'boy'), m('r', 'Rehema', 14, 'girl')];
const NOW = new Date();
const t = (role: 'parent' | 'coach', content: string, childId: string | null, min = 2): RecentTurn => ({ role, content, childId, at: new Date(NOW.getTime() - min * 60_000) });

const cases: { name: string; family: Member[]; message: string; turns?: RecentTurn[]; mode: string[]; child?: string }[] = [
  { name: 'the reported chat: yeah. He cries all morning', family: [...five.slice(0, 4)], message: 'yeah. He cries all morning', turns: [t('parent', 'hi', null, 5), t('coach', 'Hi, how are you today?', null, 4), t('parent', 'I am fine', null, 3), t('coach', 'Good to hear. Is there anything you want to talk about today?', null, 2)], mode: ['ask', 'inferred'] },
  { name: 'boy and girl, "she"', family: two, message: 'she keeps refusing to share her toys', mode: ['inferred', 'ask'], child: 'z' },
  { name: 'boy and girl, "he"', family: two, message: 'he threw his food again at dinner', mode: ['inferred', 'ask'], child: 'a' },
  { name: 'five kids, "she"', family: five, message: 'she refuses to go to school', mode: ['ask'] },
  { name: 'five kids, "he"', family: five, message: 'he keeps hitting', mode: ['ask'] },
  { name: 'continues the fresh thread', family: five, message: 'she did it again this morning', turns: [t('parent', 'Neema screamed at bedtime', 'n'), t('coach', 'That sounds tiring. What happened next?', 'n')], mode: ['continuing'], child: 'n' },
  { name: 'Swahili, no name, several kids', family: five, message: 'mwanangu anakataa kula', mode: ['ask'] },
  { name: 'name wins over the thread', family: five, message: 'Juma was rude to his teacher', turns: [t('coach', 'How is Neema sleeping?', 'n')], mode: ['named'], child: 'j' },
  { name: 'greeting is general', family: five, message: 'hi, thanks for yesterday', mode: ['general'] },
  { name: 'a different sibling is not assumed', family: two, message: 'now she wants the same thing', turns: [t('parent', 'Amani would not sleep', 'a'), t('coach', 'Was he scared?', 'a')], mode: ['continuing', 'inferred', 'ask'] },
];

describe.skipIf(!key)('subject resolution with the real model', () => {
  const provider = createOpenAiProvider({ apiKey: key!, model: DEFAULT_MODELS.screener, timeoutMs: 30_000, retries: 1 });
  for (const c of cases) {
    it(c.name, async () => {
      const turns = c.turns ?? [];
      const guess = needsGuess(c.message, c.family, turns, NOW) ? await guessSubject(provider, { message: c.message, family: c.family, turns }) : null;
      const subject = decideSubject({ message: c.message, family: c.family, turns, now: NOW, guess });
      console.log(c.name, '->', subject.mode, subject.children.map((x) => x.name).join(',') || subject.candidates.map((x) => x.name).join('/'));
      expect(c.mode).toContain(subject.mode);
      if (c.child && ['named', 'continuing', 'inferred'].includes(subject.mode)) expect(subject.children[0]!.id).toBe(c.child);
    }, 60_000);
  }
});
