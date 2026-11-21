import type { DatabaseClient } from '../../lib/prisma';
import type { Language } from '../../lib/language';
import { RECENT_MESSAGES } from './context';
import { summarizeConversation, type ChatModelProvider } from './responder';

const SUMMARY_BATCH = 6;

/** First names of all the parent's children, so summaries can say which child each fact is about. */
export async function familyNames(db: DatabaseClient, conversationId: string): Promise<string[]> {
  const owner = await db.conversation.findUnique({ where: { id: conversationId }, select: { userId: true } });
  if (!owner) return [];
  const children = await db.child.findMany({ where: { userId: owner.userId }, orderBy: { createdAt: 'asc' }, select: { name: true } });
  return children.map((member) => member.name);
}

/** Folds messages older than the recent window into the conversation summary, off the request path. */
export async function refreshSummary(db: DatabaseClient, conversation: { id: string; summary: string | null; summarizedMessages: number }, familyFirstNames: string[], provider: ChatModelProvider | undefined, language: Language = 'en') {
  if (!provider) return;
  const total = await db.conversationMessage.count({ where: { conversationId: conversation.id, archivedAt: null } });
  const foldUpTo = total - RECENT_MESSAGES;
  if (foldUpTo - conversation.summarizedMessages < SUMMARY_BATCH) return;
  const older = await db.conversationMessage.findMany({ where: { conversationId: conversation.id, archivedAt: null }, orderBy: { createdAt: 'asc' }, skip: conversation.summarizedMessages, take: foldUpTo - conversation.summarizedMessages, select: { role: true, content: true } });
  const summary = await summarizeConversation(provider, conversation.summary, older.map((turn) => ({ role: turn.role === 'parent' ? 'parent' : 'coach', content: turn.content })), familyFirstNames.length === 1 ? familyFirstNames[0]! : '', familyFirstNames, language);
  if (summary) await db.conversation.update({ where: { id: conversation.id }, data: { summary, summarizedMessages: foldUpTo } });
}
