-- A parent message the coach could not answer yet. It is kept and answered when the model is reachable.
-- The message's created_at stays the time the parent actually wrote it, so lateness can be measured.
-- pending: 0 = answered or not needed, 1 = waiting, 2 = being processed right now.
ALTER TABLE conversation_messages ADD COLUMN pending INTEGER NOT NULL DEFAULT 0;
ALTER TABLE conversation_messages ADD COLUMN pending_claimed_at TEXT;
CREATE INDEX idx_conversation_messages_pending ON conversation_messages(pending, created_at);

-- Fixed-window counters for per-IP limits. Kept in the database so the limits work on any host.
CREATE TABLE rate_limits (
  key TEXT NOT NULL,
  window_start TEXT NOT NULL,
  count INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (key, window_start)
);
CREATE INDEX idx_rate_limits_window ON rate_limits(window_start);
