import { describe, expect, it } from 'vitest';
import { isScheduledReminderHour } from './weekly';

describe('weekly reminders', () => {
  it('matches a configured local weekday and hour', () => {
    expect(isScheduledReminderHour({ weekday: 1, hour: 8, timezone: 'Africa/Dar_es_Salaam' }, new Date('2026-09-28T05:15:00.000Z'))).toBe(true);
  });

  it('does not match a different local hour', () => {
    expect(isScheduledReminderHour({ weekday: 1, hour: 9, timezone: 'Africa/Dar_es_Salaam' }, new Date('2026-09-28T05:15:00.000Z'))).toBe(false);
  });

  it('fails closed for an invalid timezone', () => {
    expect(isScheduledReminderHour({ weekday: 1, hour: 8, timezone: 'Not/A-Timezone' })).toBe(false);
  });
});
