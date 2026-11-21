import * as childrenService from '../children/service';
import type { DatabaseClient } from '../../lib/prisma';
import type { Language } from '../../lib/language';
import type { AiRouter } from '../ai/router';
import { dateKeyOrToday, savePlan } from '../guidance/repository';
import { createSafetyEscalationReply, isUrgentSafetyConcern } from '../safety/escalation';
import { recordBehavior } from '../behavior/service';
import type { SupportEnv } from '../support/service';
import { openAction } from '../coach/actions';
import { buildToolbox } from '../coach/tools';
import { editChildProfile, recordOutcome, saveMemory, type WriteDeps } from '../coach/writes';
import { buildCoachContext, type CoachBundle } from './context';
import { coachResponder, firstName, type ChatAttachment, type CoachingContext, type CoachReply } from './responder';
import { acceptableClarification, canSave, clarifyingQuestion, decideSubject, needsClarity, type Member, guessSubject, needsGuess, subjectGuidance, type RecentTurn, type Subject } from '../coach/subject';
import { findChildByName, screenMessage, type MessageScreen } from './screen';

/**
 * One turn of the coach: take a parent's message, answer it, and record what should be remembered.
 * Used by the live message route and by the jobs that answer delayed messages, so both behave the same.
 * Nothing here knows about HTTP or the hosting platform.
 */
export type TurnDeps = {
  db: DatabaseClient;
  /** The raw database handle, still used by older SQL helpers (behaviors, progress, support). */
  d1: D1Database;
  router: AiRouter;
  /** Runs a task after the response where the host allows it. */
  defer: (task: Promise<unknown>) => void;
  /** Settings the support tool needs to email the team. */
  supportEnv?: SupportEnv;
};

export type TurnInput = {
  userId: string;
  message: string;
  language: Language;
  /** Where the parent is talking from, for example "app". */
  channel?: string;
  /** The parent's own calendar day, for plans made in this turn. */
  date?: string;
  /** When the parent wrote it. Used with `late` for delayed answers. */
  sentAt: Date;
  late?: boolean;
  conversation: { id: string; summary: string | null; summarizedMessages: number };
};

export type Notes = 'on' | 'off' | 'failed';
type AnsweredReply = CoachReply & { attachments: ChatAttachment[] };

export type TurnResult =
  | { kind: 'unavailable' }
  | { kind: 'answered'; reply: AnsweredReply; flagged: boolean; notes: Notes; childDeleted: boolean; /** The child this message was about, when that was clear. Stored on the messages so the next one can carry on. */ subjectChildId: string | null };

// Saved chips are shown to the parent, so statuses follow their language.
const STATUS_TEXT: Record<Language, Record<string, string>> = {
  en: { emerging: 'emerging', ongoing: 'ongoing', improving: 'improving', resolved: 'resolved', completed: 'completed', skipped: 'skipped', helpful: 'helpful', not_a_fit: 'not a fit' },
  sw: { emerging: 'imeanza', ongoing: 'inaendelea', improving: 'inaboreka', resolved: 'imekwisha', completed: 'imekamilika', skipped: 'imeachwa', helpful: 'ilisaidia', not_a_fit: 'haikufaa' },
};
const statusText = (language: Language, status: string) => STATUS_TEXT[language][status] ?? status.replaceAll('_', ' ');

type Family = CoachBundle['family'];

/** What the screener is told about the family and the conversation so far. */
function screenOptions(bundle: CoachBundle, input: Pick<TurnInput, 'language'>, focusNames: string[]) {
  const { family, tracked, siblingNotes, context } = bundle;
  const savedFacts: Record<string, string[]> = {};
  if (context.memories?.length) savedFacts[firstName(bundle.child.name)] = context.memories.map((memory) => memory.note);
  for (const [id, notes] of siblingNotes) {
    const member = family.find((item) => item.id === id);
    if (member) savedFacts[firstName(member.name)] = notes;
  }
  return {
    recent: (context.history ?? []).slice(-4).map((turn) => `${turn.role === 'parent' ? 'Parent' : 'Coach'}: ${turn.content}`),
    lastPlan: context.lastPlan?.activity ?? null,
    children: family.map((member) => firstName(member.name)),
    activeChild: focusNames[0] ?? '',
    focus: focusNames.join(' and '),
    profiles: family.map((member) => ({ name: firstName(member.name), age: member.age, gender: member.gender })),
    memories: savedFacts,
    tracked: Object.fromEntries(family.map((member) => [firstName(member.name), tracked.get(member.id) ?? []])),
    language: input.language,
  };
}

