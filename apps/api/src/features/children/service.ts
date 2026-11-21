import type { DatabaseClient } from '../../lib/prisma';

const childSelect = { id: true, name: true, age: true, gender: true, interests: true, challenges: true, goals: true, createdAt: true } as const;

export type ChildInput = { name: string; age?: number; gender?: string; interests?: string; challenges?: string; goals?: string };
export type ChildUpdate = { name?: string; age?: number | null; gender?: string | null; interests?: string | null; challenges?: string | null; goals?: string | null };
export type FeedbackInput = { status: string; note?: string; planId?: string };
export type CheckInInput = { wins?: string; challenge?: string; nextStep?: string };
export type ChildProgress = {
  activityUpdates: number;
  completedActivities: number;
  helpfulActivities: number;
  weeklyCheckIns: number;
  savedMemories: number;
  latestCheckIn: { wins: string | null; challenge: string | null; nextStep: string | null; createdAt: string } | null;
};

export async function listChildren(db: DatabaseClient, userId: string) {
  return db.child.findMany({ where: { userId }, orderBy: { createdAt: 'desc' }, select: childSelect });
}

export async function findOwnedChild(db: DatabaseClient, userId: string, childId: string) {
  return db.child.findFirst({ where: { id: childId, userId }, select: { id: true } });
}

export async function listActivityFeedback(db: DatabaseClient, userId: string, childId: string) {
  if (!(await findOwnedChild(db, userId, childId))) return null;
  return db.activityFeedback.findMany({ where: { childId, userId }, orderBy: { createdAt: 'desc' }, take: 20, select: { id: true, status: true, note: true, planId: true, createdAt: true } });
}

export async function createActivityFeedback(db: DatabaseClient, userId: string, childId: string, input: FeedbackInput) {
  if (!(await findOwnedChild(db, userId, childId))) return null;
  // A plan id from another family, or a plan that no longer exists, is simply not linked.
  const planId = input.planId && (await db.plan.findFirst({ where: { id: input.planId, userId, childId }, select: { id: true } })) ? input.planId : null;
  return db.activityFeedback.create({
    data: { id: crypto.randomUUID(), userId, childId, status: input.status, note: input.note, planId, createdAt: new Date() },
    select: { id: true, status: true, note: true, planId: true, createdAt: true },
  });
}

export async function listCheckIns(db: DatabaseClient, d1: D1Database, userId: string, childId: string) {
  if (!(await findOwnedChild(db, userId, childId))) return null;
  const { results } = await d1.prepare('SELECT id, wins, challenge, next_step AS nextStep, created_at AS createdAt FROM weekly_check_ins WHERE child_id = ? AND user_id = ? ORDER BY created_at DESC LIMIT 12').bind(childId, userId).all();
  return results;
}

export async function createCheckIn(db: DatabaseClient, d1: D1Database, userId: string, childId: string, input: CheckInInput) {
  if (!(await findOwnedChild(db, userId, childId))) return null;
  const checkIn = { id: crypto.randomUUID(), wins: input.wins || null, challenge: input.challenge || null, nextStep: input.nextStep || null, createdAt: new Date().toISOString() };
  await d1.prepare('INSERT INTO weekly_check_ins (id, user_id, child_id, wins, challenge, next_step, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(checkIn.id, userId, childId, checkIn.wins, checkIn.challenge, checkIn.nextStep, checkIn.createdAt).run();
  return checkIn;
}

export async function getProgress(db: DatabaseClient, d1: D1Database, userId: string, childId: string): Promise<ChildProgress | null> {
  if (!(await findOwnedChild(db, userId, childId))) return null;
  const [feedback, checkIns, memories, latestCheckIn] = await Promise.all([
    db.activityFeedback.findMany({ where: { childId, userId }, select: { status: true } }),
    d1.prepare('SELECT COUNT(*) AS count FROM weekly_check_ins WHERE child_id = ? AND user_id = ?').bind(childId, userId).first<{ count: number }>(),
    d1.prepare('SELECT COUNT(*) AS count FROM child_memories WHERE child_id = ? AND user_id = ?').bind(childId, userId).first<{ count: number }>(),
    d1.prepare('SELECT wins, challenge, next_step AS nextStep, created_at AS createdAt FROM weekly_check_ins WHERE child_id = ? AND user_id = ? ORDER BY created_at DESC LIMIT 1').bind(childId, userId).first<{ wins: string | null; challenge: string | null; nextStep: string | null; createdAt: string }>(),
  ]);
  const statusCount = (status: string) => feedback.filter((item) => item.status === status).length;
  return { activityUpdates: feedback.length, completedActivities: statusCount('completed'), helpfulActivities: statusCount('helpful'), weeklyCheckIns: checkIns?.count ?? 0, savedMemories: memories?.count ?? 0, latestCheckIn: latestCheckIn ?? null };
}

export async function updateChild(db: DatabaseClient, userId: string, childId: string, input: ChildUpdate) {
  const updated = await db.child.updateMany({ where: { id: childId, userId }, data: input });
  if (updated.count !== 1) return null;
  return db.child.findUnique({ where: { id: childId }, select: childSelect });
}

export async function deleteChild(db: DatabaseClient, userId: string, childId: string) {
  const deleted = await db.child.deleteMany({ where: { id: childId, userId } });
  return deleted.count === 1;
}

export async function createChild(db: DatabaseClient, userId: string, input: ChildInput) {
  return db.child.create({ data: { id: crypto.randomUUID(), userId, ...input, createdAt: new Date() }, select: childSelect });
}