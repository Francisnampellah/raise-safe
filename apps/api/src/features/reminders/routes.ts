import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { z } from 'zod';
import { requireSession } from '../auth/session';
import type { DatabaseClient } from '../../lib/prisma';

const preferenceSchema = z.object({
  enabled: z.boolean(),
  weekday: z.number().int().min(0).max(6),
  hour: z.number().int().min(0).max(23),
  timezone: z.string().trim().min(1).max(64),
});

type ReminderContext = { Bindings: { DB: D1Database }; Variables: { userId: string; prisma: DatabaseClient } };
const defaultPreference = { enabled: false, weekday: 1, hour: 8, timezone: 'UTC', lastSentAt: null };

export const reminderRoutes = new Hono<ReminderContext>();
reminderRoutes.use('*', requireSession);

reminderRoutes.get('/weekly', async (c) => {
  const preference = await c.env.DB.prepare(
    'SELECT enabled, weekday, hour, timezone, last_sent_at AS lastSentAt FROM weekly_reminder_preferences WHERE user_id = ?',
  ).bind(c.get('userId')).first<{ enabled: number; weekday: number; hour: number; timezone: string; lastSentAt: string | null }>();
  return c.json({ preference: preference ? { ...preference, enabled: Boolean(preference.enabled) } : defaultPreference });
});

reminderRoutes.put('/weekly', zValidator('json', preferenceSchema), async (c) => {
  const preference = c.req.valid('json');
  const updatedAt = new Date().toISOString();
  await c.env.DB.prepare(`INSERT INTO weekly_reminder_preferences (user_id, enabled, weekday, hour, timezone, updated_at)
    VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(user_id) DO UPDATE SET enabled = excluded.enabled, weekday = excluded.weekday, hour = excluded.hour, timezone = excluded.timezone, updated_at = excluded.updated_at`)
    .bind(c.get('userId'), Number(preference.enabled), preference.weekday, preference.hour, preference.timezone, updatedAt).run();
  return c.json({ preference: { ...preference, lastSentAt: null } });
});
