import type { DatabaseClient } from '../../lib/prisma';
import type { Language } from '../../lib/language';
import type { DailyGuidance } from './plan';
import { aimLine } from './library';
import { scheduleFollowUp } from '../nudges/schedule';

/** coach: written by the model from the child's memory. chat: made inside a conversation. template: fixed fallback. */
export type PlanSource = 'coach' | 'chat' | 'template';

export type StoredPlan = { id: string; dateKey: string; source: PlanSource; createdAt: string; plan: DailyGuidance };

export const isDateKey = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value);
/** The parent's own day when the app sends it; otherwise the server's UTC day. */
export const dateKeyOrToday = (value?: string) => (value && isDateKey(value) ? value : new Date().toISOString().slice(0, 10));

type Row = { id: string; dateKey: string; source: string; createdAt: Date; dailyFocus: string; activity: string; conversationStarter: string; reflection: string; safetyNote: string; language: string; activityKey: string | null; aim: string | null };

const toStored = (row: Row): StoredPlan => ({
  id: row.id,
  dateKey: row.dateKey,
  source: row.source as PlanSource,
  createdAt: row.createdAt.toISOString(),
  plan: { dailyFocus: row.dailyFocus, activity: row.activity, conversationStarter: row.conversationStarter, reflection: row.reflection, safetyNote: row.safetyNote,
    ...(row.activityKey ? { activityKey: row.activityKey } : {}), ...(row.aim ? { aim: row.aim, aimLine: aimLine(row.aim, row.language === 'sw' ? 'sw' : 'en') } : {}) },
});

export async function savePlan(db: DatabaseClient, input: { userId: string; childId: string; dateKey: string; source: PlanSource; language: Language; plan: DailyGuidance }): Promise<StoredPlan> {
  const row = await db.plan.create({
    data: {
      id: crypto.randomUUID(), userId: input.userId, childId: input.childId, dateKey: input.dateKey, source: input.source, language: input.language,
      dailyFocus: input.plan.dailyFocus, activity: input.plan.activity, conversationStarter: input.plan.conversationStarter, reflection: input.plan.reflection, safetyNote: input.plan.safetyNote,
      activityKey: input.plan.activityKey ?? null, aim: input.plan.aim ?? null,
      createdAt: new Date(),
    },
  });
  // The coach will ask how it went. A failure here must never stop the plan being saved.
  await scheduleFollowUp(db, { userId: input.userId, childId: input.childId, planId: row.id }).catch(() => undefined);
  return toStored(row);
}

/** Newest first. */
export async function listPlans(db: DatabaseClient, userId: string, childId: string, limit = 30): Promise<StoredPlan[]> {
  const rows = await db.plan.findMany({ where: { userId, childId }, orderBy: { createdAt: 'desc' }, take: limit });
  return rows.map(toStored);
}

/** The newest plan inside the window, and whether the parent has said how anything went since. */
export async function latestPlan(db: DatabaseClient, userId: string, childId: string, withinMs: number): Promise<(StoredPlan & { rated: boolean }) | null> {
  const row = await db.plan.findFirst({ where: { userId, childId, createdAt: { gt: new Date(Date.now() - withinMs) } }, orderBy: { createdAt: 'desc' } });
  if (!row) return null;
  // Feedback tied to this plan counts. So does older, unlinked feedback given after the plan was made.
  const rated = await db.activityFeedback.count({ where: { userId, childId, OR: [{ planId: row.id }, { planId: null, createdAt: { gt: row.createdAt } }] } });
  return { ...toStored(row), rated: rated > 0 };
}

/** Plans the server made (not chat ones) in the last hour, for rate limiting. */
export async function countGeneratedSince(db: DatabaseClient, userId: string, sinceMs: number): Promise<number> {
  return db.plan.count({ where: { userId, source: { in: ['coach', 'template'] }, createdAt: { gt: new Date(Date.now() - sinceMs) } } });
}
