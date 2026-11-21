import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { z } from 'zod';
import { requireSession } from '../auth/session';
import { developmentalStage } from '../development/stage';
import { asLanguage } from '../../lib/language';
import type { DatabaseClient } from '../../lib/prisma';
import { assessMilestones, MILESTONE_SOURCE } from '../development/milestones';
import { listMilestoneRecords } from '../development/milestoneStore';
import { recordMilestone } from '../coach/writes';
import { deleteBehavior, listBehaviors, trendOf } from './service';

const childIdSchema = z.object({ id: z.string().uuid() });
const behaviorIdSchema = z.object({ id: z.string().uuid(), behaviorId: z.string().uuid() });
type BehaviorContext = { Bindings: { DB: D1Database }; Variables: { userId: string; prisma: DatabaseClient } };

export const behaviorRoutes = new Hono<BehaviorContext>();
behaviorRoutes.use('*', requireSession);

behaviorRoutes.get('/:id/development', zValidator('param', childIdSchema), async (c) => {
  const childId = c.req.valid('param').id;
  const userId = c.get('userId');
  const child = await c.get('prisma').child.findFirst({ where: { id: childId, userId }, select: { age: true } });
  if (!child) return c.json({ error: 'Child profile not found' }, 404);
  const behaviors = (await listBehaviors(c.env.DB, userId, childId)).map((behavior) => ({ ...behavior, trend: trendOf(behavior) }));
  const language = asLanguage(c.req.query('lang'));
  const { items, watch } = assessMilestones(child.age, await listMilestoneRecords(c.get('prisma'), userId, childId), language);
  return c.json({ stage: developmentalStage(child.age, language), behaviors, milestones: { items, watch, source: MILESTONE_SOURCE } });
});

const milestoneBody = z.object({ key: z.string().min(1).max(60), status: z.enum(['achieved', 'not_yet', 'lost']), note: z.string().max(300).optional() });
behaviorRoutes.put('/:id/milestones', zValidator('param', childIdSchema), zValidator('json', milestoneBody), async (c) => {
  const body = c.req.valid('json');
  const result = await recordMilestone({ db: c.get('prisma'), d1: c.env.DB, userId: c.get('userId') }, { childId: c.req.valid('param').id, key: body.key, status: body.status, note: body.note, source: 'app' });
  if (result.status === 'not_found') return c.json({ error: 'Child profile not found' }, 404);
  if (result.status === 'invalid') return c.json({ error: 'Unknown milestone' }, 400);
  return c.json({ status: 'saved' });
});

behaviorRoutes.delete('/:id/behaviors/:behaviorId', zValidator('param', behaviorIdSchema), async (c) => {
  const { id, behaviorId } = c.req.valid('param');
  const deleted = await deleteBehavior(c.env.DB, c.get('userId'), id, behaviorId);
  return deleted ? c.body(null, 204) : c.json({ error: 'Behavior not found' }, 404);
});
