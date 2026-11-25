CREATE TABLE file (
  id         TEXT PRIMARY KEY,
  sha256     TEXT NOT NULL UNIQUE,
  path       TEXT NOT NULL,
  name       TEXT NOT NULL,
  mime_type  TEXT NOT NULL,
  size       INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE TABLE file_ref (
  file_id    TEXT NOT NULL REFERENCES file(id) ON DELETE CASCADE,
  owner_kind TEXT NOT NULL,
  owner_id   TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (file_id, owner_kind, owner_id)
);
CREATE INDEX file_ref_owner ON file_ref (owner_kind, owner_id);
