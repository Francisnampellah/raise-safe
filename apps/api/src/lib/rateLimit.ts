import type { MiddlewareHandler } from 'hono';
import type { DatabaseClient } from './prisma';

/**
 * Fixed-window rate limits kept in the database, so they behave the same on any host. Only a hash of the
 * client address is stored, never the address itself.
 */

/** The caller's address. Cloudflare sets cf-connecting-ip; other hosts and proxies set x-forwarded-for or x-real-ip. */
export function clientIp(headers: Headers): string {
  return headers.get('cf-connecting-ip')?.trim()
    || headers.get('x-forwarded-for')?.split(',')[0]?.trim()
    || headers.get('x-real-ip')?.trim()
    || 'unknown';
}

async function shortHash(value: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return [...new Uint8Array(digest).slice(0, 12)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

export type LimitResult = { allowed: boolean; count: number };

/** Counts one hit for `key` in the current window and says whether it is still within `limit`. */
export async function hitLimit(db: DatabaseClient, key: string, limit: number, windowMs: number, now: Date = new Date()): Promise<LimitResult> {
  const windowStart = new Date(Math.floor(now.getTime() / windowMs) * windowMs).toISOString();
  const row = await db.rateLimit.upsert({
    where: { key_windowStart: { key, windowStart } },
    create: { key, windowStart, count: 1 },
    update: { count: { increment: 1 } },
    select: { count: true },
  });
  return { allowed: row.count <= limit, count: row.count };
}

/** Removes counters from windows that can no longer matter. Call from a scheduled job. */
export async function purgeRateLimits(db: DatabaseClient, olderThanMs = 2 * 86_400_000, now: Date = new Date()) {
  const result = await db.rateLimit.deleteMany({ where: { windowStart: { lt: new Date(now.getTime() - olderThanMs).toISOString() } } });
  return result.count;
}

/**
 * Middleware limiting one named action per client address. A database error lets the request through:
 * a broken counter should not lock parents out.
 */
export function limitByIp<E extends { Variables: { prisma: DatabaseClient } }>(name: string, limit: number, windowMs: number, message: string): MiddlewareHandler<E> {
  return async (c, next) => {
    try {
      const key = `${name}:${await shortHash(clientIp(c.req.raw.headers))}`;
      const { allowed } = await hitLimit(c.get('prisma'), key, limit, windowMs);
      if (!allowed) return c.json({ error: message }, 429);
    } catch {
      console.error('rate-limit.failed', { name });
    }
    await next();
  };
}