/** Records what the screener noticed, through the same write path the coach's tools use. Returns the chips to show. */
async function applyScreen(
  deps: TurnDeps, writes: WriteDeps,
  args: { screen: MessageScreen; family: Family; childId: string; focusChild: Family[number] | undefined; lastPlan: { id?: string; rated: boolean } | null | undefined; language: Language; childDeleted: boolean },
): Promise<ChatAttachment[]> {
  const { screen, family, childId, focusChild, language } = args;
  const chips: ChatAttachment[] = [];
  const fallbackChild = focusChild ?? family.find((member) => member.id === childId);

  // A memory belongs to the child the parent named, otherwise the child the conversation is about.
  const memoryChild = screen.memory?.child ? findChildByName(family, screen.memory.child) : fallbackChild;
  // A concern that is easing or over lives in the tracked concerns, never as a lasting fact too.
  const easing = screen.behaviors.some((item) => item.status === 'resolved' || item.status === 'improving');
  if (screen.memory && memoryChild && !easing) {
    const saved = await saveMemory(writes, { childId: memoryChild.id, category: screen.memory.category, note: screen.memory.note });
    if (saved.status === 'saved') chips.push({ type: 'saved', kind: 'memory', text: memoryChild.id === childId ? screen.memory.note : `${firstName(memoryChild.name)}: ${screen.memory.note}` });
  }
  // Behaviour patterns are tracked over time (emerging, ongoing, improving, resolved) for the child named.
  for (const update of screen.behaviors) {
    const target = update.child ? findChildByName(family, update.child) : fallbackChild;
    if (!target) continue;
    const recorded = await recordBehavior(deps.d1, writes.userId, target.id, update);
    if (recorded) chips.push({ type: 'saved', kind: 'behavior', text: `${firstName(target.name)}: ${recorded.label}, ${statusText(language, recorded.status)}` });
  }
  // Edits the parent stated to any child's profile, matched by first name so no switching is needed.
  for (const update of screen.profile) {
    const target = findChildByName(family, update.child);
    if (!target) continue;
    const applied = await editChildProfile(writes, target, update, language);
    if (!applied) continue;
    const movedText = applied.stage ? (language === 'sw' ? `, sasa hatua ya ${applied.stage.toLowerCase()}` : `, now ${applied.stage.toLowerCase()} stage`) : '';
    chips.push({ type: 'saved', kind: 'profile', text: `${firstName(target.name)} ${applied.text}${movedText}` });
  }
  // Only record an outcome when there is a recent plan to attach it to.
  if (screen.feedback && args.lastPlan && !args.lastPlan.rated && !args.childDeleted) {
    const done = await recordOutcome(writes, { childId, outcome: screen.feedback.status, note: screen.feedback.note ?? undefined, planId: args.lastPlan.id ?? null, source: 'screen' });
    if (done.status === 'saved') chips.push({ type: 'saved', kind: 'feedback', text: statusText(language, screen.feedback.status) });
  }
  return chips;
}

/** The latest messages of the conversation, oldest first, with the child each one was about. */
async function recentTurns(db: DatabaseClient, conversationId: string, before?: Date): Promise<RecentTurn[]> {
  const rows = await db.conversationMessage.findMany({
    where: { conversationId, archivedAt: null, ...(before ? { createdAt: { lt: before } } : {}) },
    orderBy: { createdAt: 'desc' }, take: 12, select: { role: true, content: true, childId: true, createdAt: true },
  });
  return rows.reverse().map((row) => ({ role: row.role === 'parent' ? 'parent' as const : 'coach' as const, content: row.content, childId: row.childId, at: row.createdAt }));
}

/** Works out who a message is about: names and the only child in code, the thread if it is fresh, the model for pronouns, otherwise ask. */
export async function resolveSubject(deps: TurnDeps, input: Pick<TurnInput, 'userId' | 'message' | 'sentAt' | 'conversation'> & { late?: boolean }) {
  const { db, router } = deps;
  const family = await db.child.findMany({ where: { userId: input.userId }, orderBy: { createdAt: 'asc' }, select: { id: true, name: true, age: true, gender: true } });
  const turns = await recentTurns(db, input.conversation.id, input.late ? input.sentAt : undefined);
  const now = input.late ? input.sentAt : new Date();
  const guess = router.configured && needsGuess(input.message, family, turns, now)
    ? await guessSubject(router.for('screener')!, { message: input.message, family, turns })
    : null;
  return { subject: decideSubject({ message: input.message, family, turns, now, guess }), family, turns };
}

