ALTER TABLE conversations ADD COLUMN summary TEXT;
ALTER TABLE conversations ADD COLUMN summarized_messages INTEGER NOT NULL DEFAULT 0;
