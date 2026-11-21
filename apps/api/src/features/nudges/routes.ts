import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { z } from 'zod';
import { requireSession } from '../auth/session';
import type { DatabaseClient } from '../../lib/prisma';
import { limitByIp } from '../../lib/rateLimit';
import { NUDGE_RHYTHMS, setNudgeRhythm } from '../coach/writes';
import { hasActivePushToken, registerPushToken, removePushToken } from './push';

type Ctx = { Bindings: { DB: D1Database }; Variables: { userId: string; prisma: DatabaseClient } };

const tokenSchema = z.object({ token: z.string().min(10).max(300), platform: z.enum(['ios', 'android', 'other']).default('other') });
const settingsSchema = z.object({ rhythm: z.enum(NUDGE_RHYTHMS) });

/** Push registration and how often the coach may start a conversation. */
export const notificationRoutes = new Hono<Ctx>();
notificationRoutes.use('*', requireSession);

notificationRoutes.post('/push-token', limitByIp('push-token', 60, 3_600_000, 'Too many requests. Please try again later.'), zValidator('json', tokenSchema), async (c) => {
  const { token, platform } = c.req.valid('json');
  const ok = await registerPushToken(c.get('prisma'), { userId: c.get('userId'), token, platform });
  return ok ? c.json({ registered: true }, 201) : c.json({ error: 'That is not a valid push token.' }, 400);
});

notificationRoutes.delete('/push-token', zValidator('json', z.object({ token: z.string().min(10).max(300) })), async (c) => {
  await removePushToken(c.get('prisma'), c.get('userId'), c.req.valid('json').token);
  return c.json({ removed: true });
});

notificationRoutes.get('/settings', async (c) => {
  const db = c.get('prisma');
  const userId = c.get('userId');
  const user = await db.user.findUnique({ where: { id: userId }, select: { nudgeRhythm: true } });
  return c.json({ rhythm: user?.nudgeRhythm ?? 'normal', pushRegistered: await hasActivePushToken(db, userId) });
});

notificationRoutes.put('/settings', zValidator('json', settingsSchema), async (c) => {
  const db = c.get('prisma');
  const userId = c.get('userId');
  const { rhythm } = c.req.valid('json');
  await setNudgeRhythm({ db, d1: c.env.DB, userId }, rhythm);
  return c.json({ rhythm });
});
