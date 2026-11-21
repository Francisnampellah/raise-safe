import type { ChatModelProvider, NormalizedChatRequest } from '../conversation/responder';
import { createOpenAiProvider, type ReasoningEffort } from './openai';

/**
 * Features ask for a task, never for a model. Which model answers, how long to wait, how often to retry and
 * what to fall back to are decided here, from environment variables, so a model can be swapped without a code change.
 */
export const AI_TASKS = ['coach', 'screener', 'plan', 'summarizer'] as const;
export type AiTask = (typeof AI_TASKS)[number];

export type AiEnv = {
  AI_PROVIDER?: string;
  OPENAI_API_KEY?: string;
  AI_COACH_MODEL?: string; AI_SCREENER_MODEL?: string; AI_PLAN_MODEL?: string; AI_SUMMARIZER_MODEL?: string;
  AI_COACH_FALLBACK_MODEL?: string; AI_SCREENER_FALLBACK_MODEL?: string; AI_PLAN_FALLBACK_MODEL?: string; AI_SUMMARIZER_FALLBACK_MODEL?: string;
  AI_COACH_TEMPERATURE?: string; AI_SCREENER_TEMPERATURE?: string; AI_PLAN_TEMPERATURE?: string; AI_SUMMARIZER_TEMPERATURE?: string;
  AI_COACH_TIMEOUT_MS?: string; AI_SCREENER_TIMEOUT_MS?: string; AI_PLAN_TIMEOUT_MS?: string; AI_SUMMARIZER_TIMEOUT_MS?: string;
  AI_COACH_RETRIES?: string; AI_SCREENER_RETRIES?: string; AI_PLAN_RETRIES?: string; AI_SUMMARIZER_RETRIES?: string;
};

/**
 * PROPOSED defaults, for the owner to confirm. A small model for the narrow jobs (screening, summarising) and a
 * stronger one where the parent reads the words (coach, plan). Override with AI_<TASK>_MODEL.
 */
export const DEFAULT_MODELS: Record<AiTask, string> = {
  coach: 'gpt-5-mini',
  screener: 'gpt-5-nano',
  plan: 'gpt-5-mini',
  summarizer: 'gpt-5-nano',
};

/**
 * Per task: how long to wait and how many extra attempts.
 * - coach: the parent is waiting, so a generous wait and one retry.
 * - screener: runs beside the coach and fails open, so a short wait and no retry.
 * - plan: the parent pressed a button and expects a moment; one retry.
 * - summarizer: runs after the response is sent, so no retry; the next message tries again.
 */
export const TASK_DEFAULTS: Record<AiTask, { timeoutMs: number; retries: number; reasoning: ReasoningEffort; maxTokens: number }> = {
  // Reasoning models think before answering. Small tasks get minimal thinking so the token budget is not used up.
  coach: { timeoutMs: 25_000, retries: 1, reasoning: 'low', maxTokens: 8192 },
  screener: { timeoutMs: 12_000, retries: 0, reasoning: 'minimal', maxTokens: 4096 },
  plan: { timeoutMs: 30_000, retries: 1, reasoning: 'low', maxTokens: 8192 },
  summarizer: { timeoutMs: 20_000, retries: 0, reasoning: 'minimal', maxTokens: 4096 },
};

const upper = (task: AiTask) => task.toUpperCase();
const read = (env: AiEnv, name: string): string | undefined => {
  const value = (env as Record<string, unknown>)[name];
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
};
const number = (value: string | undefined, fallback: number, minimum: number, maximum: number) => {
  const parsed = value === undefined ? NaN : Number(value);
  return Number.isFinite(parsed) ? Math.min(maximum, Math.max(minimum, parsed)) : fallback;
};

export type TaskSettings = { maxTokens: number; reasoning: ReasoningEffort; model: string; fallbackModel?: string; temperature?: number; timeoutMs: number; retries: number };

export function taskSettings(env: AiEnv, task: AiTask): TaskSettings {
  const key = upper(task);
  const temperature = read(env, `AI_${key}_TEMPERATURE`);
  return {
    model: read(env, `AI_${key}_MODEL`) ?? DEFAULT_MODELS[task],
    fallbackModel: read(env, `AI_${key}_FALLBACK_MODEL`),
    ...(temperature !== undefined && Number.isFinite(Number(temperature)) ? { temperature: Number(temperature) } : {}),
    reasoning: (['minimal', 'low', 'medium', 'high'] as const).find((level) => level === read(env, `AI_${key}_REASONING`)) ?? TASK_DEFAULTS[task].reasoning,
    maxTokens: number(read(env, `AI_${key}_MAX_TOKENS`), TASK_DEFAULTS[task].maxTokens, 256, 100_000),
    timeoutMs: number(read(env, `AI_${key}_TIMEOUT_MS`), TASK_DEFAULTS[task].timeoutMs, 2_000, 60_000),
    retries: number(read(env, `AI_${key}_RETRIES`), TASK_DEFAULTS[task].retries, 0, 3),
  };
}

/** A fallback chain: try each provider in order and fail only when all of them fail. */
export function chain(providers: ChatModelProvider[]): ChatModelProvider {
  return {
    async generate(request: NormalizedChatRequest) {
      let last: unknown;
      for (const provider of providers) {
        try { return await provider.generate(request); }
        catch (error) { last = error; }
      }
      throw last ?? new Error('No model is configured');
    },
  };
}

export type AiRouter = {
  /** True when a real provider key is present. Screening and saving depend on it. */
  configured: boolean;
  /** The provider for a task, or undefined when no key is configured (the caller then queues the message). */
  for(task: AiTask): ChatModelProvider | undefined;
};

export function createAiRouter(env: AiEnv, fetchImpl?: typeof fetch): AiRouter {
  const apiKey = read(env, 'OPENAI_API_KEY');
  const provider = (read(env, 'AI_PROVIDER') ?? 'openai').toLowerCase();
  const configured = provider === 'openai' && Boolean(apiKey);
  return {
    configured,
    for(task) {
      const chainOf: ChatModelProvider[] = [];
      if (configured && apiKey) {
        const settings = taskSettings(env, task);
        const base = { apiKey, temperature: settings.temperature, reasoningEffort: settings.reasoning, maxCompletionTokens: settings.maxTokens, timeoutMs: settings.timeoutMs, retries: settings.retries, fetchImpl };
        chainOf.push(createOpenAiProvider({ ...base, model: settings.model }));
        if (settings.fallbackModel && settings.fallbackModel !== settings.model) chainOf.push(createOpenAiProvider({ ...base, model: settings.fallbackModel, retries: 0 }));
      }
      if (!chainOf.length) return undefined;
      return chain(chainOf);
    },
  };
}
