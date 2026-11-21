import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { z } from 'zod';
import { requireSession } from '../auth/session';
import type { DatabaseClient } from '../../lib/prisma';
import { createSupportRequest, type SupportRequest } from './service';

const supportRequestSchema = z.object({
  message: z.string().trim().min(10, 'Please include a little more detail so a person can help.').max(1_000),
});

type SupportContext = {
  Bindings: { DB: D1Database; RESEND_API_KEY?: string; EMAIL_FROM?: string; SUPPORT_INBOX?: string };
  Variables: { userId: string; prisma: DatabaseClient };
};

export const supportRoutes = new Hono<SupportContext>();
supportRoutes.use('*', requireSession);

supportRoutes.get('/', async (c) => {
  const { results } = await c.env.DB.prepare(
    'SELECT id, message, status, created_at AS createdAt FROM support_requests WHERE user_id = ? ORDER BY created_at DESC LIMIT 10',
  ).bind(c.get('userId')).all<SupportRequest>();
  return c.json({ requests: results });
});

supportRoutes.post('/', zValidator('json', supportRequestSchema), async (c) => {
  const result = await createSupportRequest(c.get('prisma'), c.env.DB, c.env, c.get('userId'), c.req.valid('json').message);
  if (!result) return c.json({ error: 'Account not found' }, 404);
  return c.json({ request: result.request }, result.delivered ? 201 : 202);
});
