import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { z } from 'zod';
import { requireSession } from '../auth/session';
import type { DatabaseClient } from '../../lib/prisma';

const childIdSchema = z.object({ id: z.string().uuid() });
const memoryIdSchema = z.object({ id: z.string().uuid(), memoryId: z.string().uuid() });
const memorySchema = z.object({ category: z.enum(['preference', 'strength', 'routine', 'strategy']), note: z.string().trim().min(1).max(500) });
type Memory = { id: string; category: 'preference' | 'strength' | 'routine' | 'strategy'; note: string; createdAt: string };
type MemoryContext = { Bindings: { DB: D1Database }; Variables: { userId: string; prisma: DatabaseClient } };

export const memoryRoutes = new Hono<MemoryContext>();
memoryRoutes.use('*', requireSession);

async function ownsChild(db: DatabaseClient, userId: string, childId: string) {
  return db.child.findFirst({ where: { id: childId, userId }, select: { id: true } });
}

memoryRoutes.get('/:id/memories', zValidator('param', childIdSchema), async (c) => {
  const childId = c.req.valid('param').id;
  if (!(await ownsChild(c.get('prisma'), c.get('userId'), childId))) return c.json({ error: 'Child profile not found' }, 404);
  const { results } = await c.env.DB.prepare('SELECT id, category, note, created_at AS createdAt FROM child_memories WHERE child_id = ? AND user_id = ? ORDER BY created_at DESC LIMIT 50').bind(childId, c.get('userId')).all<Memory>();
  return c.json({ memories: results });
});

memoryRoutes.post('/:id/memories', zValidator('param', childIdSchema), zValidator('json', memorySchema), async (c) => {
  const childId = c.req.valid('param').id;
  const userId = c.get('userId');
  if (!(await ownsChild(c.get('prisma'), userId, childId))) return c.json({ error: 'Child profile not found' }, 404);
  const input = c.req.valid('json');
  const memory: Memory = { id: crypto.randomUUID(), ...input, createdAt: new Date().toISOString() };
  await c.env.DB.prepare('INSERT INTO child_memories (id, user_id, child_id, category, note, created_at) VALUES (?, ?, ?, ?, ?, ?)').bind(memory.id, userId, childId, memory.category, memory.note, memory.createdAt).run();
  return c.json({ memory }, 201);
});

memoryRoutes.delete('/:id/memories/:memoryId', zValidator('param', memoryIdSchema), async (c) => {
  const { id: childId, memoryId } = c.req.valid('param');
  const deleted = await c.env.DB.prepare('DELETE FROM child_memories WHERE id = ? AND child_id = ? AND user_id = ?').bind(memoryId, childId, c.get('userId')).run();
  if (deleted.meta.changes !== 1) return c.json({ error: 'Memory not found' }, 404);
  return c.body(null, 204);
});
