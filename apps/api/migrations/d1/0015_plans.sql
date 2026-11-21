-- Plans are now stored on the server, so the coach can see them, they survive a new phone,
-- and an outcome can be tied to the plan it is about.
CREATE TABLE plans (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  child_id TEXT NOT NULL REFERENCES children(id) ON DELETE CASCADE,
  -- The parent's own calendar day, YYYY-MM-DD, so "today's plan" matches their day and not UTC.
  date_key TEXT NOT NULL,
  -- coach: written by the model from the child's full memory. chat: made by the coach inside a conversation.
  -- template: the fixed fallback used when the model is unavailable.
  source TEXT NOT NULL CHECK(source IN ('coach', 'chat', 'template')),
  language TEXT NOT NULL DEFAULT 'en',
  daily_focus TEXT NOT NULL,
  activity TEXT NOT NULL,
  conversation_starter TEXT NOT NULL,
  reflection TEXT NOT NULL,
  safety_note TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX idx_plans_child_created ON plans(child_id, created_at DESC);
CREATE INDEX idx_plans_user_created ON plans(user_id, created_at DESC);

-- Which plan an outcome is about. Older rows have none. If the plan is removed the outcome stays.
ALTER TABLE activity_feedback ADD COLUMN plan_id TEXT REFERENCES plans(id) ON DELETE SET NULL;
CREATE INDEX idx_activity_feedback_plan ON activity_feedback(plan_id);
