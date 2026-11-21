import { createDailyGuidance, type DailyGuidance, type GuidanceProfile } from '../guidance/plan';
import { aimLine } from '../guidance/library';
import { SYSTEM_PROMPT } from '../coach/persona';
import type { ChildProgress } from '../children/service';
import { developmentalStage } from '../development/stage';
import { plainDashes } from '../../lib/text';
import { languageName, type Language } from '../../lib/language';


export type ChatTurn = { role: 'parent' | 'coach'; content: string };

export type CoachingContext = GuidanceProfile & {
  latestFeedback?: { status: string; note: string | null };
  recentFeedback?: { status: string; note: string | null }[];
  memories?: { category: string; note: string }[];
  latestCheckIn?: { wins: string | null; challenge: string | null; nextStep: string | null } | null;
  /** Earlier turns in this conversation, oldest first, not including the message being answered. */
  history?: ChatTurn[];
  /** Behaviour patterns being tracked for this child, newest first. */
  behaviors?: { label: string; status: string; trend: string }[];
  /** The parent's other children, so the coach can talk about any of them without a switch. */
  siblings?: { name: string; age: number | null; gender: string | null; interests: string | null; challenges: string | null; goals: string | null; notes?: string[] }[];
  /** Rolling summary of the conversation before `history`. */
  summary?: string | null;
  /** The latest plan the coach gave, and whether the parent has said how it went. */
  /** The coach started the latest message in this chat (a follow-up, the weekly check-in or a topic) and the parent may be answering it. */
  openNudge?: { kind: 'followup' | 'checkin' | 'topic' };
  /** The message being answered, so a tool can check what the parent actually asked for. */
  parentMessage?: string;
  /** Who the message is about, decided in code before the coach answers. */
  subjectMode?: 'named' | 'only' | 'continuing' | 'inferred' | 'ask' | 'general';
  /** False when the subject is a guess or unclear, so nothing may be saved about any child this turn. */
  canSaveFacts?: boolean;
  /** First names the message is about, when the chat resolved them. Empty means none is clear. */
  focusNames?: string[];
  /** Replaces the default focus line when the chat has resolved who the message is about. */
  subjectGuidance?: string;
  /** Milestones near the child's age that the parent has not answered yet, and any worth gently mentioning to a clinic. */
  milestones?: { ask: { key: string; text: string }[]; watch: { key: string; text: string; reason: 'past_typical' | 'lost' }[] };
  /** Reference notes (paraphrased from parenting and child-development sources) that match this message. */
  knowledge?: { source: string; note: string }[];
  /** Library activities that fit this child right now. A plan must be built from one of these. */
  activityCandidates?: { key: string; aim: string; title: string; description: string; minutes: number; materials: string }[];
  lastPlan?: { id?: string; activity: string; daysAgo: number; rated: boolean } | null;
  /** The language of the parent's latest message; replies and fixed copy follow it. */
  language?: Language;
  /** Set when the message is being answered late because the coach was unavailable when it was sent. */
  lateness?: { minutes: number };
  /** A destructive request the parent was asked to confirm, waiting for their yes or no. */
  pendingAction?: { id: string; summary: string } | null;
};

export type ChatAttachment =
  | { type: 'plan'; plan: DailyGuidance; /** Set once the plan is stored, so a rating can be tied to it. */ planId?: string }
  | { type: 'progress'; progress: ChildProgress }
  | { type: 'saved'; kind: 'memory' | 'feedback' | 'profile' | 'behavior' | 'child' | 'checkin' | 'milestone' | 'setting' | 'support'; text: string }

export type CoachReply = {
  /** True when no real answer could be produced. The caller keeps the message and answers it later; `content` is not for the parent. */
  unavailable?: boolean;
  content: string;
  source: string;
  why: string;
  attachments?: ChatAttachment[];
};

export const MEMORY_CATEGORIES = ['preference', 'strength', 'routine', 'strategy'] as const;
export const FEEDBACK_STATUSES = ['completed', 'skipped', 'helpful', 'not_a_fit'] as const;

export type CoachTools = { getProgress(): Promise<ChildProgress> };

export type ToolRunResult = { response: Record<string, unknown>; attachments?: ChatAttachment[] };
/** The tools the model may call in a turn, and how to run them. */
export type Toolbox = { declarations: ToolDeclaration[]; run(call: ToolCall): Promise<ToolRunResult> };

