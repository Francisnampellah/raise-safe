import { describe, expect, it } from 'vitest';
import { coachResponder, createConfiguredProvider, createGeminiProvider, DEFAULT_AI_MODEL, DEFAULT_GEMINI_MODEL, toModelTurns, type ChatModelProvider, type NormalizedChatRequest, type WorkersAiBinding } from './responder';

const context = {
  name: 'Amani Joseph', age: 7, interests: 'drawing', challenges: 'bedtime transitions', goals: 'feel settled at night',
  recentFeedback: [{ status: 'helpful', note: 'A short drawing break helped.' }],
  memories: [{ category: 'strategy', note: 'A night light helps' }],
  latestCheckIn: { wins: 'Read two books', challenge: null, nextStep: null },
};

describe('coachResponder', () => {
  it('sends the message, history, first name and saved context to the model', async () => {
    let input: NormalizedChatRequest | undefined;
    const provider: ChatModelProvider = {
      async generate(value) {
        input = value;
        return { text: 'That sounds tiring. What does Amani do when the lights go out?' };
      },
    };

    const reply = await coachResponder.reply('He keeps getting out of bed', {
      ...context,
      history: [{ role: 'parent', content: 'Bedtime is hard' }, { role: 'coach', content: 'Tell me more.' }],
    }, provider);

    expect(input?.prompt).toBe('He keeps getting out of bed');
    expect(input?.history).toEqual([{ role: 'user', text: 'Bedtime is hard' }, { role: 'model', text: 'Tell me more.' }]);
    expect(input?.system).toContain('Child: Amani, age 7');
    expect(input?.system).not.toContain('Joseph');
    expect(input?.system).toContain('A night light helps');
    expect(input?.system).toContain('A short drawing break helped.');
    expect(input?.system).toContain('Read two books');
    expect(reply.content).toBe('That sounds tiring. What does Amani do when the lights go out?');
    expect(reply.content).not.toContain('not diagnosis');
    expect(reply.why).toContain('sent to the AI model');
  });

  it('falls back to honest simple guidance when the model fails', async () => {
    const provider: ChatModelProvider = { async generate() { throw new Error('quota exhausted'); } };
    const reply = await coachResponder.reply('What should I try?', context, provider);

    expect(reply.source).toContain('Simplified guidance');
    expect(reply.content).toContain('drawing');
    expect(reply.why).toContain('not a reply to your message');
  });

  it('configures the current Cloudflare default without leaking the model into replies', async () => {
    let selectedModel = '';
    let messages: { role: string }[] = [];
    const ai: WorkersAiBinding = {
      async run(model, input) {
        selectedModel = model;
        messages = input.messages as { role: string }[];
        return { response: 'A short, calm next step can be enough today.' };
      },
    };
    const provider = createConfiguredProvider({}, ai);
    const reply = await coachResponder.reply('Can you help?', { ...context, history: [{ role: 'parent', content: 'Hi' }, { role: 'coach', content: 'Hello' }] }, provider);

    expect(selectedModel).toBe(DEFAULT_AI_MODEL);
    expect(messages.map((m) => m.role)).toEqual(['system', 'user', 'assistant', 'user']);
    expect(reply.source).not.toContain(DEFAULT_AI_MODEL);
  });

  it('does not initialize an unconfigured external provider', () => {
    expect(createConfiguredProvider({ provider: 'openai', model: 'gpt-future' })).toBeUndefined();
  });

  it('tells the model which pronouns to use when gender is saved', async () => {
    let system = '';
    const provider: ChatModelProvider = { async generate(value) { system = value.system; return { text: 'ok' }; } };
    await coachResponder.reply('hi', { ...context, gender: 'girl' }, provider);
    expect(system).toContain('Pronouns: she/her');
    await coachResponder.reply('hi', { ...context, gender: null }, provider);
    expect(system).not.toContain('Pronouns:');
  });

  describe('tools', () => {
    const progress = { activityUpdates: 3, completedActivities: 2, helpfulActivities: 1, weeklyCheckIns: 1, savedMemories: 0, latestCheckIn: null };
    const scripted = (calls: { name: string; args: Record<string, unknown> }[]) => {
      const seen: NormalizedChatRequest[] = [];
      const provider: ChatModelProvider = {
        async generate(value) {
          seen.push(value);
          return seen.length === 1 ? { text: '', toolCalls: calls, modelParts: [{ functionCall: calls[0] }] } : { text: 'Here you go.' };
        },
      };
      return { provider, seen };
    };

    it('turns create_plan into a plan attachment and a short reply', async () => {
      const { provider, seen } = scripted([{ name: 'create_plan', args: { daily_focus: 'Calm bath', activity: 'Wash the dinosaur first', conversation_starter: 'Who is next?', reflection: 'What helped?' } }]);
      const reply = await coachResponder.reply('Make me a plan', context, provider);

      expect(reply.content).toBe('Here you go.');
      expect(reply.attachments).toEqual([{ type: 'plan', plan: expect.objectContaining({ dailyFocus: 'Calm bath', activity: 'Wash the dinosaur first', safetyNote: expect.any(String) }) }]);
      expect(seen[0]?.tools?.map((tool) => tool.name)).toEqual(['create_plan', 'get_progress']);
      expect(seen[1]?.toolRounds?.[0]?.results[0]?.name).toBe('create_plan');
    });

    it('looks up real progress through get_progress', async () => {
      const { provider, seen } = scripted([{ name: 'get_progress', args: {} }]);
      const reply = await coachResponder.reply('How are we doing?', context, provider, { getProgress: async () => progress });

      expect(reply.attachments).toEqual([{ type: 'progress', progress }]);
      expect(seen[1]?.toolRounds?.[0]?.results[0]?.response).toMatchObject({ completedActivities: 2 });
    });

    it('rejects an incomplete plan and stops looping after the tool limit', async () => {
      let calls = 0;
      const provider: ChatModelProvider = { async generate(value) { calls++; return value.tools ? { text: '', toolCalls: [{ name: 'create_plan', args: {} }], modelParts: [] } : { text: 'Let us just talk.' }; } };
      const reply = await coachResponder.reply('plan?', context, provider);

      expect(reply.attachments).toBeUndefined();
      expect(reply.content).toBe('Let us just talk.');
      expect(calls).toBe(3);
    });
  });

  describe('toModelTurns', () => {
    it('alternates roles, starts with the parent and strips the old disclaimer', () => {
      const turns = toModelTurns([
        { role: 'coach', content: 'Welcome' },
        { role: 'parent', content: 'One' },
        { role: 'parent', content: 'Two' },
        { role: 'coach', content: 'Try this.\n\nRaise Safe offers practical coaching, not diagnosis or emergency support. Contact local emergency services.' },
      ]);
      expect(turns).toEqual([{ role: 'user', text: 'One\nTwo' }, { role: 'model', text: 'Try this.' }]);
    });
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

      const result = await createGeminiProvider('secret-key', 'gemini-test', fakeFetch).generate({ ...request, history: [{ role: 'user', text: 'Hi' }, { role: 'model', text: 'Hello' }] });

      expect(result.text).toBe('Try a calm wind-down. What helps most?');
      expect(url).toContain('/models/gemini-test:generateContent');
      expect(url).not.toContain('secret-key');
      expect((init?.headers as Record<string, string>)['x-goog-api-key']).toBe('secret-key');
      const sent = JSON.parse(String(init?.body));
      expect(sent.systemInstruction.parts[0].text).toBe('Be kind.');
      expect(sent.contents.map((turn: { role: string }) => turn.role)).toEqual(['user', 'model', 'user']);
      expect(sent.contents[2].parts[0].text).toBe('Help with bedtime.');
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
