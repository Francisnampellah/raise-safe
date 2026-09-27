export const defaultWeeklyReminder = { enabled: false, weekday: 1, hour: 8, timezone: 'UTC', lastSentAt: null };
export type WeeklyReminder = { enabled: boolean; weekday: number; hour: number; timezone: string };

export async function getWeeklyReminder(db: D1Database, userId: string) {
  const preference = await db.prepare('SELECT enabled, weekday, hour, timezone, last_sent_at AS lastSentAt FROM weekly_reminder_preferences WHERE user_id = ?').bind(userId).first<{ enabled: number; weekday: number; hour: number; timezone: string; lastSentAt: string | null }>();
  return preference ? { ...preference, enabled: Boolean(preference.enabled) } : defaultWeeklyReminder;
}

export async function saveWeeklyReminder(db: D1Database, userId: string, preference: WeeklyReminder) {
  await db.prepare(`INSERT INTO weekly_reminder_preferences (user_id, enabled, weekday, hour, timezone, updated_at) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET enabled = excluded.enabled, weekday = excluded.weekday, hour = excluded.hour, timezone = excluded.timezone, updated_at = excluded.updated_at`).bind(userId, Number(preference.enabled), preference.weekday, preference.hour, preference.timezone, new Date().toISOString()).run();
  return { ...preference, lastSentAt: null };
}