export type ModelTurn = { role: 'user' | 'model'; text: string };

export type ToolDeclaration = { name: string; description: string; parameters: Record<string, unknown> };
export type ToolCall = { id?: string; name: string; args: Record<string, unknown> };
/** One round of tool use: what the model said (echoed back verbatim) and what each call returned. */
export type ToolRound = { modelParts: unknown[]; results: { id?: string; name: string; response: Record<string, unknown> }[] };

export type NormalizedChatRequest = {
  system: string;
  /** The parent's current message. */
  prompt: string;
  /** Earlier turns, oldest first, alternating and starting with the parent. */
  history?: ModelTurn[];
  tools?: ToolDeclaration[];
  toolRounds?: ToolRound[];
  /** Ask the model for a JSON object (used for the screening pass). */
  json?: boolean;
  /** A strict JSON schema the answer must match. Takes the place of `json` when given. */
  schema?: { name: string; schema: Record<string, unknown> };
  temperature: number;
  maxTokens: number;
};

export type NormalizedChatResponse = { text: string; toolCalls?: ToolCall[]; modelParts?: unknown[] };

export interface ChatModelProvider {
  generate(request: NormalizedChatRequest): Promise<NormalizedChatResponse>;
}

export interface CoachResponder {
  reply(parentMessage: string, context: CoachingContext, provider?: ChatModelProvider, tools?: CoachTools | Toolbox): Promise<CoachReply>;
}

const HISTORY_TURNS = 20;
const TURN_CHARACTERS = 2000;
const HISTORY_CHARACTERS = 5000;
// Older replies were stored with a fixed disclaimer appended; keep it out of the model's view.
const STORED_DISCLAIMER = /\n\nRaise Safe offers practical coaching, not diagnosis or emergency support\.[\s\S]*$/;

const clean = (value: string | null | undefined, maximum = 300) => value?.trim().slice(0, maximum) || '';
export const firstName = (name: string) => name.trim().split(/\s+/)[0] || 'your child';
const categoryLabel: Record<string, string> = { preference: 'preference', strength: 'strength', routine: 'routine', strategy: 'strategy that works' };

const PRONOUNS: Record<string, string> = { girl: 'she/her', boy: 'he/him', non_binary: 'they/them' };

type Subject = { name: string; age: number | null; gender?: string | null; interests: string | null; challenges: string | null; goals: string | null };

/** One child's facts as a block of their own, with the name on every line so nothing drifts to another child. */
function subjectBlock(subject: Subject, facts: [string, string][], focused: boolean, language: Language): string {
  const name = firstName(subject.name);
  const pronouns = PRONOUNS[subject.gender ?? ''];
  const lines = [`${focused ? 'THE CHILD THIS MESSAGE IS ABOUT' : 'Another child, not the subject of this message'}: ${name}${subject.age !== null ? `, age ${subject.age}` : ''}${pronouns ? `, pronouns ${pronouns}` : ''}`];
  const limit = focused ? 300 : 100;
  const add = (label: string, value: string) => { if (value) lines.push(`${name}'s ${label}: ${value}`); };
  const stage = focused ? developmentalStage(subject.age, language) : null;
  if (stage) add('developmental stage', `${stage.label} (ages ${stage.ages}). ${stage.summary} Common at this stage: ${stage.typical.join('; ')}. What tends to help: ${stage.helps.join('; ')}.`);
  add('interests', clean(subject.interests, limit));
  add('difficulties', clean(subject.challenges, limit));
  add('goals', clean(subject.goals, limit));
  for (const [label, value] of facts) add(label, value);
  return lines.join('\n');
}

