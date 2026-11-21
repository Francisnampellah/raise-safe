import { createDailyGuidance, type DailyGuidance } from './plan';
import { firstName, profileBlock, type ChatModelProvider, type CoachingContext } from '../conversation/responder';
import { languageName, type Language } from '../../lib/language';
import { aimLine, type LibraryActivity } from './library';

/**
 * Writes today's plan with the same model, and the same memory of the child, that the coach uses in chat.
 * The fixed template in `plan.ts` is only the fallback when the model is not available.
 */
const PLAN_SYSTEM = `You write one short parenting plan for today, for one child, for a parent who has a few minutes. You are given a short list of library activities. Choose the ONE that fits this child best today and reword it for them. Never invent an activity that is not on the list. Reply with only a JSON object: {"activity_key": string, "daily_focus": string, "activity": string, "conversation_starter": string, "reflection": string}.

- activity_key: the key of the chosen library activity, exactly as listed.
- daily_focus: one sentence on what to support today, in plain warm words. Do not copy the goal or the challenge back word for word.
- activity: the chosen library activity reworded in one or two sentences. Keep its steps and what it needs; add the child's interests or what has been hard where they fit. Keep it doable with what a home usually has.
- conversation_starter: one short thing the parent can say to the child, as natural speech without quotation marks.
- reflection: one question for the parent to think about afterwards.
- Write about THE CHILD only, with their pronouns. Never use another child's details.
- If a recent activity was skipped or did not suit them, change the approach rather than repeating it. If one helped, build on it.
- Pick a different activity from the earlier plans listed below.
- No diagnosis and no medical advice. No lists inside a field and no emojis.`;

export const PLAN_SCHEMA = {
  name: "daily_plan",
  schema: {
    type: "object",
    additionalProperties: false,
    required: ["activity_key", "daily_focus", "activity", "conversation_starter", "reflection"],
    properties: { activity_key: { type: "string" }, daily_focus: { type: "string" }, activity: { type: "string" }, conversation_starter: { type: "string" }, reflection: { type: "string" } },
  },
};

const clip = (value: unknown, maximum = 320) => (typeof value === 'string' ? value.trim().replace(/^["“]|["”]$/g, '').slice(0, maximum) : '');

/** Reads the model's JSON. Returns null unless every field is present, so a half-answer never becomes a plan. */
export function parsePlan(text: string, context: CoachingContext, language: Language, candidates: LibraryActivity[] = []): DailyGuidance | null {
  try {
    const raw = JSON.parse(/\{[\s\S]*\}/.exec(text)?.[0] ?? '{}') as Record<string, unknown>;
    const plan = { dailyFocus: clip(raw.daily_focus), activity: clip(raw.activity), conversationStarter: clip(raw.conversation_starter), reflection: clip(raw.reflection) };
    if (!plan.dailyFocus || !plan.activity || !plan.conversationStarter || !plan.reflection) return null;
    const chosen = candidates.find((item) => item.key === clip(raw.activity_key, 80));
    // With a library, the model must have chosen from it; anything else is treated as a failed answer.
    if (candidates.length && !chosen) return null;
    return { ...plan, safetyNote: createDailyGuidance(context, language).safetyNote, ...(chosen ? { activityKey: chosen.key, aim: chosen.aim, aimLine: aimLine(chosen.aim, language) } : {}) };
  } catch {
    return null;
  }
}

/** The plan built straight from a library activity, used when the model is unavailable. */
export function planFromActivity(activity: LibraryActivity, context: CoachingContext, language: Language): DailyGuidance {
  const template = createDailyGuidance(context, language);
  const needs = activity.materials ? (language === 'sw' ? ` Utahitaji: ${activity.materials}.` : ` You will need: ${activity.materials}.`) : '';
  return { ...template, activity: `${activity.description}${needs}`.slice(0, 600), activityKey: activity.key, aim: activity.aim, aimLine: aimLine(activity.aim, language) };
}

/**
 * Writes a plan by choosing one of the candidate library activities and rewording it for the child, with the same
 * memory of the child the coach uses in chat. Returns null if the model is unavailable or does not pick from the list.
 */
export async function writePlan(provider: ChatModelProvider, context: CoachingContext, options: { language: Language; earlier?: string[]; candidates: LibraryActivity[] }): Promise<DailyGuidance | null> {
  const name = firstName(context.name);
  const earlier = (options.earlier ?? []).filter(Boolean).slice(0, 4);
  const language = languageName(options.language);
  const list = options.candidates.map((item) => `- ${item.key} [${item.aim}, about ${item.durationMinutes} min${item.materials ? `, needs ${item.materials}` : ''}]: ${item.title}. ${item.description}`).join('\n');
  try {
    const result = await provider.generate({
      system: `${PLAN_SYSTEM}\n\n${profileBlock(context)}\n\nWrite every field in ${language}.${options.language === 'sw' ? ' Use everyday Kenyan or Tanzanian Swahili, not formal or religious phrasing.' : ''}`,
      prompt: `Make today's plan for ${name}.\n\nLibrary activities to choose from:\n${list}${earlier.length ? `\n\nEarlier plans, choose something different:\n${earlier.map((activity) => `- ${activity.slice(0, 200)}`).join('\n')}` : ''}`,
      temperature: 0.9,
      maxTokens: 450,
      schema: PLAN_SCHEMA,
    });
    return parsePlan(result.text, context, options.language, options.candidates);
  } catch {
    return null;
  }
}
