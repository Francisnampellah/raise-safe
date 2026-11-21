-- A parent message whose safety and fact screening could not run. The job screens it again later.
ALTER TABLE conversation_messages ADD COLUMN screen_pending INTEGER NOT NULL DEFAULT 0;
CREATE INDEX idx_conversation_messages_screen_pending ON conversation_messages(screen_pending, created_at);

-- How often the coach may start a conversation: normal, light or off. Used by proactive coaching.
ALTER TABLE users ADD COLUMN nudge_rhythm TEXT NOT NULL DEFAULT 'normal' CHECK(nudge_rhythm IN ('normal', 'light', 'off'));

-- A destructive request the coach has asked the parent to confirm. It runs only when the parent confirms in a
-- later message, and lapses after a few minutes. payload holds only ids.
CREATE TABLE pending_actions (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK(kind IN ('delete_child', 'delete_memory', 'clear_coach_notes')),
  payload TEXT NOT NULL,
  summary TEXT NOT NULL,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  resolved_at TEXT
);
CREATE INDEX idx_pending_actions_user ON pending_actions(user_id, created_at DESC);
