import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { z } from 'zod';
import * as childrenService from '../children/service';
import { requireSession } from '../auth/session';
import type { DatabaseClient } from '../../lib/prisma';
import { coachResponder, createConfiguredProvider, type CoachingContext } from './responder';
import { createSafetyEscalationReply, isUrgentSafetyConcern } from '../safety/escalation';

const childIdSchema = z.object({ id: z.string().uuid() });
const messageSchema = z.object({ message: z.string().trim().min(1).max(1000) });

type ConversationContext = { Bindings: { DB: D1Database; AI: Ai; AI_PROVIDER?: string; AI_MODEL?: string; GEMINI_API_KEY?: string }; Variables: { userId: string; prisma: DatabaseClient } };

const messageSelect = { id: true, role: true, content: true, source: true, why: true, attachments: true, createdAt: true } as const;

/** Attachments are stored as JSON text; the API returns them as parsed objects. */
function present<T extends { attachments: string | null }>(message: T) {
  let attachments: unknown[] = [];
  try { attachments = message.attachments ? JSON.parse(message.attachments) : []; } catch { /* ignore unreadable attachments */ }
  return { ...message, attachments };
}

type CoachChild = { name: string; age: number | null; gender: string | null; interests: string | null; challenges: string | null; goals: string | null };

async function loadCoachingContext(d1: D1Database, db: DatabaseClient, userId: string, childId: string, conversationId: string, child: CoachChild): Promise<CoachingContext> {
  const [recent, recentFeedback, memories, latestCheckIn] = await Promise.all([
    db.conversationMessage.findMany({ where: { conversationId }, orderBy: { createdAt: 'desc' }, take: 12, select: { role: true, content: true } }),
    db.activityFeedback.findMany({ where: { userId, childId }, orderBy: { createdAt: 'desc' }, take: 3, select: { status: true, note: true } }),
    d1.prepare('SELECT category, note FROM child_memories WHERE child_id = ? AND user_id = ? ORDER BY created_at DESC LIMIT 8').bind(childId, userId).all<{ category: string; note: string }>(),
    d1.prepare('SELECT wins, challenge, next_step AS nextStep FROM weekly_check_ins WHERE child_id = ? AND user_id = ? ORDER BY created_at DESC LIMIT 1').bind(childId, userId).first<{ wins: string | null; challenge: string | null; nextStep: string | null }>(),
  ]);
  return {
    name: child.name, age: child.age, gender: child.gender, interests: child.interests, challenges: child.challenges, goals: child.goals,
    history: recent.reverse().map((turn) => ({ role: turn.role === 'parent' ? 'parent' : 'coach', content: turn.content })),
    recentFeedback,
    memories: memories.results,
    latestCheckIn,
  };
}

export const conversationRoutes = new Hono<ConversationContext>();
conversationRoutes.use('*', requireSession);

conversationRoutes.get('/:id/conversation', zValidator('param', childIdSchema), async (c) => {
  const { id: childId } = c.req.valid('param');
  const userId = c.get('userId');
  const child = await c.get('prisma').child.findFirst({ where: { id: childId, userId }, select: { id: true } });
  if (!child) return c.json({ error: 'Child profile not found' }, 404);

  const conversation = await c.get('prisma').conversation.findUnique({
    where: { userId_childId: { userId, childId } },
    select: {
      id: true,
      messages: { orderBy: { createdAt: 'asc' }, take: 100, select: messageSelect },
    },
  });
  return c.json({ conversation: conversation ? { ...conversation, messages: conversation.messages.map(present) } : { id: null, messages: [] } });
});

conversationRoutes.post('/:id/conversation/messages', zValidator('param', childIdSchema), zValidator('json', messageSchema), async (c) => {
  const { id: childId } = c.req.valid('param');
  const { message } = c.req.valid('json');
  const userId = c.get('userId');
  const child = await c.get('prisma').child.findFirst({
    where: { id: childId, userId },
    select: { id: true, name: true, age: true, gender: true, interests: true, challenges: true, goals: true },
  });
  if (!child) return c.json({ error: 'Child profile not found' }, 404);

  const db = c.get('prisma');
  const now = new Date();
  const conversation = await db.conversation.upsert({
    where: { userId_childId: { userId, childId } },
    create: { id: crypto.randomUUID(), userId, childId, createdAt: now, updatedAt: now },
    update: { updatedAt: now },
    select: { id: true },
  });
  const urgent = isUrgentSafetyConcern(message);
  // Urgent messages never reach the model, so skip gathering context for them.
  const context = urgent ? undefined : await loadCoachingContext(c.env.DB, db, userId, childId, conversation.id, child);
  const reply = urgent
    ? createSafetyEscalationReply()
    : await coachResponder.reply(
      message,
      context!,
      createConfiguredProvider({ provider: c.env.AI_PROVIDER, model: c.env.AI_MODEL, geminiApiKey: c.env.GEMINI_API_KEY }, c.env.AI),
      { async getProgress() { return (await childrenService.getProgress(db, c.env.DB, userId, childId))!; } },
    );
  const parentMessage = await db.conversationMessage.create({
    data: { id: crypto.randomUUID(), conversationId: conversation.id, role: 'parent', content: message, createdAt: now },
    select: messageSelect,
  });
  const coachMessage = await db.conversationMessage.create({
    data: { id: crypto.randomUUID(), conversationId: conversation.id, role: 'coach', content: reply.content, source: reply.source, why: reply.why, attachments: reply.attachments?.length ? JSON.stringify(reply.attachments) : null, createdAt: new Date() },
    select: messageSelect,
  });
  return c.json({ messages: [parentMessage, coachMessage].map(present) }, 201);
});
