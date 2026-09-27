import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { z } from 'zod';
import { requireSession } from '../auth/session';
import type { DatabaseClient } from '../../lib/prisma';
import { createDailyGuidance } from '../guidance/plan';
import { activityFeedbackSchema } from '../guidance/feedback';

const childSchema = z.object({
  name: z.string().trim().min(1).max(80),
  age: z.number().int().min(0).max(25).optional(),
  interests: z.string().trim().max(500).optional(),
  challenges: z.string().trim().max(500).optional(),
  goals: z.string().trim().max(500).optional(),
});
const childIdSchema = z.object({ id: z.string().uuid() });
const childUpdateSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  age: z.number().int().min(0).max(25).nullable().optional(),
  interests: z.string().trim().max(500).nullable().optional(),
  challenges: z.string().trim().max(500).nullable().optional(),
  goals: z.string().trim().max(500).nullable().optional(),
}).refine((value) => Object.keys(value).length > 0, 'Provide at least one profile field to update.');
const checkInSchema = z.object({
  wins: z.string().trim().max(500).optional(),
  challenge: z.string().trim().max(500).optional(),
  nextStep: z.string().trim().max(500).optional(),
}).refine((value) => Boolean(value.wins || value.challenge || value.nextStep), 'Add at least one reflection.');

export const childrenRoutes = new Hono<{ Bindings: { DB: D1Database }; Variables: { userId: string; prisma: DatabaseClient } }>();
childrenRoutes.use('*', requireSession);

childrenRoutes.get('/', async (c) => {
  const children = await c.get('prisma').child.findMany({
    where: { userId: c.get('userId') },
    orderBy: { createdAt: 'desc' },
    select: { id: true, name: true, age: true, interests: true, challenges: true, goals: true, createdAt: true },
  });
  return c.json({ children });
});

childrenRoutes.get('/:id/guidance', zValidator('param', childIdSchema), async (c) => {
  const { id } = c.req.valid('param');
  const child = await c.get('prisma').child.findFirst({
    where: { id, userId: c.get('userId') },
    select: { name: true, age: true, interests: true, challenges: true, goals: true },
  });
  if (!child) return c.json({ error: 'Child profile not found' }, 404);

  return c.json({ guidance: createDailyGuidance(child) });
});

childrenRoutes.get('/:id/activity-feedback', zValidator('param', childIdSchema), async (c) => {
  const { id } = c.req.valid('param');
  const userId = c.get('userId');
  const child = await c.get('prisma').child.findFirst({ where: { id, userId }, select: { id: true } });
  if (!child) return c.json({ error: 'Child profile not found' }, 404);

  const feedback = await c.get('prisma').activityFeedback.findMany({
    where: { childId: id, userId },
    orderBy: { createdAt: 'desc' },
    take: 20,
    select: { id: true, status: true, note: true, createdAt: true },
  });
  return c.json({ feedback });
});

childrenRoutes.post('/:id/activity-feedback', zValidator('param', childIdSchema), zValidator('json', activityFeedbackSchema), async (c) => {
  const { id: childId } = c.req.valid('param');
  const userId = c.get('userId');
  const child = await c.get('prisma').child.findFirst({ where: { id: childId, userId }, select: { id: true } });
  if (!child) return c.json({ error: 'Child profile not found' }, 404);

  const input = c.req.valid('json');
  const feedback = await c.get('prisma').activityFeedback.create({
    data: { id: crypto.randomUUID(), userId, childId, ...input, createdAt: new Date() },
    select: { id: true, status: true, note: true, createdAt: true },
  });
  return c.json({ feedback }, 201);
});

childrenRoutes.get('/:id/check-ins', zValidator('param', childIdSchema), async (c) => {
  const { id: childId } = c.req.valid('param');
  const userId = c.get('userId');
  const child = await c.get('prisma').child.findFirst({ where: { id: childId, userId }, select: { id: true } });
  if (!child) return c.json({ error: 'Child profile not found' }, 404);
  const { results } = await c.env.DB.prepare('SELECT id, wins, challenge, next_step AS nextStep, created_at AS createdAt FROM weekly_check_ins WHERE child_id = ? AND user_id = ? ORDER BY created_at DESC LIMIT 12').bind(childId, userId).all();
  return c.json({ checkIns: results });
});

