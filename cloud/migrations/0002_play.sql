-- Deploy the code that reads this schema first, then apply it, then switch billing on. See docs/paid-sync.md.
CREATE TABLE play_purchases (
  token TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  product TEXT NOT NULL,
  expires INTEGER NOT NULL,
  checked INTEGER NOT NULL, -- when Google last told its state
  acknowledged INTEGER NOT NULL,
  tried INTEGER NOT NULL DEFAULT 0, -- when Google last answered, also without knowing it
  final INTEGER NOT NULL DEFAULT 0 -- ended for good: a hold or a pause isn't
);
CREATE INDEX purchases_account ON play_purchases(user_id, checked);
-- Each check asks Google, so one account can't ask without end.
CREATE TABLE verify_attempts (
  user_id TEXT PRIMARY KEY REFERENCES users(id),
  since INTEGER NOT NULL,
  count INTEGER NOT NULL
);
CREATE TABLE launch_slots (
  user_id TEXT PRIMARY KEY REFERENCES users(id),
  reserved_until INTEGER NOT NULL,
  purchased INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX launch_availability ON launch_slots(purchased, reserved_until);

-- Access given without a purchase, such as to people who synced before it was paid.
CREATE TABLE cloud_grants (
  user_id TEXT PRIMARY KEY REFERENCES users(id),
  plan TEXT NOT NULL CHECK (plan IN ('lifetime', 'premium'))
);

-- Only the newest change of a record is ever sent, so older ones are dropped when a newer one arrives.
-- Its data stays: an older server version still reads it, and an empty one means a deletion.
CREATE INDEX changes_record ON changes(user_id, kind, id, cursor);
CREATE TRIGGER compact_changes AFTER INSERT ON changes BEGIN
  DELETE FROM changes WHERE user_id = NEW.user_id AND kind = NEW.kind AND id = NEW.id AND cursor < NEW.cursor;
END;

-- Photos that no current day uses, since when. A few days later their storage is given back.
CREATE TABLE photo_unused (
  user_id TEXT NOT NULL REFERENCES users(id),
  id TEXT NOT NULL,
  since INTEGER NOT NULL,
  deleting INTEGER NOT NULL DEFAULT 0, -- when its file started to be deleted
  PRIMARY KEY (user_id, id)
);
CREATE INDEX photo_unused_age ON photo_unused(user_id, since);
CREATE TRIGGER photos_used AFTER INSERT ON records WHEN NEW.kind = 'entries' BEGIN
  DELETE FROM photo_unused WHERE user_id = NEW.user_id AND id IN (SELECT value FROM json_each(NEW.data, '$.photos'));
END;
CREATE TRIGGER photos_changed AFTER UPDATE ON records WHEN NEW.kind = 'entries' BEGIN
  INSERT INTO photo_unused(user_id, id, since) SELECT NEW.user_id, value, unixepoch() FROM json_each(OLD.data, '$.photos') WHERE true
    ON CONFLICT(user_id, id) DO UPDATE SET since = excluded.since;
  DELETE FROM photo_unused WHERE user_id = NEW.user_id AND id IN (SELECT value FROM json_each(NEW.data, '$.photos'));
END;
-- Uploads from before this migration are looked at once. Those in use are kept.
INSERT INTO photo_unused(user_id, id, since) SELECT user_id, id, unixepoch() FROM photo_uploads;
