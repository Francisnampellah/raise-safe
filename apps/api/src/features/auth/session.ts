import type { Context, Next } from 'hono';
import { hashToken } from './password';
import type { DatabaseClient } from '../../lib/prisma';

export type AuthVariables = { userId: string };

type AppContext = Context<{ Bindings: { DB: D1Database }; Variables: AuthVariables & { prisma: DatabaseClient } }>;

export async function requireSession(c: AppContext, next: Next) {
  const header = c.req.header('authorization');
  const token = header?.startsWith('Bearer ') ? header.slice(7) : undefined;
  if (!token) return c.json({ error: 'Authentication required' }, 401);

  const now = new Date();
  const tokenHash = await hashToken(token);
  const session = await c.get('prisma').session.findFirst({
    where: { tokenHash, revokedAt: null, expiresAt: { gt: now } },
    select: { userId: true },
  });

  if (!session) return c.json({ error: 'Session is invalid or expired' }, 401);
  c.set('userId', session.userId);
  return next();
}
