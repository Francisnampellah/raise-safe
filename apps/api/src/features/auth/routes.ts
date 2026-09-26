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

const emailSchema = z.object({
  email: z.string().trim().email().max(254).transform((value) => value.toLowerCase()),
});

const verifyCodeSchema = emailSchema.extend({
  code: z.string().regex(/^\d{6}$/, 'Enter the six-digit code from your email.'),
});

const encoder = new TextEncoder();
const createCode = () => (crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000).toString().padStart(6, '0');
const matches = (actual: string, expected: string) => {
  const actualBytes = encoder.encode(actual);
  const expectedBytes = encoder.encode(expected);
  if (actualBytes.length !== expectedBytes.length) return false;
  let difference = 0;
  for (let index = 0; index < actualBytes.length; index += 1) difference |= actualBytes[index] ^ expectedBytes[index];
  return difference === 0;
};

async function sendCodeEmail(email: string, code: string, env: { RESEND_API_KEY?: string; EMAIL_FROM?: string }) {
  if (!env.RESEND_API_KEY || !env.EMAIL_FROM) return false;
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: env.EMAIL_FROM, to: [email], subject: 'Your Raise Safe sign-in code', text: `Your Raise Safe sign-in code is ${code}. It expires in 10 minutes. Do not share this code.` }),
  });
  return response.ok;
}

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

export const authRoutes = new Hono<{ Bindings: { DB: D1Database; RESEND_API_KEY?: string; EMAIL_FROM?: string }; Variables: { userId: string; prisma: DatabaseClient } }>();

authRoutes.post('/request-code', zValidator('json', emailSchema), async (c) => {
  const { email } = c.req.valid('json');
  if (!c.env.RESEND_API_KEY || !c.env.EMAIL_FROM) return c.json({ error: 'Email sign-in is not configured yet.' }, 503);
  const latest = await c.env.DB.prepare('SELECT created_at AS createdAt FROM email_auth_codes WHERE email = ? ORDER BY created_at DESC LIMIT 1').bind(email).first<{ createdAt: string }>();
  if (latest && Date.now() - Date.parse(latest.createdAt) < 60_000) return c.json({ error: 'Please wait one minute before requesting another code.' }, 429);

  const id = crypto.randomUUID();
  const code = createCode();
  const now = new Date();
  await c.env.DB.prepare('INSERT INTO email_auth_codes (id, email, code_hash, expires_at, attempts, created_at) VALUES (?, ?, ?, ?, 0, ?)')
    .bind(id, email, await hashToken(`${id}:${code}`), new Date(now.getTime() + 600_000).toISOString(), now.toISOString()).run();
  try {
    if (!(await sendCodeEmail(email, code, c.env))) throw new Error('Email provider rejected the request');
  } catch (error) {
    await c.env.DB.prepare('DELETE FROM email_auth_codes WHERE id = ?').bind(id).run();
    console.error('auth.request-code.failed', { name: error instanceof Error ? error.name : 'unknown' });
    return c.json({ error: 'We could not send a sign-in code. Please try again.' }, 503);
  }
  return c.json({ message: 'A sign-in code is on its way.' }, 202);
});

authRoutes.post('/verify-code', zValidator('json', verifyCodeSchema), async (c) => {
  const { email, code } = c.req.valid('json');
  const now = new Date();
  const challenge = await c.env.DB.prepare('SELECT id, code_hash AS codeHash, attempts FROM email_auth_codes WHERE email = ? AND consumed_at IS NULL AND expires_at > ? ORDER BY created_at DESC LIMIT 1')
    .bind(email, now.toISOString()).first<{ id: string; codeHash: string; attempts: number }>();
  if (!challenge || !matches(await hashToken(`${challenge.id}:${code}`), challenge.codeHash)) {
    if (challenge) {
      const attempts = challenge.attempts + 1;
      await c.env.DB.prepare('UPDATE email_auth_codes SET attempts = ?, consumed_at = ? WHERE id = ?').bind(attempts, attempts >= 5 ? now.toISOString() : null, challenge.id).run();
    }
    return c.json({ error: 'That code is invalid or has expired.' }, 401);
  }
  const consumed = await c.env.DB.prepare('UPDATE email_auth_codes SET consumed_at = ? WHERE id = ? AND consumed_at IS NULL').bind(now.toISOString(), challenge.id).run();
  if (consumed.meta.changes !== 1) return c.json({ error: 'That code has already been used.' }, 401);

  const db = c.get('prisma');
  let user = await db.user.findUnique({ where: { email } });
  if (!user) {
    try {
      user = await db.user.create({ data: { id: crypto.randomUUID(), email, passwordHash: 'passwordless:v1', createdAt: now } });
    } catch (error) {
      if (!isUniqueConstraintError(error)) return c.json({ error: 'Account setup is temporarily unavailable. Please try again.' }, 503);
      user = await db.user.findUnique({ where: { email } });
    }
  }
  if (!user) return c.json({ error: 'Account setup is temporarily unavailable. Please try again.' }, 503);
  try {
    const session = await issueSession(db, user.id);
    return c.json({ user: { id: user.id, email: user.email }, session });
  } catch (error) {
    console.error('auth.verify-code.failed', { stage: 'session-create', name: error instanceof Error ? error.name : 'unknown' });
    return c.json({ error: 'Account setup is temporarily unavailable. Please try again.' }, 503);
  }
});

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

authRoutes.delete('/account', requireSession, async (c) => {
  const deleted = await c.get('prisma').user.deleteMany({ where: { id: c.get('userId') } });
  if (deleted.count !== 1) return c.json({ error: 'Account not found' }, 404);
  return c.body(null, 204);
});
