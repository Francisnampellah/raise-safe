import { asLanguage, detectLanguage, type Language } from '../../lib/language';
import { isUrgentSafetyConcern } from '../safety/escalation';
import { archiveIfIdle, messageSelect, present } from './archive';
import { processPending } from './pending';
import { storeCoachReply, runTurn, type Notes, type TurnDeps } from './turn';

/**
 * The one way a parent's message gets into the coach, whatever the channel (the app today, others later).
 * It takes who, which child, the text and the channel name, and gives back text and optional structured items.
 * Nothing here assumes buttons or taps: confirmations are answered in words, and structured items are extras
 * a channel may show or ignore.
 */
export const HOURLY_MESSAGE_LIMIT = 40;

export type MessageInput = {
  /** The parent's account id. */
  userId: string;
  text: string;
  /** For example "app". Some tools behave differently per channel. */
  channel: string;
  languageHint?: Language;
  /** The parent's own calendar day (YYYY-MM-DD), if the channel knows it. */
  date?: string;
  now?: Date;
};

export type StoredMessage = ReturnType<typeof present>;

export type MessageOutput =
  | { kind: 'not_found' }
  | { kind: 'rate_limited' }
  | {
    kind: 'ok';
    /** The parent's message, and the coach's reply unless the coach could not be reached. */
    messages: StoredMessage[];
    /** The reply as plain text, for channels that only send text. Empty while the message is waiting. */
    text: string;
    /** Structured extras: plan cards, saved chips, a child switch. Ignorable. */
    items: unknown[];
    language: Language;
    notes: Notes;
    /** True when the coach could not be reached and the message is kept to be answered later. */
    pending: boolean;
    /** True when earlier waiting messages were answered during this call. */
    resolvedPending: boolean;
  };

export async function handleParentMessage(deps: TurnDeps, input: MessageInput): Promise<MessageOutput> {
  const { db } = deps;
  const { userId, text: message } = input;
  // Each message is answered in its own language; short ones ("ok", "asante") keep the language already in use.
  const language: Language = detectLanguage(message, asLanguage(input.languageHint));
  // One chat for the whole family. The coach works out which child each message is about.
  if ((await db.child.count({ where: { userId } })) === 0) return { kind: 'not_found' };

  const now = input.now ?? new Date();
  const recentSent = await db.conversationMessage.count({ where: { role: 'parent', createdAt: { gt: new Date(now.getTime() - 3_600_000) }, conversation: { userId } } });
  if (recentSent >= HOURLY_MESSAGE_LIMIT) return { kind: 'rate_limited' };

  const conversation = await db.conversation.upsert({
    where: { userId },
    create: { id: crypto.randomUUID(), userId, createdAt: now, updatedAt: now },
    update: { updatedAt: now },
    select: { id: true, summary: true, summarizedMessages: true },
  });
  // A chat left idle is archived first and its summary awaited, so this reply already remembers it.
  const folded: Promise<unknown>[] = [];
  await archiveIfIdle(db, conversation, deps.router.for('summarizer'), (task: Promise<unknown>) => folded.push(task));
  if (folded.length) {
    await Promise.all(folded);
    Object.assign(conversation, await db.conversation.findUniqueOrThrow({ where: { id: conversation.id }, select: { summary: true, summarizedMessages: true } }));
  }

  // Messages still waiting from an outage are answered first, so the chat reads in order. If they still cannot be
  // answered, the model is still down and this message waits behind them.
  let resolvedPending = false;
  let blocked = false;
  if (!isUrgentSafetyConcern(message)) {
    const waiting = await db.conversationMessage.count({ where: { conversationId: conversation.id, archivedAt: null, pending: { gt: 0 } } });
    if (waiting > 0) {
      const drained = await processPending(deps, { conversationId: conversation.id, limit: 3 });
      resolvedPending = drained.processed > 0;
      blocked = drained.remaining > 0;
    }
  }

  const result = blocked
    ? ({ kind: 'unavailable' } as const)
    : await runTurn(deps, { userId, message, language, channel: input.channel, date: input.date, sentAt: now, conversation });

  if (result.kind === 'unavailable') {
    // The coach could not be reached. Keep the message so it is answered when the model is back.
    const waitingMessage = await db.conversationMessage.create({
      data: { id: crypto.randomUUID(), conversationId: conversation.id, role: 'parent', content: message, pending: 1, createdAt: now },
      select: messageSelect,
    });
    return { kind: 'ok', messages: [present(waitingMessage)], text: '', items: [], language, notes: 'on', pending: true, resolvedPending };
  }

  const items = result.reply.attachments;
  const parentMessage = await db.conversationMessage.create({
    data: { id: crypto.randomUUID(), conversationId: conversation.id, childId: result.subjectChildId, role: 'parent', content: message, createdAt: now, ...(result.notes === 'failed' ? { screenPending: 1 } : {}) },
    select: messageSelect,
  });
  const coachMessages = await storeCoachReply(db, conversation.id, result.reply, result.subjectChildId, !result.flagged);
  return { kind: 'ok', messages: [present(parentMessage), ...coachMessages.map(present)], text: result.reply.content, items, language, notes: result.notes, pending: false, resolvedPending };
}
