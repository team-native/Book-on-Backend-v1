CREATE TABLE IF NOT EXISTS book_search_sessions (
  id TEXT NOT NULL PRIMARY KEY,
  user_id INTEGER NULL,
  keyword TEXT NOT NULL,
  source TEXT NOT NULL CHECK (source IN ('ORGANIC', 'POPULAR', 'RECOMMENDATION')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_book_search_sessions_created
  ON book_search_sessions (created_at);

CREATE INDEX IF NOT EXISTS idx_book_search_sessions_user_created
  ON book_search_sessions (user_id, created_at);

CREATE TABLE IF NOT EXISTS book_behavior_events (
  id INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  book_id INTEGER NOT NULL,
  search_session_id TEXT NULL,
  event_type TEXT NOT NULL CHECK (event_type IN ('VIEW', 'FAVORITE')),
  source TEXT NOT NULL CHECK (source IN ('ORGANIC', 'POPULAR', 'RECOMMENDATION', 'DIRECT')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  FOREIGN KEY (book_id) REFERENCES books (id) ON DELETE CASCADE,
  FOREIGN KEY (search_session_id) REFERENCES book_search_sessions (id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_book_behavior_user_created
  ON book_behavior_events (user_id, created_at);

CREATE INDEX IF NOT EXISTS idx_book_behavior_book_type_created
  ON book_behavior_events (book_id, event_type, created_at);

CREATE INDEX IF NOT EXISTS idx_book_behavior_session
  ON book_behavior_events (search_session_id);
