import type { DatabaseClient } from '../../lib/prisma';
import type { Language } from '../../lib/language';
import { assessMilestones, type MilestoneRecordLite, type MilestoneStatus } from './milestones';

/** What the parent has said about milestones for one child. */
export async function listMilestoneRecords(db: DatabaseClient, userId: string, childId: string): Promise<MilestoneRecordLite[]> {
  const rows = await db.milestoneRecord.findMany({ where: { userId, childId }, select: { milestoneKey: true, status: true, note: true } });
  return rows.map((row) => ({ key: row.milestoneKey, status: row.status as MilestoneStatus, note: row.note }));
}

/** The milestones near the child's age that the parent has not answered (so the coach can record what they say), and anything worth gently mentioning to a clinic. */
export function milestonesFor(age: number | null, records: MilestoneRecordLite[], language: Language) {
  const { items, watch } = assessMilestones(age, records, language);
  const ask = items.filter((item) => item.status === 'unknown').slice(0, 12).map((item) => ({ key: item.key, text: item.text }));
  return { ask, watch };
}
