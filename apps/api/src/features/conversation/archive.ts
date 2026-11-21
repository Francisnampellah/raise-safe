import type { DatabaseClient } from '../../lib/prisma';

/** Message fields the app and other channels receive. */
export const messageSelect = { id: true, role: true, content: true, source: true, why: true, attachments: true, pending: true, childId: true, createdAt: true } as const;

/** Attachments are stored as JSON text; the API returns them as parsed objects. */
export function present<T extends { attachments: string | null; pending: number }>(message: T) {
  let attachments: unknown[] = [];
  try { attachments = message.attachments ? JSON.parse(message.attachments) : []; } catch { /* ignore unreadable attachments */ }
  // The app only needs to know whether the coach still owes this message an answer.
  return { ...message, pending: message.pending > 0, attachments };
}

/** A chat that has been quiet this long is treated as finished and archived the next time it is opened or used. */
export const IDLE_MS = 6 * 3_600_000;

export type ConversationRow = { id: string; summary: string | null; summarizedMessages: number };
type Defer = (task: Promise<unknown>) => void;

/**
 * Moves the current chat into the archive and leaves an empty one. Messages are kept, tagged with a shared archive time.
 * What the coach remembers lives in each child's own notes (concerns and saved facts), not in a chat summary.
 */
export async function archiveActive(db: DatabaseClient, conversation: ConversationRow, _defer?: Defer) {
  const active = await db.conversationMessage.findMany({ where: { conversationId: conversation.id, archivedAt: null }, orderBy: { createdAt: 'asc' }, select: { role: true, content: true } });
  if (!active.length) return false;
  await db.conversationMessage.updateMany({ where: { conversationId: conversation.id, archivedAt: null }, data: { archivedAt: new Date() } });
  await db.conversation.update({ where: { id: conversation.id }, data: { summarizedMessages: 0, updatedAt: new Date() } });
  return true;
}

/** Archives the chat when its last message is older than the idle window. */
export async function archiveIfIdle(db: DatabaseClient, conversation: ConversationRow, defer?: Defer) {
  const last = await db.conversationMessage.findFirst({ where: { conversationId: conversation.id, archivedAt: null }, orderBy: { createdAt: 'desc' }, select: { createdAt: true, source: true } });
  // A message the coach started is waiting for the parent's reply; the chat is not idle until they have answered it.
  if (last?.source?.startsWith('nudge:')) return;
  if (last && Date.now() - last.createdAt.getTime() > IDLE_MS) await archiveActive(db, conversation, defer);
}
