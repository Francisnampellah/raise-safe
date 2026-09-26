CREATE TABLE weekly_check_ins (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  child_id TEXT NOT NULL REFERENCES children(id) ON DELETE CASCADE,
  wins TEXT,
  challenge TEXT,
  next_step TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX idx_weekly_check_ins_child_created ON weekly_check_ins(child_id, created_at DESC);
