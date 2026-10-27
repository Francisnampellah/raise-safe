import { describe, expect, it } from 'vitest';
import { coachResponder, createConfiguredProvider, createGeminiProvider, DEFAULT_AI_MODEL, DEFAULT_GEMINI_MODEL, type ChatModelProvider, type WorkersAiBinding } from './responder';

const context = {
  name: 'Amani', age: 7, interests: 'drawing', challenges: 'bedtime transitions', goals: 'feel settled at night',
  latestFeedback: { status: 'helpful', note: 'A short drawing break helped.' },
};

describe('coachResponder', () => {
  it('uses Workers AI with privacy-minimized context and transparent boundaries', async () => {
    let input: Record<string, unknown> | undefined;
    const provider: ChatModelProvider = {
      async generate(value) {
        input = value;
        return { text: 'Try a five-minute drawing wind-down, then ask what would help the next step feel easier.' };
      },
    };

    const reply = await coachResponder.reply('How can we make bedtime easier?', context, provider);
    const serializedPrompt = JSON.stringify(input);
    expect(reply.source).toContain('Configured conversational provider');
    expect(reply.content).toContain('urgent safety concerns');
    expect(serializedPrompt).not.toContain('Amani');
    expect(serializedPrompt).not.toContain('A short drawing break helped.');
    expect(serializedPrompt).not.toContain('How can we make bedtime easier?');
  });

  it('falls back to deterministic guidance when Workers AI fails', async () => {
    const provider: ChatModelProvider = { async generate() { throw new Error('quota exhausted'); } };
    const reply = await coachResponder.reply('What should I try?', context, provider);

    expect(reply.source).toContain('fallback');
    expect(reply.content).toContain('drawing');
    expect(reply.content).toContain('urgent safety concerns');
  });

  it('configures the current Cloudflare default without leaking the model into replies', async () => {
    let selectedModel = '';
    const ai: WorkersAiBinding = {
      async run(model) {
        selectedModel = model;
        return { response: 'A short, calm next step can be enough today.' };
      },
    };
    const provider = createConfiguredProvider({}, ai);
    const reply = await coachResponder.reply('Can you help?', context, provider);

    expect(selectedModel).toBe(DEFAULT_AI_MODEL);
    expect(reply.source).not.toContain(DEFAULT_AI_MODEL);
  });

  it('does not initialize an unconfigured external provider', () => {
    expect(createConfiguredProvider({ provider: 'openai', model: 'gpt-future' })).toBeUndefined();
  });

  describe('gemini', () => {
    const request = { system: 'Be kind.', prompt: 'Help with bedtime.', temperature: 0.2, maxTokens: 180 };
    const ok = (body: unknown, status = 200) => Promise.resolve(new Response(JSON.stringify(body), { status }));

    it('sends the key in a header, never the URL, and reads the reply text', async () => {
      let url = '';
      let init: RequestInit | undefined;
      const fakeFetch = ((input: RequestInfo | URL, value?: RequestInit) => {
        url = String(input);
        init = value;
        return ok({ candidates: [{ content: { parts: [{ text: 'Try a calm wind-down. ' }, { text: 'What helps most?' }] } }] });
      }) as typeof fetch;

      const result = await createGeminiProvider('secret-key', 'gemini-test', fakeFetch).generate(request);

      expect(result.text).toBe('Try a calm wind-down. What helps most?');
      expect(url).toContain('/models/gemini-test:generateContent');
      expect(url).not.toContain('secret-key');
      expect((init?.headers as Record<string, string>)['x-goog-api-key']).toBe('secret-key');
      const sent = JSON.parse(String(init?.body));
      expect(sent.systemInstruction.parts[0].text).toBe('Be kind.');
      expect(sent.generationConfig.maxOutputTokens).toBeGreaterThanOrEqual(1024);
    });

    it('fails on errors, blocked prompts and empty answers so the fallback is used', async () => {
      const failing = (body: unknown, status = 200) => createGeminiProvider('k', 'm', (() => ok(body, status)) as typeof fetch).generate(request);
      await expect(failing({}, 429)).rejects.toThrow('status 429');
      await expect(failing({ promptFeedback: { blockReason: 'SAFETY' } })).rejects.toThrow('declined');
      await expect(failing({ candidates: [{ content: { parts: [] } }] })).rejects.toThrow('no response');
    });

    it('is selected by configuration and falls back to the built-in model without a key', async () => {
      expect(createConfiguredProvider({ provider: 'gemini', geminiApiKey: 'k' })).toBeDefined();
      expect(createConfiguredProvider({ provider: 'gemini' })).toBeUndefined();

      let selectedModel = '';
      const ai: WorkersAiBinding = { async run(model) { selectedModel = model; return { response: 'ok' }; } };
      await createConfiguredProvider({ provider: 'gemini', model: DEFAULT_GEMINI_MODEL }, ai)?.generate(request);
      expect(selectedModel).toBe(DEFAULT_AI_MODEL);
    });
  });
});
