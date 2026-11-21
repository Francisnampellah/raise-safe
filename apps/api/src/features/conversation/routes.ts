import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { z } from 'zod';
import { requireSession } from '../auth/session';
import type { DatabaseClient } from '../../lib/prisma';
import { summarizeConversation, type ChatModelProvider } from './responder';
import { createAiRouter, type AiEnv } from '../ai/router';
import type { SupportEnv } from '../support/service';
import { archiveActive, archiveIfIdle, messageSelect, present } from './archive';
import { handleParentMessage } from './entry';
import { processPending } from './pending';
import type { TurnDeps } from './turn';
import { limitByIp } from '../../lib/rateLimit';
import { asLanguage, detectLanguage, type Language } from '../../lib/language';

/** Runs a task after the response where the Worker allows it; outside the Worker runtime it just starts it. */
const deferrer = (c: { executionCtx: Pick<ExecutionContext, 'waitUntil'> }) => (task: Promise<unknown>) => {
  try { c.executionCtx.waitUntil(task); } catch { void task; }
};

const childIdSchema = z.object({ id: z.string().uuid() });
const messageSchema = z.object({ message: z.string().trim().min(1).max(1000), language: z.enum(['en', 'sw']).optional(), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional() });
const notesSchema = z.object({ summary: z.string().trim().max(1200) });

type ConversationContext = { Bindings: { DB: D1Database } & AiEnv & SupportEnv; Variables: { userId: string; prisma: DatabaseClient } };

const HOURLY_MESSAGE_LIMIT = 40;
export const conversationRoutes = new Hono<ConversationContext>();
conversationRoutes.use('*', requireSession);

conversationRoutes.get('/:id/conversation', zValidator('param', childIdSchema), async (c) => {
  const { id: childId } = c.req.valid('param');
  const userId = c.get('userId');
  const db = c.get('prisma');
  const child = await db.child.findFirst({ where: { id: childId, userId }, select: { id: true, name: true } });
  if (!child) return c.json({ error: 'Child profile not found' }, 404);

  const existing = await db.conversation.findUnique({ where: { userId_childId: { userId, childId } }, select: { id: true, summary: true, summarizedMessages: true } });
  if (existing) await archiveIfIdle(db, existing, child.name, createAiRouter(c.env).for('summarizer'), deferrer(c));
  const conversation = await db.conversation.findUnique({
    where: { userId_childId: { userId, childId } },
    select: {
      id: true,
      messages: { where: { archivedAt: null }, orderBy: { createdAt: 'asc' }, take: 100, select: messageSelect },
    },
  });
  // Opening the chat is a good moment to answer anything the coach could not reach earlier. The app polls to see the result.
  if (conversation?.messages.some((message) => message.pending > 0)) {
    deferrer(c)(processPending({ db, d1: c.env.DB, router: createAiRouter(c.env), defer: deferrer(c) }, { conversationId: conversation.id, limit: 3 }).catch(() => undefined));
  }
  return c.json({ conversation: conversation ? { ...conversation, messages: conversation.messages.map(present) } : { id: null, messages: [] } });
});

/** Starts a new chat. The current one is archived, not deleted, and the coach keeps a summary of it. */
conversationRoutes.post('/:id/conversation/archive', zValidator('param', childIdSchema), async (c) => {
  const { id: childId } = c.req.valid('param');
  const userId = c.get('userId');
  const db = c.get('prisma');
  const child = await db.child.findFirst({ where: { id: childId, userId }, select: { id: true, name: true } });
  if (!child) return c.json({ error: 'Child profile not found' }, 404);
  const conversation = await db.conversation.findUnique({ where: { userId_childId: { userId, childId } }, select: { id: true, summary: true, summarizedMessages: true } });
  if (conversation) await archiveActive(db, conversation, child.name, createAiRouter(c.env).for('summarizer'), deferrer(c));
  return c.json({ ok: true });
});

