import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { z } from 'zod';
import { requireSession } from '../auth/session';
import type { DatabaseClient } from '../../lib/prisma';
import { coachResponder, createConfiguredProvider } from './responder';
import { createSafetyEscalationReply, isUrgentSafetyConcern } from '../safety/escalation';

const childIdSchema = z.object({ id: z.string().uuid() });
const messageSchema = z.object({ message: z.string().trim().min(1).max(1000) });

type ConversationContext = { Bindings: { DB: D1Database; AI: Ai; AI_PROVIDER?: string; AI_MODEL?: string; GEMINI_API_KEY?: string }; Variables: { userId: string; prisma: DatabaseClient } };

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
      messages: { orderBy: { createdAt: 'asc' }, take: 100, select: { id: true, role: true, content: true, source: true, why: true, createdAt: true } },
    },
  });
  return c.json({ conversation: conversation ?? { id: null, messages: [] } });
});

conversationRoutes.post('/:id/conversation/messages', zValidator('param', childIdSchema), zValidator('json', messageSchema), async (c) => {
  const { id: childId } = c.req.valid('param');
  const { message } = c.req.valid('json');
  const userId = c.get('userId');
  const child = await c.get('prisma').child.findFirst({
    where: { id: childId, userId },
    select: { id: true, name: true, age: true, interests: true, challenges: true, goals: true },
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
  const latestFeedback = await db.activityFeedback.findFirst({
    where: { userId, childId }, orderBy: { createdAt: 'desc' }, select: { status: true, note: true },
  });
  const reply = isUrgentSafetyConcern(message)
    ? createSafetyEscalationReply()
    : await coachResponder.reply(
      message,
      { ...child, ...(latestFeedback ? { latestFeedback } : {}) },
      createConfiguredProvider({ provider: c.env.AI_PROVIDER, model: c.env.AI_MODEL, geminiApiKey: c.env.GEMINI_API_KEY }, c.env.AI),
    );
  const parentMessage = await db.conversationMessage.create({
    data: { id: crypto.randomUUID(), conversationId: conversation.id, role: 'parent', content: message, createdAt: now },
    select: { id: true, role: true, content: true, source: true, why: true, createdAt: true },
  });
  const coachMessage = await db.conversationMessage.create({
    data: { id: crypto.randomUUID(), conversationId: conversation.id, role: 'coach', content: reply.content, source: reply.source, why: reply.why, createdAt: new Date() },
    select: { id: true, role: true, content: true, source: true, why: true, createdAt: true },
  });
  return c.json({ messages: [parentMessage, coachMessage] }, 201);
});
