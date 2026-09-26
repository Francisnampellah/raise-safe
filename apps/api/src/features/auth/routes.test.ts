import { Hono } from 'hono';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { authRoutes } from './routes';
import type { DatabaseClient } from '../../lib/prisma';

const mocks = vi.hoisted(() => ({
  hashPassword: vi.fn(),
  hashToken: vi.fn(),
}));

vi.mock('./password', () => ({
  hashPassword: mocks.hashPassword,
  hashToken: mocks.hashToken,
  verifyPassword: vi.fn(),
}));

type AuthEnvironment = {
  Bindings: { DB: D1Database };
  Variables: { userId: string; prisma: DatabaseClient };
};

const userCreate = vi.fn();
const sessionCreate = vi.fn();

const app = new Hono<AuthEnvironment>();
app.use('*', async (c, next) => {
  c.set('prisma', { user: { create: userCreate }, session: { create: sessionCreate } } as never);
  await next();
});
app.route('/v1/auth', authRoutes);

const signup = () =>
  app.request('/v1/auth/signup', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: 'parent@example.com', password: 'SafePassword123!' }),
  });

describe('signup', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.hashPassword.mockResolvedValue('password-hash');
    mocks.hashToken.mockResolvedValue('token-hash');
    userCreate.mockResolvedValue({});
    sessionCreate.mockResolvedValue({});
  });

  it('creates a user and session', async () => {
    const response = await signup();

    expect(response.status).toBe(201);
    expect(userCreate).toHaveBeenCalledOnce();
    expect(sessionCreate).toHaveBeenCalledOnce();
  });

  it('returns conflict only for a genuine unique-constraint failure', async () => {
    userCreate.mockRejectedValue({ code: 'P2002' });

    const response = await signup();

    expect(response.status).toBe(409);
    await expect(response.json()).resolves.toEqual({ error: 'An account with that email already exists' });
    expect(sessionCreate).not.toHaveBeenCalled();
  });

  it('returns a retryable error when account creation fails for another reason', async () => {
    userCreate.mockRejectedValue(new Error('D1 unavailable'));

    const response = await signup();

    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toEqual({ error: 'Account setup is temporarily unavailable. Please try again.' });
    expect(sessionCreate).not.toHaveBeenCalled();
  });

  it('does not label a password-hashing failure as a duplicate account', async () => {
    mocks.hashPassword.mockRejectedValue(new Error('Crypto unavailable'));

    const response = await signup();

    expect(response.status).toBe(503);
    expect(userCreate).not.toHaveBeenCalled();
  });
});
