CREATE TABLE child_behaviors (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  child_id TEXT NOT NULL REFERENCES children(id) ON DELETE CASCADE,
  label TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('emerging', 'ongoing', 'improving', 'resolved')),
  note TEXT,
  mentions INTEGER NOT NULL DEFAULT 1,
  first_seen_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX idx_child_behaviors_child ON child_behaviors(child_id, updated_at);

CREATE TABLE behavior_events (
  id TEXT PRIMARY KEY NOT NULL,
  behavior_id TEXT NOT NULL REFERENCES child_behaviors(id) ON DELETE CASCADE,
  status TEXT NOT NULL CHECK(status IN ('emerging', 'ongoing', 'improving', 'resolved')),
  note TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX idx_behavior_events_behavior ON behavior_events(behavior_id, created_at);
