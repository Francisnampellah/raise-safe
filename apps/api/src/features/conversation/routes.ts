import { zValidator } from '@hono/zod-validator';
import { Hono, type Context } from 'hono';
import { z } from 'zod';
import { requireSession } from '../auth/session';
import type { DatabaseClient } from '../../lib/prisma';
import { createAiRouter, type AiEnv } from '../ai/router';
import type { SupportEnv } from '../support/service';
import { archiveActive, archiveIfIdle, messageSelect, present } from './archive';
import { handleParentMessage } from './entry';
import { processPending } from './pending';
import { limitByIp } from '../../lib/rateLimit';
import { asLanguage } from '../../lib/language';

/** Runs a task after the response where the Worker allows it; outside the Worker runtime it just starts it. */
const deferrer = (c: { executionCtx: Pick<ExecutionContext, 'waitUntil'> }) => (task: Promise<unknown>) => {
  try { c.executionCtx.waitUntil(task); } catch { void task; }
};

const childIdSchema = z.object({ id: z.string().uuid() });
const messageSchema = z.object({ message: z.string().trim().min(1).max(1000), language: z.enum(['en', 'sw']).optional(), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional() });
const notesSchema = z.object({ summary: z.string().trim().max(1200) });
const archivedSchema = z.object({ archivedAt: z.string().datetime() });

type ConversationContext = { Bindings: { DB: D1Database } & AiEnv & SupportEnv; Variables: { userId: string; prisma: DatabaseClient } };
type Ctx = Context<ConversationContext>;

export const conversationRoutes = new Hono<ConversationContext>();
conversationRoutes.use('*', requireSession);

/*
 * The chat is one for the whole family. The coach works out which child each message is about, so the parent never
 * picks one. The older per-child paths still work for older app versions and mean the same chat.
 */
const ownsAnyChild = async (c: Ctx) => (await c.get('prisma').child.count({ where: { userId: c.get('userId') } })) > 0;
const ownsChild = async (c: Ctx, childId: string) => Boolean(await c.get('prisma').child.findFirst({ where: { id: childId, userId: c.get('userId') }, select: { id: true } }));
const noChild = (c: Ctx) => c.json({ error: 'Child profile not found' }, 404);

async function getConversation(c: Ctx) {
  const userId = c.get('userId');
  const db = c.get('prisma');
  if (!(await ownsAnyChild(c))) return noChild(c);
  const existing = await db.conversation.findUnique({ where: { userId }, select: { id: true, summary: true, summarizedMessages: true } });
  if (existing) await archiveIfIdle(db, existing, createAiRouter(c.env).for('summarizer'), deferrer(c));
  const conversation = await db.conversation.findUnique({
    where: { userId },
    select: { id: true, messages: { where: { archivedAt: null }, orderBy: { createdAt: 'asc' }, take: 100, select: messageSelect } },
  });
  // Opening the chat is a good moment to answer anything the coach could not reach earlier. The app polls to see the result.
  if (conversation?.messages.some((message) => message.pending > 0)) {
    deferrer(c)(processPending({ db, d1: c.env.DB, router: createAiRouter(c.env), defer: deferrer(c) }, { conversationId: conversation.id, limit: 3 }).catch(() => undefined));
  }
  return c.json({ conversation: conversation ? { ...conversation, messages: conversation.messages.map(present) } : { id: null, messages: [] } });
}

/** Starts a new chat. The current one is archived, not deleted, and the coach keeps a summary of it. */
async function startNewChat(c: Ctx) {
  const userId = c.get('userId');
  const db = c.get('prisma');
  if (!(await ownsAnyChild(c))) return noChild(c);
  const conversation = await db.conversation.findUnique({ where: { userId }, select: { id: true, summary: true, summarizedMessages: true } });
  if (conversation) await archiveActive(db, conversation, createAiRouter(c.env).for('summarizer'), deferrer(c));
  return c.json({ ok: true });
}

