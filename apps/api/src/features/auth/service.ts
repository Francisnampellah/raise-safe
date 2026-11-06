import { sendTransactionalEmail } from '../../services/email.service';
import type { DatabaseClient } from '../../lib/prisma';
import { asLanguage, type Language } from '../../lib/language';
import { hashPassword, hashToken, verifyPassword } from './password';

export type AuthEnvironment = { DB: D1Database; RESEND_API_KEY?: string; EMAIL_FROM?: string };
export type Credentials = { email: string; password: string };

export class AuthServiceError extends Error {
  constructor(public readonly status: 401 | 404 | 409 | 429 | 503, message: string) {
    super(message);
  }
}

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
const isUniqueConstraintError = (error: unknown) => {
  if (!error || typeof error !== 'object') return false;
  const record = error as { code?: unknown; message?: unknown };
  return record.code === 'P2002' || (typeof record.message === 'string' && /unique constraint failed/i.test(record.message));
};

async function issueSession(db: DatabaseClient, userId: string) {
  const token = crypto.randomUUID().replaceAll('-', '') + crypto.randomUUID().replaceAll('-', '');
  const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
  await db.session.create({ data: { id: crypto.randomUUID(), userId, tokenHash: await hashToken(token), expiresAt: new Date(expiresAt), createdAt: new Date() } });
  return { token, expiresAt };
}

export async function requestCode(env: AuthEnvironment, email: string, language: Language = 'en') {
  if (!env.RESEND_API_KEY || !env.EMAIL_FROM) throw new AuthServiceError(503, 'Email sign-in is not configured yet.');
  const latest = await env.DB.prepare('SELECT created_at AS createdAt FROM email_auth_codes WHERE email = ? ORDER BY created_at DESC LIMIT 1').bind(email).first<{ createdAt: string }>();
  if (latest && Date.now() - Date.parse(latest.createdAt) < 60_000) throw new AuthServiceError(429, 'Please wait one minute before requesting another code.');
  const id = crypto.randomUUID();
  const code = createCode();
  const now = new Date();
  await env.DB.prepare('INSERT INTO email_auth_codes (id, email, code_hash, expires_at, attempts, created_at) VALUES (?, ?, ?, ?, 0, ?)').bind(id, email, await hashToken(`${id}:${code}`), new Date(now.getTime() + 600_000).toISOString(), now.toISOString()).run();
  try {
    const sent = await sendTransactionalEmail(env, language === 'sw'
      ? { to: email, subject: 'Nambari yako ya kuingia Raise Safe', text: `Nambari yako ya kuingia Raise Safe ni ${code}. Inaisha baada ya dakika 10. Usishirikishe nambari hii.` }
      : { to: email, subject: 'Your Raise Safe sign-in code', text: `Your Raise Safe sign-in code is ${code}. It expires in 10 minutes. Do not share this code.` });
    if (!sent) throw new Error('Email provider rejected the request');
  } catch (error) {
    await env.DB.prepare('DELETE FROM email_auth_codes WHERE id = ?').bind(id).run();
    console.error('auth.request-code.failed', { name: error instanceof Error ? error.name : 'unknown' });
    throw new AuthServiceError(503, 'We could not send a sign-in code. Please try again.');
  }
}