export function profileBlock(context: CoachingContext, focus: string[] = [firstName(context.name)]): string {
  const language = context.language ?? 'en';
  const chat = firstName(context.name);
  const chatFacts: [string, string][] = [];
  if (context.behaviors?.length) chatFacts.push(['tracked behaviours', context.behaviors.slice(0, 8).map((behavior) => `${behavior.label} (${behavior.status}${behavior.trend === 'better' ? ', getting better' : behavior.trend === 'worse' ? ', getting worse' : ''})`).join('; ')]);
  for (const memory of (context.memories ?? []).slice(0, 8)) chatFacts.push([`saved ${categoryLabel[memory.category] ?? 'note'}`, clean(memory.note, 200)]);
  const feedback = context.recentFeedback ?? (context.latestFeedback ? [context.latestFeedback] : []);
  for (const item of feedback.slice(0, 3)) chatFacts.push(['recent activity', `${item.status.replaceAll('_', ' ')}${item.note ? ` ("${clean(item.note, 160)}")` : ''}`]);
  if (context.latestCheckIn) {
    chatFacts.push(['latest weekly check-in, went well', clean(context.latestCheckIn.wins, 200)]);
    chatFacts.push(['latest weekly check-in, felt hard', clean(context.latestCheckIn.challenge, 200)]);
    chatFacts.push(['latest weekly check-in, next step', clean(context.latestCheckIn.nextStep, 200)]);
  }
  const blocks = [
    { name: chat, text: subjectBlock(context, chatFacts, focus.includes(chat), language) },
    ...(context.siblings ?? []).slice(0, 6).map((sibling) => ({
      name: firstName(sibling.name),
      text: subjectBlock(sibling, (sibling.notes ?? []).slice(0, 3).map((note): [string, string] => ['saved note', clean(note, 120)]), focus.includes(firstName(sibling.name)), language),
    })),
  ];
  // The child the message is about comes first.
  blocks.sort((x, y) => Number(focus.includes(y.name)) - Number(focus.includes(x.name)));
  const extra: string[] = [];
  if (clean(context.summary, 1200)) extra.push(`Earlier conversations (summary; it may mention several children, so go by the name attached to each fact): ${clean(context.summary, 1200)}`);
  if (context.lastPlan) {
    const when = context.lastPlan.daysAgo <= 0 ? 'today' : context.lastPlan.daysAgo === 1 ? 'yesterday' : `${context.lastPlan.daysAgo} days ago`;
    extra.push(`Last plan you gave in this chat (${when}): ${clean(context.lastPlan.activity, 240)}. ${context.lastPlan.rated ? 'The parent has already said how it went.' : 'The parent has not said how it went. Ask about it naturally when it fits, not as your first words every time.'}`);
  }
  if (context.knowledge?.length) {
    extra.push(`Background ideas from reference sources, only if they truly fit what the parent just said (use at most one, in your own words, fitted to this child; do not quote, and do not name the source unless the parent asks where an idea comes from):\n${context.knowledge.map((item) => `- ${item.note} [${item.source}]`).join('\n')}`);
  }
  if (context.activityCandidates?.length) {
    extra.push(`Library activities you may build a plan from (pick one by its key and reword it for this child; never invent a different activity):\n${context.activityCandidates.map((item) => `- ${item.key} [${item.aim}, about ${item.minutes} min${item.materials ? `, needs ${item.materials}` : ''}]: ${item.title}. ${item.description}`).join('\n')}`);
  }
  return `What you know about the children (background only; most replies should not mention anything here, each block belongs to one child only and facts never transfer between blocks):\n${blocks.map((block) => block.text).join('\n\n')}${extra.length ? `\n\n${extra.join('\n')}` : ''}`;
}

/** Turns stored messages into alternating model turns that begin with the parent. */
export function toModelTurns(history: ChatTurn[] = []): ModelTurn[] {
  const turns: ModelTurn[] = [];
  for (const turn of history.slice(-HISTORY_TURNS)) {
    const text = turn.content.replace(STORED_DISCLAIMER, '').trim().slice(0, TURN_CHARACTERS);
    if (!text) continue;
    const role = turn.role === 'parent' ? 'user' : 'model';
    const last = turns[turns.length - 1];
    if (last && last.role === role) last.text = `${last.text}\n${text}`;
    else turns.push({ role, text });
  }
  while (turns.length && (turns[0]!.role !== 'user' || turns.reduce((total, turn) => total + turn.text.length, 0) > HISTORY_CHARACTERS)) turns.shift();
  return turns;
}

