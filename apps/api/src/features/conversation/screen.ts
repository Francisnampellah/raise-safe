import { BEHAVIOR_STATUSES, type BehaviorStatus } from '../behavior/service';
import { FEEDBACK_STATUSES, MEMORY_CATEGORIES, type ChatModelProvider } from './responder';
import type { Language } from '../../lib/language';

export const PROFILE_GENDERS = ['girl', 'boy', 'non_binary'] as const;
export const PROFILE_TEXT_FIELDS = ['interests', 'challenges', 'goals'] as const;

export type ProfileUpdate =
  | { child: string; field: 'age'; value: number }
  | { child: string; field: 'gender'; value: (typeof PROFILE_GENDERS)[number] }
  | { child: string; field: (typeof PROFILE_TEXT_FIELDS)[number]; value: string; mode: 'add' | 'replace' };

export type MessageScreen = {
  /** Someone may be in immediate danger or serious risk. */
  urgent: boolean;
  /** A lasting fact about a child worth remembering. `child` is the first name the parent used, if any. */
  memory: { category: (typeof MEMORY_CATEGORIES)[number]; note: string; child?: string } | null;
  /** How a plan or activity went, as the parent described it. */
  feedback: { status: (typeof FEEDBACK_STATUSES)[number]; note?: string } | null;
  /** Changes the parent stated to any child's saved profile. */
  profile: ProfileUpdate[];
  /** Behaviour patterns the parent described, to track over time. */
  behaviors: BehaviorUpdate[];
  /** True when the pass could not run, so the parent can be told nothing was saved from this message. */
  failed?: boolean;
};

/** True when a note mostly repeats the coach's own plan, which the parent did not say. Such a note is dropped. */
export function echoesPlan(note: string, plan: string | null | undefined): boolean {
  if (!plan) return false;
  const words = (text: string) => new Set((text.toLowerCase().match(/\p{L}{5,}/gu) ?? []));
  const planWords = words(plan);
  const shared = [...words(note)].filter((word) => planWords.has(word));
  return shared.length >= 3;
}

export type BehaviorUpdate = { child: string; label: string; status: BehaviorStatus; note?: string };

