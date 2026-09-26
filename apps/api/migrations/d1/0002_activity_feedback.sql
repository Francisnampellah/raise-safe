CREATE TABLE activity_feedback (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  child_id TEXT NOT NULL REFERENCES children(id) ON DELETE CASCADE,
  status TEXT NOT NULL CHECK (status IN ('completed', 'skipped', 'helpful', 'not_a_fit')),
  note TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX idx_activity_feedback_child_created_at ON activity_feedback(child_id, created_at DESC);
CREATE INDEX idx_activity_feedback_user_child ON activity_feedback(user_id, child_id);
