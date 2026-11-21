ALTER TABLE children ADD COLUMN gender TEXT CHECK(gender IN ('girl', 'boy', 'non_binary'));
