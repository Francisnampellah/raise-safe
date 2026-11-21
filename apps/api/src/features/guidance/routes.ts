import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { z } from 'zod';
import { requireSession } from '../auth/session';
import { buildCoachContext } from '../conversation/context';
import { createAiRouter, type AiEnv } from '../ai/router';
import type { DatabaseClient } from '../../lib/prisma';
import { createDailyGuidance } from './plan';
import { planFromActivity, writePlan } from './engine';
import { candidatesFor } from './library';
import { countGeneratedSince, dateKeyOrToday, listPlans, savePlan } from './repository';

const childIdSchema = z.object({ id: z.string().uuid() });
const createSchema = z.object({ language: z.enum(['en', 'sw']).optional(), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional() });

const HOURLY_PLAN_LIMIT = 20;

type PlanContext = { Bindings: { DB: D1Database } & AiEnv; Variables: { userId: string; prisma: DatabaseClient } };

export const planRoutes = new Hono<PlanContext>();
planRoutes.use('*', requireSession);

/** Stored plans for a child, newest first. This is the plan history on every device. */
planRoutes.get('/:id/plans', zValidator('param', childIdSchema), async (c) => {
  const { id: childId } = c.req.valid('param');
  const userId = c.get('userId');
  const db = c.get('prisma');
  if (!(await db.child.findFirst({ where: { id: childId, userId }, select: { id: true } }))) return c.json({ error: 'Child profile not found' }, 404);
  return c.json({ plans: await listPlans(db, userId, childId) });
});

/**
 * Makes a new plan for today. The coach model writes it from everything saved about the child; if the model is
 * unavailable the fixed template is used and marked as such. Every plan is stored so it can be rated and remembered.
 */
planRoutes.post('/:id/plans', zValidator('param', childIdSchema), zValidator('json', createSchema), async (c) => {
  const { id: childId } = c.req.valid('param');
  const { language = 'en', date } = c.req.valid('json');
  const userId = c.get('userId');
  const db = c.get('prisma');

  if ((await countGeneratedSince(db, userId, 3_600_000)) >= HOURLY_PLAN_LIMIT) {
    return c.json({ error: 'You’ve made a lot of plans in the last hour. Take a breather and try again soon.' }, 429);
  }
  const conversation = await db.conversation.findUnique({ where: { userId_childId: { userId, childId } }, select: { id: true, summary: true } });
  const bundle = await buildCoachContext(c.env.DB, db, userId, childId, { language, conversation });
  if (!bundle) return c.json({ error: 'Child profile not found' }, 404);

  const provider = createAiRouter(c.env).for('plan');
  const earlier = (await listPlans(db, userId, childId, 4)).map((entry) => entry.plan.activity);
  const candidates = await candidatesFor(db, { userId, childId, age: bundle.child.age, goals: bundle.child.goals, challenges: bundle.child.challenges, language });
  const written = provider && candidates.length ? await writePlan(provider, bundle.context, { language, earlier, candidates }) : null;
  // Model down or no library: fall back to the top library activity as written, or the fixed template.
  const fallback = candidates[0] ? planFromActivity(candidates[0], bundle.context, language) : createDailyGuidance(bundle.context, language);
  const stored = await savePlan(db, {
    userId, childId, dateKey: dateKeyOrToday(date), language,
    source: written ? 'coach' : 'template',
    plan: written ?? fallback,
  });
  return c.json({ guidance: stored.plan, plan: { id: stored.id, dateKey: stored.dateKey, source: stored.source, createdAt: stored.createdAt } }, 201);
});