export async function verifyCode(db: DatabaseClient, env: AuthEnvironment, email: string, code: string, language: Language = 'en') {
  const now = new Date();
  const challenge = await env.DB.prepare('SELECT id, code_hash AS codeHash, attempts FROM email_auth_codes WHERE email = ? AND consumed_at IS NULL AND expires_at > ? ORDER BY created_at DESC LIMIT 1').bind(email, now.toISOString()).first<{ id: string; codeHash: string; attempts: number }>();
  if (!challenge || !matches(await hashToken(`${challenge.id}:${code}`), challenge.codeHash)) {
    if (challenge) {
      const attempts = challenge.attempts + 1;
      await env.DB.prepare('UPDATE email_auth_codes SET attempts = ?, consumed_at = ? WHERE id = ?').bind(attempts, attempts >= 5 ? now.toISOString() : null, challenge.id).run();
    }
    throw new AuthServiceError(401, 'That code is invalid or has expired.');
  }
  const consumed = await env.DB.prepare('UPDATE email_auth_codes SET consumed_at = ? WHERE id = ? AND consumed_at IS NULL').bind(now.toISOString(), challenge.id).run();
  if (consumed.meta.changes !== 1) throw new AuthServiceError(401, 'That code has already been used.');
  let user = await db.user.findUnique({ where: { email } });
  if (!user) {
    try { user = await db.user.create({ data: { id: crypto.randomUUID(), email, passwordHash: 'passwordless:v1', language, createdAt: now } }); }
    catch (error) {
      if (!isUniqueConstraintError(error)) throw new AuthServiceError(503, 'Account setup is temporarily unavailable. Please try again.');
      user = await db.user.findUnique({ where: { email } });
    }
  }
  if (!user) throw new AuthServiceError(503, 'Account setup is temporarily unavailable. Please try again.');
  try { return { user: { id: user.id, email: user.email }, session: await issueSession(db, user.id) }; }
  catch (error) { console.error('auth.verify-code.failed', { stage: 'session-create', name: error instanceof Error ? error.name : 'unknown' }); throw new AuthServiceError(503, 'Account setup is temporarily unavailable. Please try again.'); }
}

export async function signUp(db: DatabaseClient, { email, password }: Credentials) {
  let passwordHash: string;
  try { passwordHash = await hashPassword(password); }
  catch (error) { console.error('auth.signup.failed', { stage: 'password-hash', name: error instanceof Error ? error.name : 'unknown' }); throw new AuthServiceError(503, 'Account setup is temporarily unavailable. Please try again.'); }
  const userId = crypto.randomUUID();
  try { await db.user.create({ data: { id: userId, email, passwordHash, createdAt: new Date() } }); }
  catch (error) {
    if (isUniqueConstraintError(error)) throw new AuthServiceError(409, 'An account with that email already exists');
    console.error('auth.signup.failed', { stage: 'user-create', name: error instanceof Error ? error.name : 'unknown' });
    throw new AuthServiceError(503, 'Account setup is temporarily unavailable. Please try again.');
  }
  try { return { user: { id: userId, email }, session: await issueSession(db, userId) }; }
  catch (error) { console.error('auth.signup.failed', { stage: 'session-create', name: error instanceof Error ? error.name : 'unknown' }); throw new AuthServiceError(503, 'Account setup is temporarily unavailable. Please try again.'); }
}

export async function logIn(db: DatabaseClient, { email, password }: Credentials) {
  const user = await db.user.findUnique({ where: { email } });
  if (!user || !(await verifyPassword(password, user.passwordHash))) throw new AuthServiceError(401, 'Email or password is incorrect');
  return { user: { id: user.id, email: user.email }, session: await issueSession(db, user.id) };
}

export async function logOut(db: DatabaseClient, token: string) {
  await db.session.updateMany({ where: { tokenHash: await hashToken(token) }, data: { revokedAt: new Date() } });
}

export async function deleteAccount(db: DatabaseClient, userId: string) {
  const deleted = await db.user.deleteMany({ where: { id: userId } });
  if (deleted.count !== 1) throw new AuthServiceError(404, 'Account not found');
}

/** Remembers the language the parent is using, so reminder emails match it. */
export async function setLanguage(env: AuthEnvironment, userId: string, language: Language) {
  const updated = await env.DB.prepare('UPDATE users SET language = ? WHERE id = ?').bind(asLanguage(language), userId).run();
  if (updated.meta.changes !== 1) throw new AuthServiceError(404, 'Account not found');
  return asLanguage(language);
}