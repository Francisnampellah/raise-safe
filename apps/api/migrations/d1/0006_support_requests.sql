CREATE TABLE support_requests (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  message TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open', 'delivery_pending')),
  created_at TEXT NOT NULL
);
CREATE INDEX idx_support_requests_user_created ON support_requests(user_id, created_at DESC);
