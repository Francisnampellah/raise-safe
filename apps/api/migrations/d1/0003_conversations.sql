CREATE TABLE conversations (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  child_id TEXT NOT NULL REFERENCES children(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(user_id, child_id)
);

CREATE INDEX idx_conversations_user_child ON conversations(user_id, child_id);

CREATE TABLE conversation_messages (
  id TEXT PRIMARY KEY NOT NULL,
  conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('parent', 'coach')),
  content TEXT NOT NULL,
  source TEXT,
  why TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX idx_conversation_messages_conversation_created_at ON conversation_messages(conversation_id, created_at);
