/** Prints how the coach opens a chat and how it asks which child, using the real model. Output goes to evals/voice-report.txt. */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { describe, it } from 'vitest';
import { coachResponder, type CoachingContext } from '../src/features/conversation/responder';
import { createOpenAiProvider } from '../src/features/ai/openai';
import { DEFAULT_MODELS } from '../src/features/ai/router';
import { acceptableClarification, decideSubject, subjectGuidance, type Member } from '../src/features/coach/subject';
import { splitBubbles } from '../src/features/conversation/turn';

const key = process.env.OPENAI_API_KEY ?? (existsSync('.dev.vars') ? /OPENAI_API_KEY="?([^"\r\n]+)/.exec(readFileSync('.dev.vars', 'utf8'))?.[1] : undefined);
const family: Member[] = [{ id: 'z', name: 'Zuri', age: 5, gender: 'girl' }, { id: 'a', name: 'Amani', age: 8, gender: 'boy' }, { id: 'n', name: 'Neema', age: 3, gender: 'girl' }];
const base = (over: Partial<CoachingContext>): CoachingContext => ({ name: 'Zuri', age: 5, gender: 'girl', interests: null, challenges: null, goals: null, siblings: [], language: 'en', ...over });

describe.skipIf(!key)('voice', () => {
  const provider = createOpenAiProvider({ apiKey: key!, model: DEFAULT_MODELS.coach, timeoutMs: 40_000, retries: 1 });
  it('writes samples', async () => {
    const out: string[] = [];
    const run = async (label: string, message: string, over: Partial<CoachingContext> = {}, history: CoachingContext['history'] = []) => {
      const reply = await coachResponder.reply(message, base({ parentMessage: message, history, ...over }), provider);
      out.push(`## ${label}\n> ${message}\n${splitBubbles(reply.content).map((b) => `[bubble] ${b}`).join('\n')}\n`);
      return reply;
    };
    await run('greeting', 'hi', { subjectMode: 'general', canSaveFacts: false, focusNames: [], subjectGuidance: subjectGuidance({ mode: 'general', children: [], candidates: [] }, family) });
    await run('greeting reply, all fine', 'I am fine', { subjectMode: 'general', canSaveFacts: false, focusNames: [], subjectGuidance: subjectGuidance({ mode: 'general', children: [], candidates: [] }, family) }, [{ role: 'parent', content: 'hi' }, { role: 'coach', content: 'Hey, how are the kids?' }]);
    const ask = decideSubject({ message: 'he has been crying all week', family, turns: [], now: new Date(), guess: { child: null, basis: 'none', candidates: [] } });
    const reply = await run('asking which child', 'he has been crying all week', { subjectMode: 'ask', canSaveFacts: false, focusNames: [], subjectGuidance: subjectGuidance(ask, family) });
    out.push(`acceptable: ${acceptableClarification(reply.content, ask, family)}\n`);
    await run('advice after the child is known', 'Neema', { subjectMode: 'continuing', canSaveFacts: true, name: 'Neema', age: 3, gender: 'girl', focusNames: ['Neema'] }, [{ role: 'parent', content: 'he has been crying all week' }, { role: 'coach', content: 'That sounds really hard. So I understand the context, who are we talking about?' }]);
    writeFileSync('evals/voice-report.txt', out.join('\n'));
  }, 180_000);
});
