-- Proactive coaching: push tokens (one per device) and a record of every message the coach started.
CREATE TABLE push_tokens (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  -- The Expo push token for one device. Unique so a device is never stored twice.
  token TEXT NOT NULL UNIQUE,
  platform TEXT NOT NULL CHECK(platform IN ('ios', 'android', 'other')),
  created_at TEXT NOT NULL,
  last_used_at TEXT,
  -- Set when the push service reports the device is gone; the token is then never used again.
  disabled_at TEXT
);
CREATE INDEX idx_push_tokens_user ON push_tokens(user_id);

-- Messages the coach starts. A follow-up is created when a plan is made and waits for its time; the other kinds
-- are written here when they are sent, so the rhythm (about one every few days, never two in a day) and backing
-- off from a parent who is not replying can be worked out from this table alone.
CREATE TABLE nudges (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  child_id TEXT NOT NULL REFERENCES children(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK(kind IN ('followup', 'checkin', 'topic')),
  -- For a follow-up: the plan it asks about. If the plan is removed the record stays.
  plan_id TEXT REFERENCES plans(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'scheduled' CHECK(status IN ('scheduled', 'sent', 'skipped', 'expired')),
  -- A scheduled follow-up is sent at or after this time (inside the parent's waking hours).
  due_at TEXT NOT NULL,
  sent_at TEXT,
  -- The coach message that was stored in the chat.
  message_id TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX idx_nudges_user_sent ON nudges(user_id, sent_at DESC);
CREATE INDEX idx_nudges_due ON nudges(status, due_at);
