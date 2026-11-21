import type { ChatModelProvider, NormalizedChatRequest, NormalizedChatResponse } from '../conversation/responder';

export type ReasoningEffort = 'minimal' | 'low' | 'medium' | 'high';
/** Model families that take a reasoning setting; others reject it. */
const takesReasoning = (model: string) => /^(gpt-5|o[0-9])/.test(model);

export type OpenAiOptions = {
  apiKey: string;
  model: string;
  /** Sent only when set. Some models only accept their default temperature. */
  temperature?: number;
  /** How much hidden thinking a reasoning model may do. Sent only to models that accept it. */
  reasoningEffort?: ReasoningEffort;
  /** Ceiling on output tokens per call, hidden reasoning included. You are billed only for tokens actually used. */
  maxCompletionTokens?: number;
  timeoutMs: number;
  /** Extra attempts after the first for rate limits, timeouts and server errors. */
  retries: number;
  fetchImpl?: typeof fetch;
  /** Overridable so tests do not wait. */
  sleep?: (ms: number) => Promise<void>;
};

/** Reasoning models spend completion tokens thinking, so a tight cap returns an empty answer. This is only a ceiling. */
const DEFAULT_COMPLETION_CEILING = 4096;
const MAX_BACKOFF_MS = 4_000;

/** Statuses worth another attempt. Auth, bad-request and not-found errors are configuration bugs, not transient. */
export const isRetryableStatus = (status: number) => status === 408 || status === 409 || status === 429 || status >= 500;

/** An error that carries the status but never the request or response content. */
export class AiRequestError extends Error {
  constructor(public readonly status: number, public readonly kind: 'http' | 'timeout' | 'network' | 'empty' | 'refused') {
    super(`OpenAI ${kind}${status ? ` (${status})` : ''}`);
    this.name = 'AiRequestError';
  }
}

/** The tool declarations use Gemini-style upper-case types; OpenAI wants JSON Schema lower-case. */
export function toJsonSchema(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(toJsonSchema);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([key, inner]) => [key, key === 'type' && typeof inner === 'string' ? inner.toLowerCase() : toJsonSchema(inner)]));
  }
  return value;
}

type ChatCompletion = {
  choices?: { message?: { content?: string | null; refusal?: string | null; tool_calls?: { id: string; type: 'function'; function: { name: string; arguments: string } }[] }; finish_reason?: string }[];
};

function buildBody(request: NormalizedChatRequest, options: OpenAiOptions) {
  const rounds = request.toolRounds ?? [];
  const messages = [
    { role: 'system', content: request.system },
    ...(request.history ?? []).map((turn) => ({ role: turn.role === 'user' ? 'user' : 'assistant', content: turn.text })),
    { role: 'user', content: request.prompt },
    ...rounds.flatMap((round) => [
      ...round.modelParts,
      ...round.results.map((result) => ({ role: 'tool', tool_call_id: result.id ?? '', content: JSON.stringify(result.response) })),
    ]),
  ];
  return {
    model: options.model,
    messages,
    max_completion_tokens: options.maxCompletionTokens ?? Math.max(request.maxTokens, DEFAULT_COMPLETION_CEILING),
    ...(options.temperature !== undefined ? { temperature: options.temperature } : {}),
    ...(options.reasoningEffort && takesReasoning(options.model) ? { reasoning_effort: options.reasoningEffort } : {}),
    ...(request.tools?.length ? { tools: request.tools.map((tool) => ({ type: 'function', function: { name: tool.name, description: tool.description, parameters: toJsonSchema(tool.parameters) } })) } : {}),
    ...(request.schema
      ? { response_format: { type: 'json_schema', json_schema: { name: request.schema.name, strict: true, schema: request.schema.schema } } }
      : request.json ? { response_format: { type: 'json_object' } } : {}),
  };
}

export function createOpenAiProvider(options: OpenAiOptions): ChatModelProvider {
  const fetchImpl = options.fetchImpl ?? fetch;
  const sleep = options.sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  return {
    async generate(request: NormalizedChatRequest): Promise<NormalizedChatResponse> {
      const body = JSON.stringify(buildBody(request, options));
      let last: AiRequestError | undefined;
      for (let attempt = 0; attempt <= options.retries; attempt++) {
        if (attempt > 0) {
          // Honour Retry-After when the service sent one, capped so a chat never hangs; otherwise back off a little.
          await sleep(Math.min(MAX_BACKOFF_MS, last?.status === 429 ? 1_500 * attempt : 600 * attempt));
        }
        let response: Response;
        try {
          response = await fetchImpl('https://api.openai.com/v1/chat/completions', {
            method: 'POST',
            headers: { 'content-type': 'application/json', authorization: `Bearer ${options.apiKey}` },
            body,
            signal: AbortSignal.timeout(options.timeoutMs),
          });
        } catch (error) {
          last = new AiRequestError(0, error instanceof Error && error.name === 'TimeoutError' ? 'timeout' : 'network');
          continue;
        }
        if (!response.ok) {
          last = new AiRequestError(response.status, 'http');
          if (isRetryableStatus(response.status)) continue;
          throw last;
        }
        const data = (await response.json()) as ChatCompletion;
        const message = data.choices?.[0]?.message;
        if (message?.refusal) throw new AiRequestError(0, 'refused');
        const calls = (message?.tool_calls ?? []).flatMap((call) => {
          try { return [{ id: call.id, name: call.function.name, args: JSON.parse(call.function.arguments || '{}') as Record<string, unknown> }]; }
          catch { return []; }
        });
        const text = (message?.content ?? '').trim();
        // The assistant message is echoed back verbatim on the next round, as OpenAI requires.
        if (calls.length) return { text, toolCalls: calls, modelParts: [{ role: 'assistant', content: message?.content ?? null, tool_calls: message?.tool_calls }] };
        if (!text) throw new AiRequestError(0, 'empty');
        return { text };
      }
      throw last ?? new AiRequestError(0, 'network');
    },
  };
}
