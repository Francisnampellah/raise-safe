-- One conversation per parent instead of one per child. The coach works out which child each message is about, so the
-- parent never has to pick one. Each message records the child it was about (child_id), which is how the coach follows
-- a thread across messages and how a saved fact stays with the right child.
--
-- Existing per-child chats are merged into the most recently used one for each parent. Their messages are kept and
-- tagged with the child they were written in. The tables are rebuilt rather than altered because child_id on
-- conversations has to go, and dropping a referenced table would cascade, so the messages table is rebuilt first.

CREATE TABLE conversations_v2 (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  summary TEXT,
  summarized_messages INTEGER NOT NULL DEFAULT 0,
  UNIQUE (user_id)
);

INSERT INTO conversations_v2 (id, user_id, created_at, updated_at, summary, summarized_messages)
SELECT c.id, c.user_id, c.created_at, c.updated_at, c.summary, c.summarized_messages
FROM conversations c
WHERE c.id = (SELECT c2.id FROM conversations c2 WHERE c2.user_id = c.user_id ORDER BY c2.updated_at DESC, c2.id LIMIT 1);

CREATE TABLE conversation_messages_v2 (
  id TEXT PRIMARY KEY NOT NULL,
  conversation_id TEXT NOT NULL REFERENCES conversations_v2(id) ON DELETE CASCADE,
  -- The child this message was about, when it was clear. Null for general talk or when it was not yet clear.
  child_id TEXT REFERENCES children(id) ON DELETE SET NULL,
  role TEXT NOT NULL,
  content TEXT NOT NULL,
  source TEXT,
  why TEXT,
  attachments TEXT,
  created_at TEXT NOT NULL,
  archived_at TEXT,
  pending INTEGER NOT NULL DEFAULT 0,
  pending_claimed_at TEXT,
  screen_pending INTEGER NOT NULL DEFAULT 0
);

INSERT INTO conversation_messages_v2 (id, conversation_id, child_id, role, content, source, why, attachments, created_at, archived_at, pending, pending_claimed_at, screen_pending)
SELECT m.id,
       (SELECT v.id FROM conversations_v2 v JOIN conversations o ON o.user_id = v.user_id WHERE o.id = m.conversation_id),
       (SELECT o.child_id FROM conversations o WHERE o.id = m.conversation_id),
       m.role, m.content, m.source, m.why, m.attachments, m.created_at, m.archived_at, m.pending, m.pending_claimed_at, m.screen_pending
FROM conversation_messages m;

DROP TABLE conversation_messages;
DROP TABLE conversations;
ALTER TABLE conversations_v2 RENAME TO conversations;
ALTER TABLE conversation_messages_v2 RENAME TO conversation_messages;

CREATE INDEX idx_conversation_messages_conversation_created_at ON conversation_messages(conversation_id, created_at);
CREATE INDEX idx_conversation_messages_pending ON conversation_messages(pending, created_at);
CREATE INDEX idx_conversation_messages_screen_pending ON conversation_messages(screen_pending, created_at);
CREATE INDEX idx_conversation_messages_child ON conversation_messages(child_id, created_at);
CREATE INDEX idx_conversation_messages_active ON conversation_messages(conversation_id, archived_at, created_at);