const SCREEN_PROMPT = `You screen each message a parent sends to a parenting coach app. Reply with only a JSON object:
{"urgent": boolean,
 "memory": null or {"category": "preference"|"strength"|"routine"|"strategy", "note": string, "child": string or null},
 "feedback": null or {"status": "completed"|"skipped"|"helpful"|"not_a_fit", "note": string},
 "profile": [ {"child": string, "field": "age"|"gender"|"interests"|"challenges"|"goals", "value": string or number, "mode": "add"|"replace"} ],
 "behaviors": [ {"child": string, "label": string, "status": "emerging"|"ongoing"|"improving"|"resolved", "note": string} ]}

urgent: true only if the message suggests someone may be in immediate danger or serious risk right now: suicide or self-harm (the parent, a child or anyone else), abuse or violence, a child being unsafe, a medical emergency, or a threat to hurt someone. Ordinary stress, anger, exhaustion, tantrums, siblings hitting, and figures of speech ("I could kill him for that mess") are NOT urgent.

Which child: a fact belongs to the child the parent means. The latest message decides first, and a name always wins. With no name, keep following the child the conversation is currently about (given below) rather than falling back to the chat's child. A pronoun (he, she, they) belongs to the child whose gender matches. If it is still unclear, use null for memory's child and the chat's child only for behaviours.

memory: only when the parent states a lasting fact about a child that would help future coaching: a fear or dislike, a strength, a routine, or a strategy that works. One short note in plain words. "child" is the child's first name if the parent named one, otherwise the child the conversation is currently about (given below), otherwise null. Not for moods, one-off events, today's struggle the parent is describing, questions, requests for help, or anything about the parent alone, and not for likes or interests (those go in the profile's interests field). It must still be true next month. Save only what the PARENT stated in their latest message about the child. Never save something the coach suggested or a plan the coach gave, and never save that the parent tried an activity (that is feedback, not a memory). Do not repeat a fact already saved (listed below). When unsure, null.

feedback: only when the parent reports how a plan, idea or activity went: completed (they did it), skipped (they did not), helpful (it worked), not_a_fit (it did not suit them). Only when a plan from the coach is mentioned below and the parent is clearly talking about it. A short reply that comes right after the coach gave or asked about a plan ("we tried it, it helped") counts as talking about it. Choose helpful when they say it worked, helped or went well, and completed only when they say they did it without saying how it went; skipped when they did not do it. Swahili examples: "ilisaidia" or "ilifanya kazi" is helpful, "tulifanya" or "tulijaribu" alone is completed, "hatukufanya" is skipped, "haikufaa" is not_a_fit. A good day or a general win with no plan involved is not feedback. Add a short note if they gave detail. Otherwise null.

profile: edits to a child's saved profile that the parent clearly states about their own child. Use the child's first name exactly as listed under "Children". Fields: age (a whole number, when they say their child is now or has turned an age), gender (girl, boy or non_binary, only when stated outright), interests (something the child loves or is into), challenges (an ongoing difficulty), goals (something the parent wants to work on). Only record challenges or goals when the parent explicitly asks to update, add, note or change them ("add that...", "please note...", "update her goals to..."). Describing a difficulty while asking for help is NOT such a request. Age, gender and interests can be recorded when simply stated. Use mode "add" to add to what is saved, and "replace" only when the parent says it has changed or corrects it ("not into X anymore", "actually it's Y"). Give at most 3 entries. Never invent a child that is not listed. A question or general statement is not a profile edit: "how much screen time is ok for a 7 year old?" or "what should a 5 year old eat?" states nothing about their child, so record nothing. If the message names no child, it is about the child the conversation is currently about (given below), but only when the parent is stating a fact about them. A profile change must be a stable fact the parent states about a specific child. What happened today, a recent incident, a mood, or a problem shared by several children is NOT a profile change. When unsure, [].

behaviors: recurring behaviour patterns the parent describes, so progress can be tracked over time. Use the child's first name (or the child the conversation is currently about if none is named). label is 2 to 4 plain lowercase words such as "bedtime resistance" or "hitting siblings"; if the pattern matches one already tracked for that child (listed below), reuse that exact label. status: emerging (newly noticed in the last few days), ongoing (keeps happening, including anything recurring for weeks), improving (happening less or getting easier), resolved (stopped or no longer a problem). note is what the coach should remember, written as a short factual observation in your own words: what it looks like, how long it has been going on and any trigger the parent named (for example "crying much of the day for about a week"). Never copy the parent's sentence, never a question, never advice or a plan. A concern the parent says has been going on for days or weeks counts as ongoing even if they only say it once ("he has been crying all week" is ongoing). When the parent says it is over, use resolved with the same label. Write the note plainly, with no commentary about the note itself ("observed", "noted", "not yet established"). A concern that is easing or over belongs only in behaviors, never in memory. Record a behaviour only when the parent describes something that repeats or has changed over time, not a single incident, and not an ordinary good or bad day. One easy bedtime, one good evening or one tantrum is not a pattern and must not be recorded as improving or ongoing: improving needs the parent to say it has been happening and is now easing ("lately", "this week", "much better than it used to be"), and resolved needs them to say it stopped. For example "he went to bed without a fight tonight" is one good night, so behaviors must be []. Give at most 2 entries. When unsure, [].`;

export type ScreenOptions = {
  /** Recent turns, oldest first, as "Parent: ..." / "Coach: ..." lines. */
  recent?: string[];
  lastPlan?: string | null;
  children?: string[];
  activeChild?: string;
  /** The child the parent is currently talking about, when it is not the chat's child. */
  focus?: string;
  /** Age and gender for each child, so a pronoun resolves to the right one. */
  profiles?: { name: string; age: number | null; gender: string | null }[];
  /** Facts already saved, by first name, so the same fact is not saved twice. */
  memories?: Record<string, string[]>;
  tracked?: Record<string, string[]>;
  /** The language the parent is writing in, so notes and labels are saved in that language. */
  language?: Language;
};

