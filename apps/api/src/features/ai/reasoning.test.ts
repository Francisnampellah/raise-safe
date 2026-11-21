import { describe, expect, it } from 'vitest';
import { createOpenAiProvider } from './openai';
import { createAiRouter, taskSettings } from './router';

const bodyFor = async (model: string, reasoningEffort?: 'minimal' | 'low') => {
  let sent: Record<string, unknown> = {};
  const fetchImpl = (async (_url: string, init?: RequestInit) => {
    sent = JSON.parse(String(init?.body));
    return new Response(JSON.stringify({ choices: [{ message: { content: 'ok' }, finish_reason: 'stop' }] }), { status: 200 });
  }) as unknown as typeof fetch;
  await createOpenAiProvider({ apiKey: 'k', model, reasoningEffort, timeoutMs: 5000, retries: 0, fetchImpl }).generate({ system: 's', prompt: 'p', temperature: 0, maxTokens: 10 });
  return sent;
};

describe('reasoning effort', () => {
  it('is sent to reasoning models only', async () => {
    expect((await bodyFor('gpt-5-nano', 'minimal')).reasoning_effort).toBe('minimal');
    expect((await bodyFor('o4-mini', 'low')).reasoning_effort).toBe('low');
    expect('reasoning_effort' in (await bodyFor('gpt-4.1-mini', 'minimal'))).toBe(false);
  });
  it('defaults to minimal for the small tasks and low for the coach, and can be overridden', () => {
    expect(taskSettings({}, 'screener').reasoning).toBe('minimal');
    expect(taskSettings({}, 'coach').reasoning).toBe('low');
    expect(taskSettings({ AI_COACH_REASONING: 'high' } as never, 'coach').reasoning).toBe('high');
    expect(createAiRouter({}).configured).toBe(false);
  });
});

describe('output token ceilings', () => {
  it('are generous by default and can be set per task', () => {
    expect(taskSettings({}, 'coach').maxTokens).toBeGreaterThanOrEqual(8192);
    expect(taskSettings({ AI_SCREENER_MAX_TOKENS: '6000' } as never, 'screener').maxTokens).toBe(6000);
  });
  it('is sent as the ceiling, not the old 1024', async () => {
    let sent: Record<string, unknown> = {};
    const fetchImpl = (async (_u: string, init?: RequestInit) => { sent = JSON.parse(String(init?.body)); return new Response(JSON.stringify({ choices: [{ message: { content: 'ok' }, finish_reason: 'stop' }] }), { status: 200 }); }) as unknown as typeof fetch;
    await createOpenAiProvider({ apiKey: 'k', model: 'gpt-5-mini', maxCompletionTokens: 8192, timeoutMs: 5000, retries: 0, fetchImpl }).generate({ system: 's', prompt: 'p', temperature: 0, maxTokens: 300 });
    expect(sent.max_completion_tokens).toBe(8192);
  });
});
