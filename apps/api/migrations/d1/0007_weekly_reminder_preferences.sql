CREATE TABLE weekly_reminder_preferences (
  user_id TEXT PRIMARY KEY NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  enabled INTEGER NOT NULL DEFAULT 0 CHECK(enabled IN (0, 1)),
  weekday INTEGER NOT NULL DEFAULT 1 CHECK(weekday BETWEEN 0 AND 6),
  hour INTEGER NOT NULL DEFAULT 8 CHECK(hour BETWEEN 0 AND 23),
  timezone TEXT NOT NULL DEFAULT 'UTC',
  last_sent_at TEXT,
  updated_at TEXT NOT NULL
);
CREATE INDEX idx_weekly_reminder_preferences_enabled ON weekly_reminder_preferences(enabled);