const clean = (value: unknown, maximum: number) => (typeof value === 'string' ? value.trim().slice(0, maximum) : '');

function parseProfile(raw: unknown): ProfileUpdate[] {
  if (!Array.isArray(raw)) return [];
  const updates: ProfileUpdate[] = [];
  for (const entry of raw.slice(0, 3)) {
    const child = clean(entry?.child, 80);
    if (!child) continue;
    if (entry.field === 'age') {
      const age = Number(entry.value);
      if (Number.isInteger(age) && age >= 0 && age <= 25) updates.push({ child, field: 'age', value: age });
    } else if (entry.field === 'gender') {
      const gender = PROFILE_GENDERS.find((item) => item === entry.value);
      if (gender) updates.push({ child, field: 'gender', value: gender });
    } else if (PROFILE_TEXT_FIELDS.some((item) => item === entry.field)) {
      const value = clean(entry.value, 300);
      if (value) updates.push({ child, field: entry.field, value, mode: entry.mode === 'replace' ? 'replace' : 'add' });
    }
  }
  return updates;
}

function parseBehaviors(raw: unknown): BehaviorUpdate[] {
  if (!Array.isArray(raw)) return [];
  const updates: BehaviorUpdate[] = [];
  for (const entry of raw.slice(0, 2)) {
    const label = clean(entry?.label, 60).toLowerCase();
    const status = BEHAVIOR_STATUSES.find((item) => item === entry?.status);
    const note = clean(entry?.note, 200);
    if (label && status) updates.push({ child: clean(entry.child, 80), label, status, ...(note ? { note } : {}) });
  }
  return updates;
}

/** Renders the children line with the age and gender the screener needs to resolve pronouns. */
function childrenLines(options: ScreenOptions): string {
  if (!options.children?.length) return 'Children: none listed, so profile must be [].';
  const profiles = new Map((options.profiles ?? []).map((profile) => [profile.name.toLowerCase(), profile]));
  const names = options.children.map((name) => {
    const profile = profiles.get(name.toLowerCase());
    const details = [profile?.gender?.replace('_', '-') ?? '', profile && profile.age !== null ? `age ${profile.age}` : ''].filter(Boolean);
    return details.length ? `${name} (${details.join(', ')})` : name;
  });
  const lines = [`Children: ${names.join(', ')}`, `This chat is for: ${options.activeChild ?? options.children[0]}`];
  if (options.focus) lines.push(`The conversation is currently about: ${options.focus}`);
  return lines.join('\n');
}

function savedFacts(options: ScreenOptions): string {
  const lines = Object.entries(options.memories ?? {})
    .filter(([, notes]) => notes.length)
    .map(([name, notes]) => `${name}:\n${notes.slice(0, 8).map((note) => `- ${note.slice(0, 160)}`).join('\n')}`);
  return lines.length ? `Facts already saved (do not save them again or a close paraphrase):\n${lines.join('\n')}\n\n` : '';
}

/**
 * One cheap model pass that runs alongside the coach's reply. It acts as a second opinion on safety
 * (catching phrasing the keyword check misses), picks out facts and outcomes worth recording, and
 * notices edits to any child's profile. It fails open: any error means nothing is flagged or saved.
 */
