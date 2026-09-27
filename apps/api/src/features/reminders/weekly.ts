type ReminderPreference = { userId: string; email: string; weekday: number; hour: number; timezone: string; lastSentAt: string | null };
type ReminderEnv = { DB: D1Database; RESEND_API_KEY?: string; EMAIL_FROM?: string };

const weekdayIndex: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

export function isScheduledReminderHour(preference: Pick<ReminderPreference, 'weekday' | 'hour' | 'timezone'>, now = new Date()) {
  try {
    const parts = new Intl.DateTimeFormat('en-US', { timeZone: preference.timezone, weekday: 'short', hour: '2-digit', hourCycle: 'h23' }).formatToParts(now);
    const weekday = parts.find((part) => part.type === 'weekday')?.value;
    const hour = Number(parts.find((part) => part.type === 'hour')?.value);
    return weekday !== undefined && weekdayIndex[weekday] === preference.weekday && hour === preference.hour;
  } catch {
    return false;
  }
}

function isDue(lastSentAt: string | null, now: Date) {
  return !lastSentAt || now.getTime() - Date.parse(lastSentAt) >= 6 * 24 * 60 * 60 * 1000;
}

async function sendReminder(email: string, env: ReminderEnv) {
  if (!env.RESEND_API_KEY || !env.EMAIL_FROM) return false;
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: env.EMAIL_FROM,
      to: [email],
      subject: 'Your weekly Raise Safe check-in',
      text: 'Take a moment to notice one win, one challenge, and one small next step for the week ahead. Open Raise Safe to save your private weekly check-in.',
    }),
  });
  return response.ok;
}

export async function sendWeeklyCheckInReminders(env: ReminderEnv, now = new Date()) {
  const { results } = await env.DB.prepare(`SELECT preferences.user_id AS userId, users.email, preferences.weekday, preferences.hour, preferences.timezone, preferences.last_sent_at AS lastSentAt
    FROM weekly_reminder_preferences AS preferences JOIN users ON users.id = preferences.user_id WHERE preferences.enabled = 1`).all<ReminderPreference>();
  for (const preference of results) {
    if (!isScheduledReminderHour(preference, now) || !isDue(preference.lastSentAt, now)) continue;
    try {
      if (await sendReminder(preference.email, env)) {
        await env.DB.prepare('UPDATE weekly_reminder_preferences SET last_sent_at = ? WHERE user_id = ?').bind(now.toISOString(), preference.userId).run();
      }
    } catch (error) {
      console.error('reminders.weekly.failed', { name: error instanceof Error ? error.name : 'unknown' });
    }
  }
}
