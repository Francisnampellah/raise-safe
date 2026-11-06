import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { z } from 'zod';
import { requireSession } from '../auth/session';
import { developmentalStage } from '../development/stage';
import { asLanguage } from '../../lib/language';
import type { DatabaseClient } from '../../lib/prisma';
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
  return c.json({ stage: developmentalStage(child.age, asLanguage(c.req.query('lang'))), behaviors });
});

behaviorRoutes.delete('/:id/behaviors/:behaviorId', zValidator('param', behaviorIdSchema), async (c) => {
  const { id, behaviorId } = c.req.valid('param');
  const deleted = await deleteBehavior(c.env.DB, c.get('userId'), id, behaviorId);
  return deleted ? c.body(null, 204) : c.json({ error: 'Behavior not found' }, 404);
});
