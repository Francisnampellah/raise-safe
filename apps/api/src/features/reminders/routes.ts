import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { z } from 'zod';
import { requireSession } from '../auth/session';
import type { DatabaseClient } from '../../lib/prisma';
import { weeklyReminderController } from './reminder.controller';

const preferenceSchema = z.object({
  enabled: z.boolean(),
  weekday: z.number().int().min(0).max(6),
  hour: z.number().int().min(0).max(23),
  timezone: z.string().trim().min(1).max(64),
});

type ReminderContext = { Bindings: { DB: D1Database }; Variables: { userId: string; prisma: DatabaseClient } };

export const reminderRoutes = new Hono<ReminderContext>();
reminderRoutes.use('*', requireSession);

reminderRoutes.get('/weekly', async (c) => {
  return c.json({ preference: await weeklyReminderController.get(c.env.DB, c.get('userId')) });
});

reminderRoutes.put('/weekly', zValidator('json', preferenceSchema), async (c) => {
  return c.json({ preference: await weeklyReminderController.save(c.env.DB, c.get('userId'), c.req.valid('json')) });
});
