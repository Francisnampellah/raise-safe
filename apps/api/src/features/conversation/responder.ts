import { createDailyGuidance, type GuidanceProfile } from '../guidance/plan';

export const DEFAULT_AI_PROVIDER = 'cloudflare-workers-ai';
export const DEFAULT_AI_MODEL = '@cf/meta/llama-3.2-1b-instruct';
export const GEMINI_AI_PROVIDER = 'gemini';
export const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite';

export type CoachingContext = GuidanceProfile & {
  latestFeedback?: { status: string; note: string | null };
};

export type CoachReply = {
  content: string;
  source: string;
  why: string;
};

export type NormalizedChatRequest = {
  system: string;
  prompt: string;
  temperature: number;
  maxTokens: number;
};

export type NormalizedChatResponse = { text: string };

export interface ChatModelProvider {
  generate(request: NormalizedChatRequest): Promise<NormalizedChatResponse>;
}

export type WorkersAiBinding = {
  run(model: string, input: Record<string, unknown>): Promise<{ response?: string }>;
};

export type ProviderConfiguration = { provider?: string; model?: string; geminiApiKey?: string };

export interface CoachResponder {
  reply(parentMessage: string, context: CoachingContext, provider?: ChatModelProvider): Promise<CoachReply>;
}

const text = (value: string | null | undefined, maximum = 120) => value?.trim().slice(0, maximum) || 'not provided';

function ageBand(age: number | null) {
  if (age === null) return 'unspecified developmental stage';
  if (age <= 5) return 'early childhood';
  if (age <= 11) return 'school-age';
  return 'adolescence';
}

function requestCategory(message: string) {
  const value = message.toLowerCase();
  if (/(sleep|bedtime|night)/.test(value)) return 'bedtime or settling routine';
  if (/(school|homework|learn)/.test(value)) return 'learning or school routine';
  if (/(angry|upset|emotion|feel)/.test(value)) return 'big feelings or connection';
  if (/(transition|change|leave|stop)/.test(value)) return 'a transition';
  return 'a day-to-day parenting moment';
}

function deterministicReply(context: CoachingContext, reason?: string): CoachReply {
  const guidance = createDailyGuidance(context);
  const feedbackContext = context.latestFeedback
    ? ` You recently marked an activity as ${context.latestFeedback.status.replaceAll('_', ' ')}${context.latestFeedback.note ? ` and noted “${context.latestFeedback.note}”` : ''}.`
    : '';

  return {
    content: `Start with this small next step: ${guidance.activity}\n\nYou could ask: ${guidance.conversationStarter}\n\n${guidance.reflection}${feedbackContext}\n\nThis is practical parenting support, not a diagnosis or emergency service. For urgent safety concerns, contact local emergency or qualified professional support.`,
    source: reason ? `Deterministic guidance fallback (${reason})` : 'Saved child profile, today’s deterministic guidance, and your latest activity feedback',
    why: 'I used the saved age range, interests, challenge, and goal to keep this suggestion specific. Your message is stored only in this private conversation.',
  };
}

function normalizedRequest(parentMessage: string, context: CoachingContext): NormalizedChatRequest {
  return {
    system: 'You are Raise Safe, a supportive parenting coach. Give concise, practical, non-judgmental guidance only. Do not diagnose, provide medical, legal, emergency, or high-stakes advice. Do not mention or infer names, identities, contact information, private reflections, or hidden scoring. Give one small next step and one open question. If safety may be urgent, say to contact local emergency or qualified professional support. Keep the response under 120 words and do not claim certainty.',
    prompt: `Create a grounded response for a parent about ${requestCategory(parentMessage)}. Use only this privacy-minimized, non-identifying profile: developmental stage: ${ageBand(context.age)}; interests: ${text(context.interests)}; current challenge: ${text(context.challenges)}; support goal: ${text(context.goals)}; latest activity status: ${context.latestFeedback?.status.replaceAll('_', ' ') ?? 'none'}. Do not repeat this profile or invent facts.`,
    temperature: 0.2,
    maxTokens: 180,
  };
}