/**
 * The reply when it is not clear who the parent means: the coach acknowledges what they said, then asks which child, with no
 * advice. The model words it, but only inside a toolless call whose result is checked; otherwise a plain question from code is used.
 */
async function clarify(provider: ReturnType<AiRouter['for']>, message: string, context: CoachingContext, subject: Subject, roster: Member[], language: Language): Promise<CoachReply> {
  const asking = { source: 'Asking which child you mean', why: 'I did not want to guess which of your children this is about.' };
  const reply = await coachResponder.reply(message, { ...context, history: context.history }, provider).catch(() => null);
  if (reply && !reply.unavailable && acceptableClarification(reply.content, subject, roster)) return { ...reply, ...asking, attachments: [] };
  return { content: clarifyingQuestion(subject, roster, language), ...asking };
}

export async function runTurn(deps: TurnDeps, input: TurnInput): Promise<TurnResult> {
  const { db, d1, router } = deps;
  const { userId, message, language, conversation } = input;
  const writes: WriteDeps = { db, d1, userId };

  // Keyword safety runs first and never waits for a model.
  if (isUrgentSafetyConcern(message)) {
    const reply = createSafetyEscalationReply(language, { sentToModel: false });
    return { kind: 'answered', reply: { ...reply, attachments: [] }, flagged: true, notes: 'on', childDeleted: false, subjectChildId: null };
  }

  const { subject, family: roster, turns } = await resolveSubject(deps, input);
  const bundle = await buildCoachContext(d1, db, userId, subject, { language, query: message, conversation, before: input.late ? input.sentAt : undefined });
  if (!bundle) return { kind: 'unavailable' };
  const { family } = bundle;
  const waiting = await openAction(writes);
  const subjectNames = subject.children.map((member) => firstName(member.name));
  const context = {
    ...bundle.context,
    focusNames: canSave(subject) ? subjectNames : [],
    subjectGuidance: subjectGuidance(subject, roster),
    ...(waiting ? { pendingAction: { id: waiting.id, summary: waiting.summary } } : {}),
    ...(input.late ? { lateness: { minutes: Math.max(1, (Date.now() - input.sentAt.getTime()) / 60_000) } } : {}),
  };
  // Only a child that is clearly the subject is written to. A guess or a question never saves anything.
  const subjectChild = canSave(subject) && subject.children.length === 1 ? family.find((member) => member.id === subject.children[0]!.id) : undefined;
  const subjectChildId = subjectChild?.id ?? null;

  const provider = router.for('coach');
  const toolbox = buildToolbox({
    deps: writes, currentChildId: subjectChildId, family, context, language, channel: input.channel ?? 'app', turnStartedAt: input.sentAt,
    progress: { async getProgress() { return (await childrenService.getProgress(db, d1, userId, subjectChildId ?? bundle.child.id))!; } },
    supportEnv: deps.supportEnv ?? {},
  });
  // A second, cheaper pass runs beside the reply. It double-checks safety, catching phrasing the keywords miss,
  // and picks out lasting facts and plan outcomes to record. It is the only part that flags urgent messages.
  const screener = router.configured ? router.for('screener') : undefined;
  if (!screener) console.warn('Fact extraction is off, so nothing will be saved from chats: it needs AI_PROVIDER=openai and an OPENAI_API_KEY secret.');
  // If the parent's last message was about a child that was not yet clear, and this one settles it, screen both together
  // so what they said earlier is not lost.
  const lastParent = [...turns].reverse().find((turn) => turn.role === 'parent');
  const earlier = canSave(subject) && lastParent && !lastParent.childId && Date.now() - lastParent.at.getTime() < 15 * 60_000 ? lastParent.content : null;
  const screenText = earlier ? `${earlier}\n${message}` : message;
  // When it is not clear who the message is about, the coach only asks. The screener still runs, so safety is never skipped.
  const clarifying = needsClarity(subject);
  const [reply, screen] = await Promise.all([
    clarifying ? clarify(provider, message, context, subject, roster, language) : coachResponder.reply(message, context, provider, toolbox),
    screener ? screenMessage(screener, screenText, screenOptions(bundle, input, subjectNames)) : Promise.resolve(null),
  ]);

  const flagged = screen?.urgent === true;
  // Nothing more is written when the coach could not answer: the screener runs again when the message is processed.
  if (reply.unavailable && !flagged) return { kind: 'unavailable' };

  const finalReply: AnsweredReply = flagged
    ? { ...createSafetyEscalationReply(language, { sentToModel: true }), attachments: [] }
    : { ...reply, attachments: [...(reply.attachments ?? [])] };

  if (!flagged && screen && canSave(subject)) {
    finalReply.attachments.push(...await applyScreen(deps, writes, { screen, family, childId: subjectChild?.id ?? bundle.child.id, focusChild: subjectChild, lastPlan: context.lastPlan, language, childDeleted: toolbox.state.currentChildDeleted }));
  }

  if (!flagged && !toolbox.state.currentChildDeleted) {
    for (const attachment of finalReply.attachments) {
      if (attachment.type !== 'plan') continue;
      const planChild = subjectChild ?? (family.length === 1 ? family[0] : undefined);
      if (!planChild) continue;
      const stored = await savePlan(db, { userId, childId: planChild.id, dateKey: dateKeyOrToday(input.date), source: 'chat', language, plan: attachment.plan });
      attachment.planId = stored.id;
    }
  }

  // on: facts were checked and saved. off: no screener is configured. failed: it ran into an error for this message.
  const notes: Notes = !screener ? 'off' : screen?.failed ? 'failed' : 'on';
  return { kind: 'answered', reply: finalReply, flagged, notes, childDeleted: toolbox.state.currentChildDeleted, subjectChildId: toolbox.state.currentChildDeleted ? null : subjectChildId };
}

