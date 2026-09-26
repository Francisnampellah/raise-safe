import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { z } from 'zod';
import { hashPassword, hashToken, verifyPassword } from './password';
import { requireSession } from './session';
import type { DatabaseClient } from '../../lib/prisma';

const credentialsSchema = z.object({
  email: z.string().trim().email().max(254).transform((value) => value.toLowerCase()),
  password: z.string().min(10).max(128),
});

const issueSession = async (db: DatabaseClient, userId: string) => {
  const token = crypto.randomUUID().replaceAll('-', '') + crypto.randomUUID().replaceAll('-', '');
  const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
  await db.session.create({
    data: {
      id: crypto.randomUUID(),
      userId,
      tokenHash: await hashToken(token),
      expiresAt: new Date(expiresAt),
      createdAt: new Date(),
    },
  });
  return { token, expiresAt };
};

const isUniqueConstraintError = (error: unknown) => {
  if (!error || typeof error !== 'object') return false;

  const record = error as { code?: unknown; message?: unknown };
  return (
    record.code === 'P2002' ||
    (typeof record.message === 'string' && /unique constraint failed/i.test(record.message))
  );
};

const unavailable = (c: { json: (body: { error: string }, status: 503) => Response }) =>
  c.json({ error: 'Account setup is temporarily unavailable. Please try again.' }, 503);

export const authRoutes = new Hono<{ Bindings: { DB: D1Database }; Variables: { userId: string; prisma: DatabaseClient } }>();

authRoutes.post('/signup', zValidator('json', credentialsSchema), async (c) => {
  const { email, password } = c.req.valid('json');
  const userId = crypto.randomUUID();

  let passwordHash: string;
  try {
    passwordHash = await hashPassword(password);
  } catch (error) {
    console.error('auth.signup.failed', { stage: 'password-hash', name: error instanceof Error ? error.name : 'unknown' });
    return unavailable(c);
  }

  try {
    await c.get('prisma').user.create({
      data: { id: userId, email, passwordHash, createdAt: new Date() },
    });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      return c.json({ error: 'An account with that email already exists' }, 409);
    }

    console.error('auth.signup.failed', { stage: 'user-create', name: error instanceof Error ? error.name : 'unknown' });
    return unavailable(c);
  }

  let session: Awaited<ReturnType<typeof issueSession>>;
  try {
    session = await issueSession(c.get('prisma'), userId);
  } catch (error) {
    console.error('auth.signup.failed', { stage: 'session-create', name: error instanceof Error ? error.name : 'unknown' });
    return unavailable(c);
  }

  return c.json({ user: { id: userId, email }, session }, 201);
});

authRoutes.post('/login', zValidator('json', credentialsSchema), async (c) => {
  const { email, password } = c.req.valid('json');
  const user = await c.get('prisma').user.findUnique({ where: { email } });
  if (!user || !(await verifyPassword(password, user.passwordHash))) {
    return c.json({ error: 'Email or password is incorrect' }, 401);
  }
  const session = await issueSession(c.get('prisma'), user.id);
  return c.json({ user: { id: user.id, email: user.email }, session });
});

authRoutes.post('/logout', requireSession, async (c) => {
  const token = c.req.header('authorization')!.slice(7);
  await c.get('prisma').session.updateMany({
    where: { tokenHash: await hashToken(token) },
    data: { revokedAt: new Date() },
  });
  return c.body(null, 204);
});