export const CORE_TOOL_DECLARATIONS: ToolDeclaration[] = [
  {
    name: 'create_plan',
    description: 'Show the parent a short plan card for today, built from ONE of the listed library activities and reworded for this child.',
    parameters: {
      type: 'OBJECT',
      properties: {
        activity_key: { type: 'STRING', description: 'The key of the library activity this plan is built from, exactly as listed.' },
        daily_focus: { type: 'STRING', description: 'One sentence: what to support today.' },
        activity: { type: 'STRING', description: 'That activity reworded for this child and what the parent said, in one or two sentences.' },
        conversation_starter: { type: 'STRING', description: 'A line the parent can say to their child.' },
        reflection: { type: 'STRING', description: 'A question for the parent to think about afterwards.' },
      },
      required: ['activity_key', 'daily_focus', 'activity', 'conversation_starter', 'reflection'],
    },
  },
  {
    name: 'get_progress',
    description: 'Look up how the parent and child are doing: activity updates, completed and helpful activities, weekly check-ins and saved memories.',
    parameters: { type: 'OBJECT', properties: {} },
  },
];

export const MAX_TOOL_ROUNDS = 3;
export const field = (value: unknown, maximum = 300) => (typeof value === 'string' ? value.trim().slice(0, maximum) : '');

const isToolbox = (value: CoachTools | Toolbox | undefined): value is Toolbox => Boolean(value && 'declarations' in value && 'run' in value);

/** The two tools that need no database writes: showing a plan card and looking up progress. */
export function coreToolbox(context: CoachingContext, tools?: CoachTools): Toolbox {
  return {
    declarations: CORE_TOOL_DECLARATIONS,
    async run(call) {
      if (call.name === 'create_plan') {
        if (context.canSaveFacts === false) return { response: { status: 'not_yet', hint: 'You do not yet know which child the parent means. Ask them first and do not make a plan until they answer.' } };
        if (!planAllowed(context.parentMessage, context.history)) return { response: { status: 'not_yet', hint: 'The parent has not asked for a plan and has not agreed to one. Do not create a plan. Reply to what they said. If they only said yes or ok to a general invitation, ask one short, open question about what they would like to talk about. Offer a plan only after you understand what is going on.' } };
        const plan = {
          dailyFocus: field(call.args.daily_focus), activity: field(call.args.activity),
          conversationStarter: field(call.args.conversation_starter), reflection: field(call.args.reflection),
        };
        if (!plan.dailyFocus || !plan.activity) return { response: { error: 'daily_focus and activity are required' } };
        const chosen = (context.activityCandidates ?? []).find((item) => item.key === field(call.args.activity_key, 80));
        // With a library available, a plan has to come from it; without one (not set up yet) the plan is still allowed.
        if (context.activityCandidates?.length && !chosen) return { response: { error: `activity_key must be one of: ${context.activityCandidates.map((item) => item.key).join(', ')}` } };
        const safetyNote = createDailyGuidance(context, context.language).safetyNote;
        const language = context.language ?? 'en';
        const library = chosen ? { activityKey: chosen.key, aim: chosen.aim, aimLine: aimLine(chosen.aim, language) } : {};
        return { response: { status: 'The plan card is now shown to the parent.' }, attachments: [{ type: 'plan', plan: { ...plan, safetyNote, ...library } }] };
      }
      if (call.name === 'get_progress' && tools) {
        const progress = await tools.getProgress();
        return { response: { ...progress }, attachments: [{ type: 'progress', progress }] };
      }
      return { response: { error: 'That tool is not available.' } };
    },
  };
}

