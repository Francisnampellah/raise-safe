/**
 * When the coach may start a conversation. Pure rules, no database or clock of their own, so the rhythm is easy
 * to read and test. The same rules apply on every channel (chat, push, and later others).
 *
 * - Never more than one message in a day, and only between 08:00 and 20:00 in the parent's time zone.
 * - About one activity or conversation topic every three days (every six on the "light" rhythm).
 * - A follow-up to a plan comes once the plan has had time, ahead of the topic rhythm but under the daily cap.
 * - The weekly check-in is the anchor: sent on the parent's chosen weekday, from their chosen hour.
 * - A parent who stops replying hears less often, then not at all until they write again.
 * - "off" means the coach never starts a conversation.
 */
export type Rhythm = 'normal' | 'light' | 'off';
export type NudgeKind = 'followup' | 'checkin' | 'topic';

export const DEFAULT_TIMEZONE = 'Africa/Dar_es_Salaam';
export const WAKING_START_HOUR = 8;
export const WAKING_END_HOUR = 20;
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
/** Shorter than a day on purpose, so a nudge sent in the morning does not block one the next morning. */
export const MIN_GAP_MS = 20 * HOUR;
export const BASE_INTERVAL_MS: Record<Exclude<Rhythm, 'off'>, number> = { normal: 3 * DAY, light: 6 * DAY };
/** After this many unanswered messages in a row the coach stops starting conversations. */
export const PAUSE_AFTER_UNANSWERED = 3;
/** A new account hears nothing for this long, so the first message is not a cold open on day one. */
export const NEW_ACCOUNT_QUIET_MS = 2 * DAY;
/** A follow-up not sent within this long after it was due is dropped. */
export const FOLLOW_UP_EXPIRES_MS = 3 * DAY;
export const CHECK_IN_REPEAT_MS = 6 * DAY;

const weekdayIndex: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

/** The parent's own weekday (0 is Sunday) and hour. Falls back to the default zone if the given one is invalid. */
export function localParts(now: Date, timeZone: string): { weekday: number; hour: number } {
  const read = (zone: string) => {
    const parts = new Intl.DateTimeFormat('en-US', { timeZone: zone, weekday: 'short', hour: '2-digit', hourCycle: 'h23' }).formatToParts(now);
    return { weekday: weekdayIndex[parts.find((part) => part.type === 'weekday')?.value ?? ''] ?? 0, hour: Number(parts.find((part) => part.type === 'hour')?.value ?? 0) };
  };
  try { return read(timeZone); } catch { return read(DEFAULT_TIMEZONE); }
}

export type NudgeState = {
  now: Date;
  rhythm: Rhythm;
  timezone: string;
  accountCreatedAt: Date;
  /** When the coach last started a message, of any kind. */
  lastSentAt: Date | null;
  lastCheckInNudgeAt: Date | null;
  /** How many of the coach's started messages have had no reply from the parent since. */
  unanswered: number;
  /** A follow-up whose time has come. */
  dueFollowUp: { id: string } | null;
  /** The parent's weekly check-in time, when they have turned it on. */
  weekly: { enabled: boolean; weekday: number; hour: number } | null;
};

export type Decision = { kind: 'followup'; nudgeId: string } | { kind: 'checkin' } | { kind: 'topic' } | null;

export function isWakingHour(now: Date, timezone: string): boolean {
  const { hour } = localParts(now, timezone);
  return hour >= WAKING_START_HOUR && hour < WAKING_END_HOUR;
}

/** The gap between conversation topics for this parent, longer when they have not been replying. */
export function topicInterval(rhythm: Exclude<Rhythm, 'off'>, unanswered: number): number {
  return BASE_INTERVAL_MS[rhythm] * (unanswered >= 2 ? 2 : 1);
}

export function decideNudge(state: NudgeState): Decision {
  const { now } = state;
  if (state.rhythm === 'off') return null;
  if (state.unanswered >= PAUSE_AFTER_UNANSWERED) return null;
  if (!isWakingHour(now, state.timezone)) return null;
  if (state.lastSentAt && now.getTime() - state.lastSentAt.getTime() < MIN_GAP_MS) return null;

  // A plan the parent was given is the most useful thing to ask about.
  if (state.dueFollowUp) return { kind: 'followup', nudgeId: state.dueFollowUp.id };

  // The weekly check-in: from the chosen hour on the chosen day, and still open the next day if the cap held it back.
  if (state.weekly?.enabled) {
    const { weekday, hour } = localParts(now, state.timezone);
    const daysSince = (weekday - state.weekly.weekday + 7) % 7;
    const open = (daysSince === 0 && hour >= state.weekly.hour) || daysSince === 1;
    const sentRecently = state.lastCheckInNudgeAt && now.getTime() - state.lastCheckInNudgeAt.getTime() < CHECK_IN_REPEAT_MS;
    if (open && !sentRecently) return { kind: 'checkin' };
  }

  if (state.lastSentAt) {
    return now.getTime() - state.lastSentAt.getTime() >= topicInterval(state.rhythm, state.unanswered) ? { kind: 'topic' } : null;
  }
  return now.getTime() - state.accountCreatedAt.getTime() >= NEW_ACCOUNT_QUIET_MS ? { kind: 'topic' } : null;
}
