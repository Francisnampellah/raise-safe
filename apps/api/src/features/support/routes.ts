import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { z } from 'zod';
import { requireSession } from '../auth/session';
import type { DatabaseClient } from '../../lib/prisma';

const supportRequestSchema = z.object({
  message: z.string().trim().min(10, 'Please include a little more detail so a person can help.').max(1_000),
});

type SupportRequest = { id: string; message: string; status: 'open' | 'delivery_pending'; createdAt: string };
type SupportContext = {
  Bindings: { DB: D1Database; RESEND_API_KEY?: string; EMAIL_FROM?: string; SUPPORT_INBOX?: string };
  Variables: { userId: string; prisma: DatabaseClient };
};

async function notifySupportInbox(
  request: SupportRequest,
  parentEmail: string,
  env: SupportContext['Bindings'],
) {
  if (!env.RESEND_API_KEY || !env.EMAIL_FROM || !env.SUPPORT_INBOX) return false;
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: env.EMAIL_FROM,
      to: [env.SUPPORT_INBOX],
      reply_to: parentEmail,
      subject: 'New Raise Safe support request',
      text: `A parent requested human support. Reply directly to ${parentEmail}.\n\nRequest:\n${request.message}\n\nRequest ID: ${request.id}`,
    }),
  });
  return response.ok;
}

export const supportRoutes = new Hono<SupportContext>();
supportRoutes.use('*', requireSession);

supportRoutes.get('/', async (c) => {
  const { results } = await c.env.DB.prepare(
    'SELECT id, message, status, created_at AS createdAt FROM support_requests WHERE user_id = ? ORDER BY created_at DESC LIMIT 10',
  ).bind(c.get('userId')).all<SupportRequest>();
  return c.json({ requests: results });
});

supportRoutes.post('/', zValidator('json', supportRequestSchema), async (c) => {
  const userId = c.get('userId');
  const user = await c.get('prisma').user.findUnique({ where: { id: userId }, select: { email: true } });
  if (!user) return c.json({ error: 'Account not found' }, 404);

  const request: SupportRequest = {
    id: crypto.randomUUID(),
    message: c.req.valid('json').message,
    status: 'open',
    createdAt: new Date().toISOString(),
  };
  await c.env.DB.prepare('INSERT INTO support_requests (id, user_id, message, status, created_at) VALUES (?, ?, ?, ?, ?)')
    .bind(request.id, userId, request.message, request.status, request.createdAt).run();

  try {
    if (await notifySupportInbox(request, user.email, c.env)) return c.json({ request }, 201);
  } catch (error) {
    console.error('support.notify.failed', { name: error instanceof Error ? error.name : 'unknown' });
  }

  const pending = { ...request, status: 'delivery_pending' as const };
  await c.env.DB.prepare('UPDATE support_requests SET status = ? WHERE id = ?').bind(pending.status, pending.id).run();
  return c.json({ request: pending }, 202);
});