const PLAN_REQUEST = /\b(plan|ideas?|suggest(ion)?s?|activity|activities|what (can|should) i (do|try)|what do i do|how (can|do|should) i|any tips|help me|mpango|wazo|shughuli|nifanye nini|nisaidie|shauri)\b/i;
const AGREEMENT = /^\s*(yes|yeah|yep|yup|ok|okay|sure|please|go ahead|let'?s do it|why not|do it|ndiyo|ndio|sawa|naam|tafadhali|haya)\b/i;

/**
 * A plan is built only when the parent asked for one, or said yes to a plan the coach offered. A bare "yeah" to a general
 * "I'm here if you want to talk" is not a request. This is checked in code, whatever the model decides.
 */
export function planAllowed(parentMessage: string | undefined, history: ChatTurn[] = []): boolean {
  const message = (parentMessage ?? '').trim();
  if (!message) return true;
  if (PLAN_REQUEST.test(message)) return true;
  const lastCoach = [...history].reverse().find((turn) => turn.role === 'coach')?.content ?? '';
  const offered = /\b(plan|mpango)\b/i.test(lastCoach) && lastCoach.trim().endsWith('?');
  return offered && AGREEMENT.test(message);
}

const CLOSING = /\b(thanks|thank you|thx|that helps|that helped|got it|will try|i'll try|makes sense|good idea|sounds good|feel better|much better|bye|goodnight|good night|talk later|that's all|all good|appreciate)\b/i;

/** Per-turn steering so the coach knows where the conversation is, not just what was said. */
export function turnGuidance(parentMessage: string, history: ChatTurn[] = []): string {
  const coachTurns = history.filter((turn) => turn.role === 'coach').slice(-3);
  const lastStatement = [...coachTurns].reverse().findIndex((turn) => !turn.content.trim().endsWith('?'));
  const askedInARow = lastStatement === -1 ? coachTurns.length : lastStatement;
  const lines: string[] = [];
  const words = parentMessage.trim().split(/\s+/).length;
  const lastCoach = coachTurns[coachTurns.length - 1]?.content ?? '';
  const offered = /(plan|mpango|ideas|idea|wazo)/i.test(lastCoach) && lastCoach.trim().endsWith("?");
  if (words <= 3 && AGREEMENT.test(parentMessage) && !parentMessage.includes('?') && !offered) {
    lines.push('The parent only said a short yes or ok. They have not told you anything new. Do not give advice, ideas or a plan. Reply in one short, warm line: either one open question about what is on their mind, or a quiet note that you are here. Do not repeat what you already said.');
  } else if (CLOSING.test(parentMessage) && words <= 25 && !parentMessage.includes('?')) {
    lines.push('The parent seems to be wrapping up. Close the conversation warmly in one or two sentences, with no question and no new topic.');
  } else if (askedInARow >= 2) {
    lines.push('You have asked questions in your last replies. Do not ask a question this time. Respond to what they said and offer one idea or reassurance.');
  } else if (askedInARow === 1) {
    lines.push('You asked a question last time. Only ask another if you still need one specific thing.');
  }
  return lines.length ? `\n\nFor this reply: ${lines.join(' ')}` : '';
}

const escapeRegExp = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const mentions = (text: string, name: string) => new RegExp(`(^|[^\\p{L}])${escapeRegExp(name)}(?=$|[^\\p{L}])`, 'iu').test(text);

/** True when two words differ by at most one inserted, dropped or changed letter. */
function withinOneEdit(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  let j = 0;
  let edits = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { i++; j++; continue; }
    if (++edits > 1) return false;
    if (a.length > b.length) i++;
    else if (b.length > a.length) j++;
    else { i++; j++; }
  }
  return edits + (a.length - i) + (b.length - j) <= 1;
}

/**
 * The children a message names. Exact first names win; otherwise a word one letter off a unique name
 * ("Joavani" for Joavany) counts, so a typo does not silently fall back to the chat's own child.
 */
export function namedIn(text: string, names: string[]): string[] {
  const exact = names.filter((name) => mentions(text, name));
  if (exact.length) return exact;
  const words = text.toLowerCase().match(/\p{L}+/gu) ?? [];
  const close = names.filter((name) => name.length >= 4 && words.some((word) => word.length >= 4 && withinOneEdit(word, name.toLowerCase())));
  return close.length === 1 ? close : [];
}

type Focus = { kind: 'named' | 'thread' | 'default'; names: string[] };

/**
 * Works out which child the parent is talking about: whoever the latest message names, otherwise whoever
 * they named most recently, otherwise the child this chat belongs to. Names are matched in code so the
 * model does not have to track the thread on its own.
 */
export function resolveFocus(parentMessage: string, context: CoachingContext): Focus {
  const chatChild = firstName(context.name);
  const names = [chatChild, ...(context.siblings ?? []).map((sibling) => firstName(sibling.name))];
  const now = namedIn(parentMessage, names);
  if (now.length) return { kind: 'named', names: now };
  for (const turn of [...(context.history ?? [])].reverse()) {
    if (turn.role !== 'parent') continue;
    const before = namedIn(turn.content, names);
    if (before.length === 1) return { kind: 'thread', names: before };
    if (before.length > 1) break;
  }
  return { kind: 'default', names: [chatChild] };
}

