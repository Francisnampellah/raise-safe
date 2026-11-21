import type { DatabaseClient } from '../../lib/prisma';

/** A follow-up is asked about this long after the plan was made. */
export const FOLLOW_UP_DELAY_MS = 20 * 3_600_000;

/** Called when a plan is made. A newer plan replaces an older follow-up that has not been sent. */
export async function scheduleFollowUp(db: DatabaseClient, input: { userId: string; childId: string; planId: string; from?: Date }): Promise<void> {
  const from = input.from ?? new Date();
  await db.nudge.updateMany({ where: { childId: input.childId, kind: 'followup', status: 'scheduled' }, data: { status: 'skipped' } });
  await db.nudge.create({ data: { id: crypto.randomUUID(), userId: input.userId, childId: input.childId, kind: 'followup', planId: input.planId, status: 'scheduled', dueAt: new Date(from.getTime() + FOLLOW_UP_DELAY_MS), createdAt: from } });
}
