export const BEHAVIOR_STATUSES = ['emerging', 'ongoing', 'improving', 'resolved'] as const;
export type BehaviorStatus = (typeof BEHAVIOR_STATUSES)[number];

export type BehaviorEvent = { status: BehaviorStatus; note: string | null; createdAt: string };
export type Behavior = {
  id: string;
  label: string;
  status: BehaviorStatus;
  note: string | null;
  mentions: number;
  firstSeenAt: string;
  updatedAt: string;
  /** Oldest first, most recent few only. */
  history: BehaviorEvent[];
};

const MAX_BEHAVIORS_PER_CHILD = 15;
const HISTORY_LIMIT = 6;

type Row = { id: string; label: string; status: BehaviorStatus; note: string | null; mentions: number; firstSeenAt: string; updatedAt: string };

const columns = 'id, label, status, note, mentions, first_seen_at AS firstSeenAt, updated_at AS updatedAt';

export const normalizeLabel = (label: string) => label.trim().replace(/\s+/g, ' ').slice(0, 60);

export async function listBehaviors(d1: D1Database, userId: string, childId: string): Promise<Behavior[]> {
  const { results } = await d1.prepare(`SELECT ${columns} FROM child_behaviors WHERE child_id = ? AND user_id = ? ORDER BY updated_at DESC LIMIT 50`).bind(childId, userId).all<Row>();
  if (!results.length) return [];
  const placeholders = results.map(() => '?').join(',');
  const events = await d1.prepare(`SELECT behavior_id AS behaviorId, status, note, created_at AS createdAt FROM behavior_events WHERE behavior_id IN (${placeholders}) ORDER BY created_at ASC`).bind(...results.map((row) => row.id)).all<BehaviorEvent & { behaviorId: string }>();
  return results.map((row) => ({
    ...row,
    history: events.results.filter((event) => event.behaviorId === row.id).slice(-HISTORY_LIMIT).map(({ status, note, createdAt }) => ({ status, note, createdAt })),
  }));
}

/**
 * Records that a behaviour was seen, creating it the first time and otherwise updating its status.
 * Returns what changed so the caller can tell the parent, or null when nothing meaningful changed.
 */
export async function recordBehavior(
  d1: D1Database, userId: string, childId: string, input: { label: string; status: BehaviorStatus; note?: string },
): Promise<{ label: string; status: BehaviorStatus; created: boolean } | null> {
  const label = normalizeLabel(input.label);
  if (!label) return null;
  const now = new Date().toISOString();
  const note = input.note?.trim().slice(0, 300) || null;
  const existing = await d1.prepare(`SELECT ${columns} FROM child_behaviors WHERE child_id = ? AND user_id = ? AND LOWER(label) = ? LIMIT 1`).bind(childId, userId, label.toLowerCase()).first<Row>();

  if (existing) {
    await d1.prepare('UPDATE child_behaviors SET status = ?, note = COALESCE(?, note), mentions = mentions + 1, updated_at = ? WHERE id = ?').bind(input.status, note, now, existing.id).run();
    // A repeat mention with the same status and no new detail only bumps the count.
    if (existing.status === input.status && !note) return null;
    await d1.prepare('INSERT INTO behavior_events (id, behavior_id, status, note, created_at) VALUES (?, ?, ?, ?, ?)').bind(crypto.randomUUID(), existing.id, input.status, note, now).run();
    return existing.status === input.status ? null : { label: existing.label, status: input.status, created: false };
  }

  const count = await d1.prepare('SELECT COUNT(*) AS count FROM child_behaviors WHERE child_id = ? AND user_id = ?').bind(childId, userId).first<{ count: number }>();
  if ((count?.count ?? 0) >= MAX_BEHAVIORS_PER_CHILD) return null;
  const id = crypto.randomUUID();
  await d1.prepare('INSERT INTO child_behaviors (id, user_id, child_id, label, status, note, mentions, first_seen_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)').bind(id, userId, childId, label, input.status, note, now, now).run();
  await d1.prepare('INSERT INTO behavior_events (id, behavior_id, status, note, created_at) VALUES (?, ?, ?, ?, ?)').bind(crypto.randomUUID(), id, input.status, note, now).run();
  return { label, status: input.status, created: true };
}

export async function deleteBehavior(d1: D1Database, userId: string, childId: string, behaviorId: string) {
  const result = await d1.prepare('DELETE FROM child_behaviors WHERE id = ? AND child_id = ? AND user_id = ?').bind(behaviorId, childId, userId).run();
  return (result.meta?.changes ?? 0) > 0;
}

/** How a behaviour has moved over its recorded history. */
export function trendOf(behavior: Pick<Behavior, 'status' | 'history'>): 'better' | 'worse' | 'steady' | 'new' {
  const order: Record<BehaviorStatus, number> = { emerging: 1, ongoing: 2, improving: 0.5, resolved: 0 };
  const seen = behavior.history.map((event) => order[event.status]);
  if (seen.length < 2) return 'new';
  const first = seen[0]!;
  const last = seen[seen.length - 1]!;
  if (last < first) return 'better';
  if (last > first) return 'worse';
  return 'steady';
}

/** Labels tracked for every child of a parent, so the screening pass can reuse exact names. */
export async function trackedLabelsByChild(d1: D1Database, userId: string): Promise<Map<string, string[]>> {
  const { results } = await d1.prepare('SELECT child_id AS childId, label FROM child_behaviors WHERE user_id = ? ORDER BY updated_at DESC').bind(userId).all<{ childId: string; label: string }>();
  const byChild = new Map<string, string[]>();
  for (const row of results) byChild.set(row.childId, [...(byChild.get(row.childId) ?? []), row.label]);
  return byChild;
}
