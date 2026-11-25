CREATE TABLE project (
  id          TEXT PRIMARY KEY,
  title       TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  icon        TEXT NOT NULL DEFAULT '',
  status      TEXT NOT NULL DEFAULT 'active'
    CHECK (status IN ('backlog','planned','active','paused','completed','cancelled')),
  priority    TEXT NOT NULL DEFAULT 'none'
    CHECK (priority IN ('urgent','high','medium','low','none')),
  lead_kind   TEXT CHECK (lead_kind IS NULL OR lead_kind IN ('user','agent')),
  lead_id     TEXT,
  start_at    INTEGER,
  due_at      INTEGER,
  archived_at INTEGER,
  list_seq    INTEGER NOT NULL DEFAULT 0,
  created_at  INTEGER NOT NULL,
  updated_at  INTEGER NOT NULL
);
CREATE INDEX project_list     ON project (archived_at, created_at DESC);
CREATE INDEX project_list_seq ON project (list_seq);

CREATE TABLE project_resource (
  id             TEXT PRIMARY KEY,
  project_id     TEXT NOT NULL REFERENCES project(id) ON DELETE CASCADE,
  kind           TEXT NOT NULL CHECK (kind IN ('local_directory')),
  path           TEXT NOT NULL,
  label          TEXT NOT NULL DEFAULT '',
  execution_mode TEXT NOT NULL DEFAULT 'worktree'
    CHECK (execution_mode IN ('worktree','in_place')),
  position       INTEGER NOT NULL DEFAULT 0,
  created_at     INTEGER NOT NULL,
  updated_at     INTEGER NOT NULL,
  UNIQUE (project_id, path)
);
CREATE INDEX project_resource_project ON project_resource (project_id, position, created_at);

CREATE TABLE project_list_counter (
  id       INTEGER PRIMARY KEY CHECK (id = 1),
  last_seq INTEGER NOT NULL DEFAULT 0
);
INSERT INTO project_list_counter (id) VALUES (1);