export function focusGuidance(parentMessage: string, context: CoachingContext): string {
  if (!context.siblings?.length) return '';
  const focus = resolveFocus(parentMessage, context);
  const [first] = focus.names;
  if (focus.kind === 'named' && focus.names.length > 1) return `

The parent's latest message names ${focus.names.join(' and ')}. Keep their details and pronouns strictly separate and say which child each point is about.`;
  if (focus.kind === 'named') return `

The parent's latest message is about ${first}. Use only ${first}'s details and pronouns.`;
  if (focus.kind === 'thread') return `

The parent has not named a child in this message, so they most likely still mean ${first}, who they were just talking about. Use only ${first}'s details and pronouns, and check if it is unclear.`;
  return `

The parent has not named a child in this message. Assume ${first} unless it is unclear.`;
}

/** Pins the reply to the language the parent wrote in, including anything inside a plan card. */
function languageGuidance(language: Language): string {
  const name = languageName(language);
  return `

The parent is writing in ${name}. Write your whole reply in ${name}, and write any plan card fields in ${name} too. If they mix languages, follow the one they use most and keep the tone natural.${language === 'sw' ? ' Use everyday Kenyan or Tanzanian Swahili, not formal or religious phrasing.' : ''}`;
}

/** How long ago, in words the model can repeat to a parent. */
export function describeDelay(minutes: number, language: Language): string {
  const hours = Math.round(minutes / 60);
  if (minutes < 90) return language === 'sw' ? `dakika ${Math.max(1, Math.round(minutes))} zilizopita` : `${Math.max(1, Math.round(minutes))} minutes ago`;
  if (hours < 36) return language === 'sw' ? `saa ${hours} zilizopita` : `${hours} hours ago`;
  const days = Math.round(hours / 24);
  return language === 'sw' ? `siku ${days} zilizopita` : `${days} days ago`;
}

/** Tells the model its answer is late and how to handle that. */
export function latenessGuidance(lateness: { minutes: number } | undefined, language: Language): string {
  if (!lateness) return '';
  return `\n\nTHIS MESSAGE IS LATE. The parent wrote it ${describeDelay(lateness.minutes, language)}, and you could not answer until now because the service was unavailable. Say sorry for the wait in a few words, with no excuses and no technical detail, then respond to what they actually wrote, the way a friend would who replied late. Match the size of their message. If it was only a greeting or small talk (for example "hi" or "hello"), reply with a short sorry and a greeting back, one short line, and nothing else: do not recap, do not ask how things are going with the child, and do not ask whether anything has changed. Only if they described a situation or asked something that may have moved on since, answer it and then, if it truly matters, ask whether it is still the same. Keep it short.`;
}

/** Tells the model a destructive request is waiting for the parent's answer, and how to treat their reply. */
/** Tells the coach what it started, so the parent's answer is handled as that conversation and not as a fresh one. */
/** What the coach may ask about milestones, and what it may gently suggest. Never a score, never a diagnosis. */
export function milestoneGuidance(milestones: CoachingContext['milestones']): string {
  if (!milestones || (!milestones.ask.length && !milestones.watch.length)) return '';
  const lines = ['', 'MILESTONES (a guide for conversation, never a score or a diagnosis)'];
  if (milestones.ask.length) {
    lines.push('Milestones near the age of this child that the parent has not answered yet: ' + milestones.ask.map((item) => `${item.key} = ${item.text}`).join('; ') + '.');
    lines.push('You may ask about at most ONE of these, only when it fits naturally (for example when the parent talks about development, speech, play or what the child can do now), as a gentle question. Never run through them as a list. Whenever the parent tells you, even in passing, that the child does one of these, does not do it yet, or has stopped, call record_milestone with that key (one call per milestone; several in one message is fine). Do not record a milestone the parent has not told you about.');
  }
  if (milestones.watch.length) {
    lines.push('The parent has said: ' + milestones.watch.map((item) => `${item.text} (${item.reason === 'lost' ? 'used to, has stopped' : 'not yet'})`).join('; ') + '.');
    lines.push('If it comes up naturally, say warmly that children develop at different paces and that it is worth mentioning to a clinic nurse or paediatrician at the next visit. Do NOT say anything is wrong, do not name a condition, and do not rate or compare the child. If a skill has been lost, suggest seeing a clinic soon.');
  }
  return lines.join('\n');
}

