import { FEEDBACK_STATUSES, MEMORY_CATEGORIES, type ChatModelProvider } from './responder';

export type MessageScreen = {
  /** Someone may be in immediate danger or serious risk. */
  urgent: boolean;
  /** A lasting fact about the child worth remembering. */
  memory: { category: (typeof MEMORY_CATEGORIES)[number]; note: string } | null;
  /** How a plan or activity went, as the parent described it. */
  feedback: { status: (typeof FEEDBACK_STATUSES)[number]; note?: string } | null;
};

const SCREEN_PROMPT = `You screen each message a parent sends to a parenting coach app. Reply with only a JSON object:
{"urgent": boolean, "memory": null or {"category": "preference"|"strength"|"routine"|"strategy", "note": string}, "feedback": null or {"status": "completed"|"skipped"|"helpful"|"not_a_fit", "note": string}}

urgent: true only if the message suggests someone may be in immediate danger or serious risk right now: suicide or self-harm (the parent, the child or anyone else), abuse or violence, a child being unsafe, a medical emergency, or a threat to hurt someone. Ordinary stress, anger, exhaustion, tantrums, siblings hitting, and figures of speech ("I could kill him for that mess") are NOT urgent.

memory: only when the parent states a lasting fact about the child that would help future coaching (something they love, fear or dislike, a strength, a routine, or a strategy that works). Write one short note in plain words. Not for moods, one-off events, today's struggle the parent is describing, questions, requests for help, or anything about the parent alone. It must be something that will still be true next month. When unsure, null.

feedback: only when the parent reports how a plan, idea or activity went: completed (they did it), skipped (they did not), helpful (it worked), not_a_fit (it did not suit them). Only when a plan from the coach is mentioned below and the parent is clearly talking about it. A good day or a general win is not feedback. Add a short note if they gave detail. Otherwise null.`;

const clean = (value: unknown, maximum: number) => (typeof value === 'string' ? value.trim().slice(0, maximum) : '');

/**
 * One cheap model pass that runs alongside the coach's reply. It acts as a second opinion on safety
 * (catching phrasing the keyword check misses) and picks out facts and outcomes worth recording.
 * It fails open: any error means nothing is flagged or saved.
 */
export async function screenMessage(provider: ChatModelProvider, message: string, options: { recent?: string[]; lastPlan?: string | null } = {}): Promise<MessageScreen> {
  const none: MessageScreen = { urgent: false, memory: null, feedback: null };
  try {
    const recent = options.recent?.length ? `Recent messages from the parent:\n${options.recent.map((text) => `- ${text.slice(0, 300)}`).join('\n')}\n\n` : '';
    const plan = options.lastPlan ? `The coach's latest plan suggested: ${options.lastPlan.slice(0, 240)}\n\n` : 'The coach has not given a plan yet, so feedback must be null.\n\n';
    const result = await provider.generate({ system: SCREEN_PROMPT, prompt: `${recent}${plan}Latest message:\n${message}`, temperature: 0, maxTokens: 200, json: true });
    const parsed = JSON.parse(/\{[\s\S]*\}/.exec(result.text)?.[0] ?? '{}') as Record<string, any>;
    const category = MEMORY_CATEGORIES.find((item) => item === parsed.memory?.category);
    const memoryNote = clean(parsed.memory?.note, 200);
    const status = FEEDBACK_STATUSES.find((item) => item === parsed.feedback?.status);
    const feedbackNote = clean(parsed.feedback?.note, 300);
    return {
      urgent: parsed.urgent === true,
      memory: category && memoryNote ? { category, note: memoryNote } : null,
      feedback: status ? { status, ...(feedbackNote ? { note: feedbackNote } : {}) } : null,
    };
  } catch {
    return none;
  }
}
