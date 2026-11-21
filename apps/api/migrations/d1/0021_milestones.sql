-- What a parent has told us about a child's milestones. One row per child per milestone: the latest word.
-- The list of milestones itself lives in code (development/milestones.ts), paraphrased from public CDC and WHO
-- guidance. This table is never a score or a diagnosis; it is what the parent said.
CREATE TABLE milestone_records (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  child_id TEXT NOT NULL REFERENCES children(id) ON DELETE CASCADE,
  -- A key from the milestone list in code.
  milestone_key TEXT NOT NULL,
  -- achieved: the child does this. not_yet: the parent says not yet. lost: the child used to do this and has stopped.
  status TEXT NOT NULL CHECK(status IN ('achieved', 'not_yet', 'lost')),
  note TEXT,
  -- How it was recorded: the parent in the app, or in conversation with the coach.
  source TEXT NOT NULL DEFAULT 'coach' CHECK(source IN ('app', 'coach')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (child_id, milestone_key)
);
CREATE INDEX idx_milestone_records_child ON milestone_records(child_id, updated_at DESC);