/** Past chats for a child, newest first. A chat's id is the time it was archived. */
conversationRoutes.get('/:id/conversation/archive', zValidator('param', childIdSchema), async (c) => {
  const { id: childId } = c.req.valid('param');
  const userId = c.get('userId');
  const rows = await c.get('prisma').conversationMessage.findMany({
    where: { archivedAt: { not: null }, conversation: { userId, childId } },
    orderBy: { createdAt: 'asc' },
    select: { role: true, content: true, createdAt: true, archivedAt: true },
  });
  const chats = new Map<string, { id: string; startedAt: Date; messages: number; preview: string }>();
  for (const row of rows) {
    const id = row.archivedAt!.toISOString();
    const chat = chats.get(id) ?? { id, startedAt: row.createdAt, messages: 0, preview: '' };
    chat.messages += 1;
    if (!chat.preview && row.role === 'parent') chat.preview = row.content.slice(0, 120);
    chats.set(id, chat);
  }
  return c.json({ chats: [...chats.values()].sort((a, b) => b.id.localeCompare(a.id)).slice(0, 30) });
});

conversationRoutes.get('/:id/conversation/archive/:archivedAt', zValidator('param', z.object({ id: z.string().uuid(), archivedAt: z.string().datetime() })), async (c) => {
  const { id: childId, archivedAt } = c.req.valid('param');
  const userId = c.get('userId');
  const messages = await c.get('prisma').conversationMessage.findMany({
    where: { archivedAt: new Date(archivedAt), conversation: { userId, childId } },
    orderBy: { createdAt: 'asc' },
    take: 200,
    select: messageSelect,
  });
  return c.json({ messages: messages.map(present) });
});

conversationRoutes.post('/:id/conversation/messages', limitByIp('chat', 150, 3_600_000, 'Too many messages from this connection. Please try again soon.'), zValidator('param', childIdSchema), zValidator('json', messageSchema), async (c) => {
  const { id: childId } = c.req.valid('param');
  const { message, language, date } = c.req.valid('json');
  const result = await handleParentMessage(
    { db: c.get('prisma'), d1: c.env.DB, router: createAiRouter(c.env), defer: deferrer(c), supportEnv: c.env },
    { userId: c.get('userId'), childId, text: message, channel: 'app', languageHint: asLanguage(language), date },
  );
  if (result.kind === 'not_found') return c.json({ error: 'Child profile not found' }, 404);
  if (result.kind === 'rate_limited') return c.json({ error: 'You’ve sent a lot of messages in the last hour. Take a breather and try again soon.' }, 429);
  return c.json({ messages: result.messages, language: result.language, notes: result.notes, pending: result.pending, resolvedPending: result.resolvedPending }, 201);
});

/** What the coach remembers from earlier chats, in its own words. The parent can read it and clear it. */
conversationRoutes.get('/:id/coach-notes', zValidator('param', childIdSchema), async (c) => {
  const { id: childId } = c.req.valid('param');
  const userId = c.get('userId');
  const db = c.get('prisma');
  if (!(await db.child.findFirst({ where: { id: childId, userId }, select: { id: true } }))) return c.json({ error: 'Child profile not found' }, 404);
  const conversation = await db.conversation.findUnique({ where: { userId_childId: { userId, childId } }, select: { summary: true } });
  return c.json({ summary: conversation?.summary ?? null });
});

/** Replaces the notes with the parent's own wording; an empty string clears them. */
conversationRoutes.put('/:id/coach-notes', zValidator('param', childIdSchema), zValidator('json', notesSchema), async (c) => {
  const { id: childId } = c.req.valid('param');
  const { summary } = c.req.valid('json');
  const userId = c.get('userId');
  const db = c.get('prisma');
  if (!(await db.child.findFirst({ where: { id: childId, userId }, select: { id: true } }))) return c.json({ error: 'Child profile not found' }, 404);
  await db.conversation.updateMany({ where: { userId, childId }, data: { summary: summary || null } });
  return c.json({ summary: summary || null });
});