export function nudgeGuidance(open: CoachingContext['openNudge']): string {
  if (!open) return '';
  const lines = {
    followup: 'You started this conversation to ask how your latest plan went. Treat their reply as the answer: if they say how it went, record it with rate_plan (plain words are fine), react to what they noticed, then offer one small next step. Do not ask how it went again.',
    checkin: 'You started the weekly check-in. Gather three things, one question at a time and in a friendly way: what went well, what was hard, and what they want to try next. Keep track of which you have. Do NOT save after the first answer. Call save_check_in ONCE, with everything the parent said in their own words, after you have all three or the parent signals they are finished (for example thanks, that is all). Then close warmly in a sentence or two. Do not make a plan or suggest new activities during the check-in unless they ask.',
    topic: 'You started this by offering a conversation topic to try with their child. React to what they say about it, help with what to listen for, and keep it light. No lecture.',
  } as const;
  return `\n\nContext for this reply: ${lines[open.kind]}`;
}

export function confirmationGuidance(pending: CoachingContext['pendingAction']): string {
  if (!pending) return '';
  return `\n\nWAITING FOR A YES OR NO: you asked the parent to confirm this: ${pending.summary}. If their latest message clearly says yes, call confirm_action. If it clearly says no or changes their mind, call cancel_action. If it is about something else, answer it and do not confirm. If it is unclear, ask once, briefly. Never call confirm_action unless they have just said yes.`;
}

function normalizedRequest(parentMessage: string, context: CoachingContext): NormalizedChatRequest {
  const history = toModelTurns(context.history);
  // The current message is sent as its own turn; if the stored history already ended on a parent turn, merge to keep roles alternating.
  return {
    system: `${SYSTEM_PROMPT}\n\n${profileBlock(context, context.focusNames ?? resolveFocus(parentMessage, context).names)}${context.subjectGuidance ?? focusGuidance(parentMessage, context)}${turnGuidance(parentMessage, context.history)}${languageGuidance(context.language ?? 'en')}${latenessGuidance(context.lateness, context.language ?? 'en')}${confirmationGuidance(context.pendingAction)}${nudgeGuidance(context.openNudge)}${milestoneGuidance(context.milestones)}`,
    prompt: parentMessage.trim(),
    ...(history.length ? { history } : {}),
    temperature: 0.8,
    maxTokens: 300,
  };
}

function explain(context: CoachingContext): { source: string; why: string } {
  const name = firstName(context.name);
  const used: string[] = [];
  if (clean(context.challenges)) used.push(`${name}’s challenge`);
  if (clean(context.goals)) used.push('your goal');
  if (clean(context.interests)) used.push('their interests');
  if (context.memories?.length) used.push('things you saved to remember');
  if (context.recentFeedback?.length || context.latestFeedback) used.push('your recent activity feedback');
  if (context.latestCheckIn) used.push('your latest check-in');
  const earlier = (context.history?.length ?? 0) > 0;
  return {
    source: `Your message${earlier ? ', our recent chat' : ''} and ${name}’s saved profile`,
    why: `I replied to what you just shared${earlier ? ' and kept our conversation so far in mind' : ''}${used.length ? `, and drew on ${used.join(', ')}` : ''}. Your messages and this profile are sent to the AI model that writes my replies.`,
  };
}

function deterministicReply(context: CoachingContext, reason?: string): CoachReply {
  const language = context.language ?? 'en';
  const guidance = createDailyGuidance(context, language);
  return {
    content: language === 'sw'
      ? `Sikuweza kufikiria hili vizuri sasa hivi, kwa hivyo hapa kuna jambo rahisi kwa muda: ${guidance.activity}\n\nUnaweza kumwuliza: ${guidance.conversationStarter}\n\nNijaribu tena baada ya muda kidogo na nitajibu ulichoandika.`
      : `I couldn’t think this through properly just now, so here’s something simple while that settles: ${guidance.activity}\n\nYou could ask: ${guidance.conversationStarter}\n\nTry me again in a moment and I’ll respond to what you wrote.`,
    source: reason ? `Simplified guidance (${reason})` : 'Saved child profile and today’s guidance',
    why: 'The AI model was unavailable, so this is a fixed suggestion built from the saved age range, interests, challenge and goal. It is not a reply to your message.',
  };
}

const SUMMARY_PROMPT = `You keep a coach's private notes about a parent and child. Merge the previous notes with the new conversation into updated notes of at most 120 words. Keep only what a coach would want to remember later: the child's behaviours and what triggers them, what the parent tried and how it went, what worked, the parent's worries and feelings, and any open follow-ups. Write plain sentences, no headings or lists, no advice, and never include anything the parent did not say. When more than one child is listed, name the child each fact is about every time and never use he, she or they in place of a name.`;

