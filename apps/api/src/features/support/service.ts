import type { DatabaseClient } from '../../lib/prisma';
import { sendTransactionalEmail } from '../../services/email.service';

export type SupportEnv = { RESEND_API_KEY?: string; EMAIL_FROM?: string; SUPPORT_INBOX?: string };
export type SupportRequest = { id: string; message: string; status: 'open' | 'delivery_pending'; createdAt: string };

async function notifySupportInbox(
  request: SupportRequest,
  parentEmail: string,
  env: SupportEnv,
) {
  if (!env.SUPPORT_INBOX) return false;
  return sendTransactionalEmail(env, { to: env.SUPPORT_INBOX, replyTo: parentEmail, subject: 'New Raise Safe support request', text: `A parent requested human support. Reply directly to ${parentEmail}.\n\nRequest:\n${request.message}\n\nRequest ID: ${request.id}` });
}


/**
 * Saves a request for a person to help and tells the support inbox. If the email cannot be sent the request is
 * kept and marked delivery_pending so it is not lost. Used by the support form and by the coach.
 */
export async function createSupportRequest(db: DatabaseClient, d1: D1Database, env: SupportEnv, userId: string, message: string): Promise<{ request: SupportRequest; delivered: boolean } | null> {
  const user = await db.user.findUnique({ where: { id: userId }, select: { email: true } });
  if (!user) return null;
  const request: SupportRequest = { id: crypto.randomUUID(), message, status: 'open', createdAt: new Date().toISOString() };
  await d1.prepare('INSERT INTO support_requests (id, user_id, message, status, created_at) VALUES (?, ?, ?, ?, ?)')
    .bind(request.id, userId, request.message, request.status, request.createdAt).run();
  try {
    if (await notifySupportInbox(request, user.email, env)) return { request, delivered: true };
  } catch (error) {
    console.error('support.notify.failed', { name: error instanceof Error ? error.name : 'unknown' });
  }
  const pending = { ...request, status: 'delivery_pending' as const };
  await d1.prepare('UPDATE support_requests SET status = ? WHERE id = ?').bind(pending.status, pending.id).run();
  return { request: pending, delivered: false };
}
