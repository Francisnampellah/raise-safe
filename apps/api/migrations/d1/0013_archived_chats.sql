ALTER TABLE conversation_messages ADD COLUMN archived_at TEXT;
CREATE INDEX idx_conversation_messages_active ON conversation_messages(conversation_id, archived_at, created_at);