childrenRoutes.get('/:id/progress', zValidator('param', childIdSchema), async (c) => {
  const { id: childId } = c.req.valid('param');
  const userId = c.get('userId');
  const child = await c.get('prisma').child.findFirst({ where: { id: childId, userId }, select: { id: true } });
  if (!child) return c.json({ error: 'Child profile not found' }, 404);

  const [feedback, checkIns, memories, latestCheckIn] = await Promise.all([
    c.get('prisma').activityFeedback.findMany({ where: { childId, userId }, select: { status: true } }),
    c.env.DB.prepare('SELECT COUNT(*) AS count FROM weekly_check_ins WHERE child_id = ? AND user_id = ?').bind(childId, userId).first<{ count: number }>(),
    c.env.DB.prepare('SELECT COUNT(*) AS count FROM child_memories WHERE child_id = ? AND user_id = ?').bind(childId, userId).first<{ count: number }>(),
    c.env.DB.prepare('SELECT wins, challenge, next_step AS nextStep, created_at AS createdAt FROM weekly_check_ins WHERE child_id = ? AND user_id = ? ORDER BY created_at DESC LIMIT 1').bind(childId, userId).first<{ wins: string | null; challenge: string | null; nextStep: string | null; createdAt: string }>(),
  ]);
  const statusCount = (status: string) => feedback.filter((item) => item.status === status).length;
  return c.json({ progress: {
    activityUpdates: feedback.length,
    completedActivities: statusCount('completed'),
    helpfulActivities: statusCount('helpful'),
    weeklyCheckIns: checkIns?.count ?? 0,
    savedMemories: memories?.count ?? 0,
    latestCheckIn: latestCheckIn ?? null,
  } });
});

childrenRoutes.post('/:id/check-ins', zValidator('param', childIdSchema), zValidator('json', checkInSchema), async (c) => {
  const { id: childId } = c.req.valid('param');
  const userId = c.get('userId');
  const child = await c.get('prisma').child.findFirst({ where: { id: childId, userId }, select: { id: true } });
  if (!child) return c.json({ error: 'Child profile not found' }, 404);
  const input = c.req.valid('json');
  const checkIn = { id: crypto.randomUUID(), wins: input.wins || null, challenge: input.challenge || null, nextStep: input.nextStep || null, createdAt: new Date().toISOString() };
  await c.env.DB.prepare('INSERT INTO weekly_check_ins (id, user_id, child_id, wins, challenge, next_step, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(checkIn.id, userId, childId, checkIn.wins, checkIn.challenge, checkIn.nextStep, checkIn.createdAt).run();
  return c.json({ checkIn }, 201);
});

childrenRoutes.patch('/:id', zValidator('param', childIdSchema), zValidator('json', childUpdateSchema), async (c) => {
  const { id } = c.req.valid('param');
  const updated = await c.get('prisma').child.updateMany({
    where: { id, userId: c.get('userId') },
    data: c.req.valid('json'),
  });
  if (updated.count !== 1) return c.json({ error: 'Child profile not found' }, 404);
  const child = await c.get('prisma').child.findUnique({
    where: { id }, select: { id: true, name: true, age: true, interests: true, challenges: true, goals: true, createdAt: true },
  });
  return c.json({ child });
});

childrenRoutes.delete('/:id', zValidator('param', childIdSchema), async (c) => {
  const { id } = c.req.valid('param');
  const deleted = await c.get('prisma').child.deleteMany({ where: { id, userId: c.get('userId') } });
  if (deleted.count !== 1) return c.json({ error: 'Child profile not found' }, 404);
  return c.body(null, 204);
});

childrenRoutes.post('/', zValidator('json', childSchema), async (c) => {
  const child = c.req.valid('json');
  const id = crypto.randomUUID();
  const createdAt = new Date();
  const savedChild = await c.get('prisma').child.create({
    data: { id, userId: c.get('userId'), ...child, createdAt },
    select: { id: true, name: true, age: true, interests: true, challenges: true, goals: true, createdAt: true },
  });
  return c.json({ child: savedChild }, 201);
});
