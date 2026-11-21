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
import { coachResponder, firstName, resolveFocus, type ChatAttachment, type CoachReply } from './responder';
import { findChildByName, screenMessage, type MessageScreen } from './screen';
import { refreshSummary } from './summary';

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
  childId: string;
  childName: string;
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
  | { kind: 'answered'; reply: AnsweredReply; flagged: boolean; notes: Notes; childDeleted: boolean };

// Saved chips are shown to the parent, so statuses follow their language.
const STATUS_TEXT: Record<Language, Record<string, string>> = {
  en: { emerging: 'emerging', ongoing: 'ongoing', improving: 'improving', resolved: 'resolved', completed: 'completed', skipped: 'skipped', helpful: 'helpful', not_a_fit: 'not a fit' },
  sw: { emerging: 'imeanza', ongoing: 'inaendelea', improving: 'inaboreka', resolved: 'imekwisha', completed: 'imekamilika', skipped: 'imeachwa', helpful: 'ilisaidia', not_a_fit: 'haikufaa' },
};
const statusText = (language: Language, status: string) => STATUS_TEXT[language][status] ?? status.replaceAll('_', ' ');

type Family = CoachBundle['family'];

/** What the screener is told about the family and the conversation so far. */
function screenOptions(bundle: CoachBundle, input: Pick<TurnInput, 'childName' | 'language'>, focusNames: string[]) {
  const { family, tracked, siblingNotes, context } = bundle;
  const savedFacts: Record<string, string[]> = {};
  if (context.memories?.length) savedFacts[firstName(input.childName)] = context.memories.map((memory) => memory.note);
  for (const [id, notes] of siblingNotes) {
    const member = family.find((item) => item.id === id);
    if (member) savedFacts[firstName(member.name)] = notes;
  }
  return {
    recent: (context.history ?? []).slice(-4).map((turn) => `${turn.role === 'parent' ? 'Parent' : 'Coach'}: ${turn.content}`),
    lastPlan: context.lastPlan?.activity ?? null,
    children: family.map((member) => firstName(member.name)),
    activeChild: firstName(input.childName),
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
  if (screen.memory && memoryChild) {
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

export async function runTurn(deps: TurnDeps, input: TurnInput): Promise<TurnResult> {
  const { db, d1, router } = deps;
  const { userId, childId, message, language, conversation } = input;
  const writes: WriteDeps = { db, d1, userId };

  // Keyword safety runs first and never waits for a model.
  if (isUrgentSafetyConcern(message)) {
    const reply = createSafetyEscalationReply(language, { sentToModel: false });
    return { kind: 'answered', reply: { ...reply, attachments: [] }, flagged: true, notes: 'on', childDeleted: false };
  }

  const bundle = await buildCoachContext(d1, db, userId, childId, { language, query: message, conversation, before: input.late ? input.sentAt : undefined });
  if (!bundle) return { kind: 'unavailable' };
  const { family } = bundle;
  const waiting = await openAction(writes);
  const context = {
    ...bundle.context,
    ...(waiting ? { pendingAction: { id: waiting.id, summary: waiting.summary } } : {}),
    ...(input.late ? { lateness: { minutes: Math.max(1, (Date.now() - input.sentAt.getTime()) / 60_000) } } : {}),
  };

  // The screening pass records facts, so it must follow the child the coach is answering about, not just the chat's own child.
  const focus = resolveFocus(message, context);
  const focusChild = focus.names.length === 1 ? family.find((member) => firstName(member.name).toLowerCase() === focus.names[0]!.toLowerCase()) : undefined;

  const provider = router.for('coach');
  const toolbox = buildToolbox({
    deps: writes, currentChildId: childId, family, context, language, channel: input.channel ?? 'app', turnStartedAt: input.sentAt,
    progress: { async getProgress() { return (await childrenService.getProgress(db, d1, userId, childId))!; } },
    supportEnv: deps.supportEnv ?? {},
  });
  // A second, cheaper pass runs beside the reply. It double-checks safety, catching phrasing the keywords miss,
  // and picks out lasting facts and plan outcomes to record. It is the only part that flags urgent messages.
  const screener = router.configured ? router.for('screener') : undefined;
  if (!screener) console.warn('Fact extraction is off, so nothing will be saved from chats: it needs AI_PROVIDER=openai and an OPENAI_API_KEY secret.');
  const [reply, screen] = await Promise.all([
    coachResponder.reply(message, context, provider, toolbox),
    screener ? screenMessage(screener, message, screenOptions(bundle, input, focus.names)) : Promise.resolve(null),
  ]);

  const flagged = screen?.urgent === true;
  // Nothing more is written when the coach could not answer: the screener runs again when the message is processed.
  if (reply.unavailable && !flagged) return { kind: 'unavailable' };

  const finalReply: AnsweredReply = flagged
    ? { ...createSafetyEscalationReply(language, { sentToModel: true }), attachments: [] }
    : { ...reply, attachments: [...(reply.attachments ?? [])] };

  if (!flagged && screen) {
    finalReply.attachments.push(...await applyScreen(deps, writes, { screen, family, childId, focusChild, lastPlan: context.lastPlan, language, childDeleted: toolbox.state.currentChildDeleted }));
  }

  if (!flagged && !toolbox.state.currentChildDeleted) {
    for (const attachment of finalReply.attachments) {
      if (attachment.type !== 'plan') continue;
      const stored = await savePlan(db, { userId, childId, dateKey: dateKeyOrToday(input.date), source: 'chat', language, plan: attachment.plan });
      attachment.planId = stored.id;
    }
    deps.defer(refreshSummary(db, conversation, input.childName, router.for('summarizer'), language).catch(() => undefined));
  }

  // on: facts were checked and saved. off: no screener is configured. failed: it ran into an error for this message.
  const notes: Notes = !screener ? 'off' : screen?.failed ? 'failed' : 'on';
  return { kind: 'answered', reply: finalReply, flagged, notes, childDeleted: toolbox.state.currentChildDeleted };
}

export type ScreenRetryResult = { kind: 'saved' } | { kind: 'urgent'; reply: AnsweredReply } | { kind: 'failed' } | { kind: 'skipped' };

/**
 * Screens a message again after the first attempt failed: looks for danger and records facts, with no reply.
 * A danger signal found late produces a safety message for the conversation.
 */
export async function runScreenOnly(deps: TurnDeps, input: Omit<TurnInput, 'late' | 'date' | 'channel'>): Promise<ScreenRetryResult> {
  const { db, d1, router } = deps;
  const screener = router.configured ? router.for('screener') : undefined;
  if (!screener) return { kind: 'failed' };
  const writes: WriteDeps = { db, d1, userId: input.userId };
  const bundle = await buildCoachContext(d1, db, input.userId, input.childId, { language: input.language, query: input.message, conversation: input.conversation, before: input.sentAt });
  if (!bundle) return { kind: 'skipped' };
  const focus = resolveFocus(input.message, bundle.context);
  const focusChild = focus.names.length === 1 ? bundle.family.find((member) => firstName(member.name).toLowerCase() === focus.names[0]!.toLowerCase()) : undefined;
  const screen = await screenMessage(screener, input.message, screenOptions(bundle, input, focus.names));
  if (screen.failed) return { kind: 'failed' };
  if (screen.urgent) return { kind: 'urgent', reply: { ...createSafetyEscalationReply(input.language, { sentToModel: true }), attachments: [] } };
  await applyScreen(deps, writes, { screen, family: bundle.family, childId: input.childId, focusChild, lastPlan: bundle.context.lastPlan, language: input.language, childDeleted: false });
  return { kind: 'saved' };
}

/** Stores the coach's side of a turn. */
export async function storeCoachReply(db: DatabaseClient, conversationId: string, reply: CoachReply) {
  return db.conversationMessage.create({
    data: {
      id: crypto.randomUUID(), conversationId, role: 'coach', content: reply.content, source: reply.source, why: reply.why,
      attachments: reply.attachments?.length ? JSON.stringify(reply.attachments) : null, createdAt: new Date(),
    },
    select: { id: true, role: true, content: true, source: true, why: true, attachments: true, createdAt: true, pending: true },
  });
}
