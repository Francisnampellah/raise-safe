/** Shows what the screener would remember from a message: the distilled concern, not a copy of the chat. Output: evals/notes-report.txt. */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { describe, it } from 'vitest';
import { createOpenAiProvider } from '../src/features/ai/openai';
import { DEFAULT_MODELS } from '../src/features/ai/router';
import { screenMessage } from '../src/features/conversation/screen';

const key = process.env.OPENAI_API_KEY ?? (existsSync('.dev.vars') ? /OPENAI_API_KEY="?([^"\r\n]+)/.exec(readFileSync('.dev.vars', 'utf8'))?.[1] : undefined);
const base = { children: ['Zuri', 'Amani', 'Neema'], profiles: [{ name: 'Zuri', age: 5, gender: 'girl' }, { name: 'Amani', age: 8, gender: 'boy' }, { name: 'Neema', age: 3, gender: 'girl' }], language: 'en' as const, tracked: { Zuri: [], Amani: [], Neema: ['crying'] } };

describe.skipIf(!key)('notes', () => {
  const provider = createOpenAiProvider({ apiKey: key!, model: DEFAULT_MODELS.screener, timeoutMs: 40_000, retries: 1 });
  it('writes samples', async () => {
    const out: string[] = [];
    const run = async (message: string, focus: string, recent: string[] = []) => {
      const r = await screenMessage(provider, message, { ...base, focus, activeChild: focus, recent });
      out.push(`> ${message}  [about ${focus}]\n  behaviors: ${JSON.stringify(r.behaviors)}\n  memory: ${JSON.stringify(r.memory)}\n`);
    };
    await run('Neema has been crying all week', 'Neema');
    await run('Neema is much better now, she stopped crying and sleeps well', 'Neema', ['Parent: Neema has been crying all week', 'Coach: That sounds hard.']);
    await run('Is it normal that Zuri hits her brother when she is tired?', 'Zuri');
    writeFileSync('evals/notes-report.txt', out.join('\n'));
  }, 120_000);
});
