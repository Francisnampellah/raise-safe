import { getWeeklyReminder, saveWeeklyReminder, type WeeklyReminder } from './reminder.service';
export const weeklyReminderController = { get: (db: D1Database, userId: string) => getWeeklyReminder(db, userId), save: (db: D1Database, userId: string, value: WeeklyReminder) => saveWeeklyReminder(db, userId, value) };