/** Past chats, newest first. A chat's id is the time it was archived. */
async function listPastChats(c: Ctx) {
  const rows = await c.get('prisma').conversationMessage.findMany({
    where: { archivedAt: { not: null }, conversation: { userId: c.get('userId') } },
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
}

async function readPastChat(c: Ctx, archivedAt: string) {
  const messages = await c.get('prisma').conversationMessage.findMany({
    where: { archivedAt: new Date(archivedAt), conversation: { userId: c.get('userId') } },
    orderBy: { createdAt: 'asc' },
    take: 200,
    select: messageSelect,
  });
  return c.json({ messages: messages.map(present) });
}

async function sendMessage(c: Ctx, body: z.infer<typeof messageSchema>) {
  const result = await handleParentMessage(
    { db: c.get('prisma'), d1: c.env.DB, router: createAiRouter(c.env), defer: deferrer(c), supportEnv: c.env },
    { userId: c.get('userId'), text: body.message, channel: 'app', languageHint: asLanguage(body.language), date: body.date },
  );
  if (result.kind === 'not_found') return noChild(c);
  if (result.kind === 'rate_limited') return c.json({ error: 'You’ve sent a lot of messages in the last hour. Take a breather and try again soon.' }, 429);
  return c.json({ messages: result.messages, language: result.language, notes: result.notes, pending: result.pending, resolvedPending: result.resolvedPending }, 201);
}

/** What the coach remembers from earlier chats, in its own words. The parent can read it and clear it. */
async function readNotes(c: Ctx) {
  if (!(await ownsAnyChild(c))) return noChild(c);
  const conversation = await c.get('prisma').conversation.findUnique({ where: { userId: c.get('userId') }, select: { summary: true } });
  return c.json({ summary: conversation?.summary ?? null });
}

/** Replaces the notes with the parent's own wording; an empty string clears them. */
async function writeNotes(c: Ctx, summary: string) {
  if (!(await ownsAnyChild(c))) return noChild(c);
  await c.get('prisma').conversation.updateMany({ where: { userId: c.get('userId') }, data: { summary: summary || null } });
  return c.json({ summary: summary || null });
}

const limited = limitByIp('chat', 150, 3_600_000, 'Too many messages from this connection. Please try again soon.');

/** The family chat: one conversation, no child to pick. */
export const familyConversationRoutes = new Hono<ConversationContext>();
familyConversationRoutes.use('*', requireSession);
familyConversationRoutes.get('/', (c) => getConversation(c));
familyConversationRoutes.post('/archive', (c) => startNewChat(c));
familyConversationRoutes.get('/archive', (c) => listPastChats(c));
familyConversationRoutes.get('/archive/:archivedAt', zValidator('param', archivedSchema), (c) => readPastChat(c, c.req.valid('param').archivedAt));
familyConversationRoutes.post('/messages', limited, zValidator('json', messageSchema), (c) => sendMessage(c, c.req.valid('json')));
familyConversationRoutes.get('/notes', (c) => readNotes(c));
familyConversationRoutes.put('/notes', zValidator('json', notesSchema), (c) => writeNotes(c, c.req.valid('json').summary));

/** Older app versions: the same chat, reached through a child's path. The child in the path decides nothing. */
const legacy = zValidator('param', childIdSchema);
conversationRoutes.get('/:id/conversation', legacy, async (c) => ((await ownsChild(c, c.req.valid('param').id)) ? getConversation(c) : noChild(c)));
conversationRoutes.post('/:id/conversation/archive', legacy, async (c) => ((await ownsChild(c, c.req.valid('param').id)) ? startNewChat(c) : noChild(c)));
conversationRoutes.get('/:id/conversation/archive', legacy, (c) => listPastChats(c));
conversationRoutes.get('/:id/conversation/archive/:archivedAt', zValidator('param', z.object({ id: z.string().uuid(), archivedAt: z.string().datetime() })), (c) => readPastChat(c, c.req.valid('param').archivedAt));
conversationRoutes.post('/:id/conversation/messages', limited, legacy, zValidator('json', messageSchema), async (c) => ((await ownsChild(c, c.req.valid('param').id)) ? sendMessage(c, c.req.valid('json')) : noChild(c)));
conversationRoutes.get('/:id/coach-notes', legacy, async (c) => ((await ownsChild(c, c.req.valid('param').id)) ? readNotes(c) : noChild(c)));
conversationRoutes.put('/:id/coach-notes', legacy, zValidator('json', notesSchema), async (c) => ((await ownsChild(c, c.req.valid('param').id)) ? writeNotes(c, c.req.valid('json').summary) : noChild(c)));