export function createCloudflareWorkersAiProvider(ai: WorkersAiBinding, model: string): ChatModelProvider {
  return {
    async generate(request) {
      const result = await ai.run(model, {
        messages: [
          { role: 'system', content: request.system },
          { role: 'user', content: request.prompt },
        ],
        temperature: request.temperature,
        max_tokens: request.maxTokens,
      });
      const text = result.response?.trim();
      if (!text) throw new Error('Configured model returned no response');
      return { text };
    },
  };
}

type GeminiResponse = {
  candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] }; finishReason?: string }[];
  promptFeedback?: { blockReason?: string };
};

// Gemini models can spend output tokens on internal reasoning, so a tight cap would return an
// empty answer. The system prompt already keeps replies under 120 words.
const GEMINI_MIN_OUTPUT_TOKENS = 1024;
const GEMINI_TIMEOUT_MS = 10_000;

export function createGeminiProvider(apiKey: string, model: string, fetchImpl: typeof fetch = fetch): ChatModelProvider {
  return {
    async generate(request) {
      const response = await fetchImpl(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: request.system }] },
          contents: [{ role: 'user', parts: [{ text: request.prompt }] }],
          generationConfig: { temperature: request.temperature, maxOutputTokens: Math.max(request.maxTokens, GEMINI_MIN_OUTPUT_TOKENS) },
        }),
        signal: AbortSignal.timeout(GEMINI_TIMEOUT_MS),
      });
      if (!response.ok) throw new Error(`Gemini request failed with status ${response.status}`);
      const body = (await response.json()) as GeminiResponse;
      if (body.promptFeedback?.blockReason) throw new Error('Gemini declined the request');
      const text = body.candidates?.[0]?.content?.parts?.filter((part) => !part.thought).map((part) => part.text ?? '').join('').trim();
      if (!text) throw new Error('Configured model returned no response');
      return { text };
    },
  };
}

export function createConfiguredProvider(configuration: ProviderConfiguration, ai?: WorkersAiBinding): ChatModelProvider | undefined {
  const provider = configuration.provider ?? DEFAULT_AI_PROVIDER;
  if (provider === GEMINI_AI_PROVIDER) {
    if (configuration.geminiApiKey) return createGeminiProvider(configuration.geminiApiKey, configuration.model ?? DEFAULT_GEMINI_MODEL);
    // No key configured: use the free built-in model rather than dropping straight to the static fallback.
    return ai ? createCloudflareWorkersAiProvider(ai, DEFAULT_AI_MODEL) : undefined;
  }
  if (provider === DEFAULT_AI_PROVIDER && ai) return createCloudflareWorkersAiProvider(ai, configuration.model ?? DEFAULT_AI_MODEL);
  return undefined;
}

class PrivacyBoundCoachResponder implements CoachResponder {
  async reply(parentMessage: string, context: CoachingContext, provider?: ChatModelProvider): Promise<CoachReply> {
    if (!provider) return deterministicReply(context, 'the configured conversational provider is unavailable');

    try {
      const result = await provider.generate(normalizedRequest(parentMessage, context));
      return {
        content: `${result.text}\n\nRaise Safe offers practical coaching, not diagnosis or emergency support. For urgent safety concerns, contact local emergency or qualified professional services.`,
        source: 'Configured conversational provider with privacy-minimized profile context',
        why: 'I used a broad developmental stage, interests, challenge, goal, and activity status. Names, account details, contact data, parent messages, and reflection notes were not sent to the model.',
      };
    } catch {
      return deterministicReply(context, 'the configured conversational provider was unavailable or reached its limit');
    }
  }
}

export const coachResponder: CoachResponder = new PrivacyBoundCoachResponder();