/** Folds older turns into the running summary so the coach keeps context beyond the recent messages. */
export async function summarizeConversation(provider: ChatModelProvider, previous: string | null, turns: ChatTurn[], childName: string, family: string[] = [], language: Language = 'en'): Promise<string> {
  const transcript = turns.map((turn) => `${turn.role === 'parent' ? 'Parent' : 'Coach'}: ${turn.content.replace(STORED_DISCLAIMER, '').trim().slice(0, TURN_CHARACTERS)}`).join('\n');
  const result = await provider.generate({
    system: SUMMARY_PROMPT,
    prompt: `${childName ? `Child's first name: ${firstName(childName)}\n` : ''}${family.length > 1 ? `All the parent's children: ${family.map(firstName).join(', ')}. The chat covers all of them, so start each note with the name of the child it is about.\n` : ''}Write the notes in ${languageName(language)}.\n\nPrevious notes:\n${previous?.trim() || '(none yet)'}\n\nNew conversation:\n${transcript}\n\nUpdated notes:`,
    temperature: 0.2,
    maxTokens: 300,
  });
  return result.text.trim().slice(0, 1200);
}

const REPLY_WORD_LIMIT = 60;

/**
 * The model usually keeps itself short. When it does not, drop whole trailing sentences so a long
 * answer is never cut mid-thought, while the parent still gets the opening of the reply intact.
 */
export function trimReply(text: string): string {
  const clean = plainDashes(text).trim();
  if (clean.split(/\s+/).filter(Boolean).length <= REPLY_WORD_LIMIT) return clean;
  // Keep whole sentences from the start, and keep the blank lines that separate one idea from the next.
  const kept: string[] = [];
  let words = 0;
  outer: for (const paragraph of clean.split(/\n\s*\n/)) {
    const sentences = paragraph.replace(/\s+/g, ' ').match(/[^.!?]+[.!?]+["')\]]*|[^.!?]+$/g) ?? [paragraph];
    let current = '';
    for (const sentence of sentences) {
      const count = sentence.trim().split(/\s+/).length;
      if (words > 0 && words + count > REPLY_WORD_LIMIT) { if (current) kept.push(current.trim()); break outer; }
      current += `${sentence} `;
      words += count;
    }
    kept.push(current.trim());
  }
  return kept.join('\n\n') || clean;
}

class ConversationalCoachResponder implements CoachResponder {
  async reply(parentMessage: string, context: CoachingContext, provider?: ChatModelProvider, tools?: CoachTools): Promise<CoachReply> {
    if (!provider) return { ...deterministicReply(context, 'the AI model is not available'), unavailable: true };
    const toolbox: Toolbox = isToolbox(tools) ? tools : coreToolbox(context, tools);

    try {
      const base = normalizedRequest(parentMessage, context);
      const rounds: ToolRound[] = [];
      const attachments: ChatAttachment[] = [];
      for (let attempt = 0; attempt <= MAX_TOOL_ROUNDS; attempt++) {
        // The last attempt omits the tools so the model has to answer in words.
        const result = await provider.generate({ ...base, ...(attempt < MAX_TOOL_ROUNDS ? { tools: toolbox.declarations } : {}), toolRounds: rounds });
        if (!result.toolCalls?.length) {
          if (!result.text) throw new Error('Configured model returned no response');
          return { content: trimReply(result.text), ...explain(context), ...(attachments.length ? { attachments } : {}) };
        }
        const results: ToolRound['results'] = [];
        for (const call of result.toolCalls) {
          const done = await toolbox.run(call).catch(() => ({ response: { error: 'That did not work.' } } as ToolRunResult));
          for (const attachment of done.attachments ?? []) attachments.push(attachment);
          results.push({ id: call.id, name: call.name, response: done.response });
        }
        rounds.push({ modelParts: result.modelParts ?? [], results });
      }
      throw new Error('Configured model returned no response');
    } catch {
      return { ...deterministicReply(context, 'the AI model was unavailable or reached its limit'), unavailable: true };
    }
  }
}

export const coachResponder: CoachResponder = new ConversationalCoachResponder();