export type ScreenRetryResult = { kind: 'saved' } | { kind: 'urgent'; reply: AnsweredReply } | { kind: 'failed' } | { kind: 'skipped' };

/**
 * Screens a message again after the first attempt failed: looks for danger and records facts, with no reply.
 * A danger signal found late produces a safety message for the conversation.
 */
export async function runScreenOnly(deps: TurnDeps, input: Omit<TurnInput, 'late' | 'date' | 'channel'> & { subjectChildId: string | null }): Promise<ScreenRetryResult> {
  const { db, d1, router } = deps;
  const screener = router.configured ? router.for('screener') : undefined;
  if (!screener) return { kind: 'failed' };
  const writes: WriteDeps = { db, d1, userId: input.userId };
  // The message is screened for the child it was stored against. If that was never clear, only danger is checked.
  const family = await db.child.findMany({ where: { userId: input.userId }, orderBy: { createdAt: 'asc' }, select: { id: true, name: true, age: true, gender: true } });
  const stored = family.find((member) => member.id === input.subjectChildId);
  const subject: Subject = stored ? { mode: 'named', children: [stored], candidates: [] } : { mode: 'general', children: [], candidates: [] };
  const bundle = await buildCoachContext(d1, db, input.userId, subject, { language: input.language, query: input.message, conversation: input.conversation, before: input.sentAt });
  if (!bundle) return { kind: 'skipped' };
  const names = stored ? [firstName(stored.name)] : [];
  const screen = await screenMessage(screener, input.message, screenOptions(bundle, input, names));
  if (screen.failed) return { kind: 'failed' };
  if (screen.urgent) return { kind: 'urgent', reply: { ...createSafetyEscalationReply(input.language, { sentToModel: true }), attachments: [] } };
  if (stored) await applyScreen(deps, writes, { screen, family: bundle.family, childId: stored.id, focusChild: bundle.family.find((member) => member.id === stored.id), lastPlan: bundle.context.lastPlan, language: input.language, childDeleted: false });
  return { kind: 'saved' };
}

/** Splits a reply into chat bubbles, one idea each: blank lines separate them, at most three. */
export function splitBubbles(content: string): string[] {
  const parts = content.split(/\n\s*\n/).map((part) => part.replace(/\s*\n\s*/g, ' ').trim()).filter(Boolean);
  if (parts.length <= 3) return parts.length ? parts : [content.trim()];
  return [parts[0]!, parts[1]!, parts.slice(2).join(' ')];
}

/** Stores the coach's reply as one message per idea. Cards and chips go on the last bubble. Returns the stored messages in order. */
export async function storeCoachReply(db: DatabaseClient, conversationId: string, reply: CoachReply, childId: string | null = null, split = true) {
  const bubbles = split ? splitBubbles(reply.content) : [reply.content];
  const start = Date.now();
  const stored = [];
  for (const [index, content] of bubbles.entries()) {
    const last = index === bubbles.length - 1;
    stored.push(await db.conversationMessage.create({
      data: {
        id: crypto.randomUUID(), conversationId, childId, role: 'coach', content, source: reply.source, why: reply.why,
        attachments: last && reply.attachments?.length ? JSON.stringify(reply.attachments) : null, createdAt: new Date(start + index),
      },
      select: { id: true, role: true, content: true, source: true, why: true, attachments: true, createdAt: true, pending: true, childId: true },
    }));
  }
  return stored;
}