export async function screenMessage(provider: ChatModelProvider, message: string, options: ScreenOptions = {}): Promise<MessageScreen> {
  const none: MessageScreen = { urgent: false, memory: null, feedback: null, profile: [], behaviors: [] };
  try {
    const recent = options.recent?.length ? `Recent conversation, oldest first:\n${options.recent.map((text) => `- ${text.slice(0, 300)}`).join('\n')}\n\n` : '';
    const plan = options.lastPlan ? `The coach's latest plan suggested: ${options.lastPlan.slice(0, 240)}\n\n` : 'The coach has not given a plan yet, so feedback must be null.\n\n';
    const trackedLines = Object.entries(options.tracked ?? {}).filter(([, labels]) => labels.length).map(([name, labels]) => `${name}: ${labels.join(', ')}`);
    const tracked = trackedLines.length ? `Behaviours already tracked:\n${trackedLines.join('\n')}\n\n` : '';
    const language = options.language === 'sw'
      ? 'The parent may write in Swahili or English, and may mix them. Understand both. Write the memory note, feedback note, behaviour label and behaviour note in Swahili, keeping the parent\'s own words where possible. If the same behaviour is already tracked under an English label, reuse that exact label so it is not tracked twice.'
      : 'The parent may write in Swahili or English, and may mix them. Understand both. Write the memory note, feedback note, behaviour label and behaviour note in English. If the same behaviour is already tracked under a Swahili label, reuse that exact label so it is not tracked twice.';
    const result = await provider.generate({ system: SCREEN_PROMPT, prompt: `${childrenLines(options)}\n\n${savedFacts(options)}${tracked}${language}\n\n${recent}${plan}Latest message:\n${message}`, temperature: 0, maxTokens: 300, json: true });
    const parsed = JSON.parse(/\{[\s\S]*\}/.exec(result.text)?.[0] ?? '{}') as Record<string, any>;
    const category = MEMORY_CATEGORIES.find((item) => item === parsed.memory?.category);
    const memoryNote = clean(parsed.memory?.note, 200);
    const memoryChild = clean(parsed.memory?.child, 80);
    const status = FEEDBACK_STATUSES.find((item) => item === parsed.feedback?.status);
    const feedbackNote = clean(parsed.feedback?.note, 300);
    return {
      urgent: parsed.urgent === true,
      memory: category && memoryNote && !(status && echoesPlan(memoryNote, options.lastPlan)) ? { category, note: memoryNote, ...(memoryChild ? { child: memoryChild } : {}) } : null,
      feedback: status ? { status, ...(feedbackNote ? { note: feedbackNote } : {}) } : null,
      profile: parseProfile(parsed.profile),
      behaviors: parseBehaviors(parsed.behaviors),
    };
  } catch (error) {
    // Fails open, but not silently: a quota or outage here is why facts stop being saved.
    console.warn('Fact extraction failed, nothing was saved from this message:', error instanceof Error ? error.message : String(error));
    return { ...none, failed: true };
  }
}

/** Finds a child by first name, case-insensitively. Returns undefined when the name is missing or ambiguous. */
export function findChildByName<T extends { name: string }>(children: T[], spoken: string): T | undefined {
  const target = spoken.trim().toLowerCase();
  if (!target) return undefined;
  const matches = children.filter((child) => child.name.trim().toLowerCase() === target || child.name.trim().split(/\s+/)[0]?.toLowerCase() === target);
  return matches.length === 1 ? matches[0] : undefined;
}

/** Applies one stated edit to a saved profile value, returning the column changes and a short description. */
export function applyProfileUpdate(current: { age: number | null; gender: string | null; interests: string | null; challenges: string | null; goals: string | null }, update: ProfileUpdate): { changes: Record<string, unknown>; text: string } | null {
  if (update.field === 'age') return current.age === update.value ? null : { changes: { age: update.value }, text: `age ${update.value}` };
  if (update.field === 'gender') return current.gender === update.value ? null : { changes: { gender: update.value }, text: update.value.replace('_', '-') };
  const existing = current[update.field]?.trim() ?? '';
  if (update.mode === 'add' && existing.toLowerCase().includes(update.value.toLowerCase())) return null;
  const next = (update.mode === 'add' && existing ? `${existing}, ${update.value}` : update.value).slice(0, 500);
  return { changes: { [update.field]: next }, text: `${update.field}: ${update.value}` };
}
