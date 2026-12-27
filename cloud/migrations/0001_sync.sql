PRAGMA foreign_keys = ON;

CREATE TABLE users (
  id TEXT PRIMARY KEY,
  google_sub TEXT NOT NULL UNIQUE,
  email TEXT NOT NULL
);

CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  expires_at INTEGER NOT NULL
);
CREATE INDEX sessions_expiry ON sessions(expires_at);

-- Reservations count even when upload completion is uncertain. Retrying the same ID reuses its slot.
CREATE TABLE photo_uploads (
  user_id TEXT NOT NULL REFERENCES users(id),
  id TEXT NOT NULL,
  bytes INTEGER NOT NULL CHECK (bytes >= 3),
  PRIMARY KEY (user_id, id)
);

CREATE TABLE oauth_attempts (
  state_hash TEXT PRIMARY KEY,
  verifier TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);

CREATE TABLE operations (
  user_id TEXT NOT NULL REFERENCES users(id),
  id TEXT NOT NULL,
  request TEXT NOT NULL,
  result TEXT,
  PRIMARY KEY (user_id, id)
);

CREATE TABLE records (
  user_id TEXT NOT NULL REFERENCES users(id),
  kind TEXT NOT NULL CHECK (kind IN ('entries', 'blocks', 'meds', 'goals', 'plan', 'settings')),
  id TEXT NOT NULL,
  revision INTEGER NOT NULL CHECK (revision > 0),
  data TEXT, -- NULL is a permanent tombstone, not a missing record
  operation_id TEXT NOT NULL,
  PRIMARY KEY (user_id, kind, id)
);

CREATE TABLE changes (
  cursor INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT NOT NULL REFERENCES users(id),
  kind TEXT NOT NULL,
  id TEXT NOT NULL,
  revision INTEGER NOT NULL,
  data TEXT
);
CREATE INDEX changes_account_cursor ON changes(user_id, cursor);

-- A change and its cursor are committed in the same transaction as the record.
CREATE TRIGGER record_created AFTER INSERT ON records BEGIN
  INSERT INTO changes(user_id, kind, id, revision, data)
  VALUES (NEW.user_id, NEW.kind, NEW.id, NEW.revision, NEW.data);
END;
CREATE TRIGGER record_updated AFTER UPDATE ON records BEGIN
  INSERT INTO changes(user_id, kind, id, revision, data)
  VALUES (NEW.user_id, NEW.kind, NEW.id, NEW.revision, NEW.data);
END;
