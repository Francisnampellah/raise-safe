CREATE TABLE child_memories (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  child_id TEXT NOT NULL REFERENCES children(id) ON DELETE CASCADE,
  category TEXT NOT NULL CHECK(category IN ('preference', 'strength', 'routine', 'strategy')),
  note TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX idx_child_memories_child_created ON child_memories(child_id, created_at DESC);
