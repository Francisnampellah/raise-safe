import { describe, expect, it } from 'vitest';
import { coachResponder, createConfiguredProvider, DEFAULT_AI_MODEL, type ChatModelProvider, type WorkersAiBinding } from './responder';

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
});
