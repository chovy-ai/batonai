CREATE TABLE issue_status (
  key         TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  category    TEXT NOT NULL CHECK (category IN ('unstarted','started','done','closed')),
  color       TEXT NOT NULL,
  icon        TEXT NOT NULL DEFAULT '',
  is_system   INTEGER NOT NULL DEFAULT 0,
  position    REAL NOT NULL,
  archived_at INTEGER,
  created_at  INTEGER NOT NULL,
  updated_at  INTEGER NOT NULL
);

INSERT INTO issue_status (key, name, description, category, color, icon, is_system, position, created_at, updated_at) VALUES
  ('backlog',     'Backlog',     'Parked work; does not auto-trigger agents', 'unstarted', '#71717a', 'circle-dashed', 1, 1000, 0, 0),
  ('todo',        'Todo',        'Ready to start',                            'unstarted', '#a1a1aa', 'circle',        1, 2000, 0, 0),
  ('in_progress', 'In Progress', 'Actively being worked on',                  'started',   '#f59e0b', 'loader',        1, 3000, 0, 0),
  ('in_review',   'In Review',   'Awaiting human review',                     'started',   '#3b82f6', 'eye',           1, 4000, 0, 0),
  ('blocked',     'Blocked',     'Blocked and needs attention',               'started',   '#ef4444', 'octagon-alert', 1, 5000, 0, 0),
  ('done',        'Done',        'Completed',                                 'done',      '#22c55e', 'circle-check',  1, 6000, 0, 0),
  ('cancelled',   'Cancelled',   'Closed without completion',                 'closed',    '#71717a', 'circle-x',      1, 7000, 0, 0);

CREATE TABLE issue (
  id                   TEXT PRIMARY KEY,
  number               INTEGER NOT NULL UNIQUE,
  project_id           TEXT,
  parent_issue_id      TEXT REFERENCES issue(id) ON DELETE SET NULL,
  title                TEXT NOT NULL,
  description          TEXT NOT NULL DEFAULT '',
  paths                TEXT NOT NULL DEFAULT '[]',
  status               TEXT NOT NULL DEFAULT 'todo' REFERENCES issue_status(key),
  priority             TEXT NOT NULL DEFAULT 'none'
    CHECK (priority IN ('urgent','high','medium','low','none')),
  position             REAL NOT NULL DEFAULT 0,
  cwd                  TEXT NOT NULL DEFAULT '',
  assignee_kind        TEXT CHECK (assignee_kind IS NULL OR assignee_kind IN ('user','agent')),
  assignee_id          TEXT,
  creator_kind         TEXT NOT NULL CHECK (creator_kind IN ('user','agent','system')),
  creator_id           TEXT NOT NULL DEFAULT '',
  active_task_id       TEXT,
  pending_interactions INTEGER NOT NULL DEFAULT 0,
  worktree_path        TEXT NOT NULL DEFAULT '',
  branch_name          TEXT NOT NULL DEFAULT '',
  start_at             INTEGER,
  due_at               INTEGER,
  archived_at          INTEGER,
  revision             INTEGER NOT NULL DEFAULT 1,
  status_revision      INTEGER NOT NULL DEFAULT 1,
  list_seq             INTEGER NOT NULL DEFAULT 0,
  last_activity_at     INTEGER NOT NULL,
  created_at           INTEGER NOT NULL,
  updated_at           INTEGER NOT NULL
);
CREATE INDEX issue_board_project ON issue (project_id, archived_at, status, position);
CREATE INDEX issue_board_all     ON issue (archived_at, status, position);
CREATE INDEX issue_parent        ON issue (parent_issue_id) WHERE parent_issue_id IS NOT NULL;
CREATE INDEX issue_assignee      ON issue (assignee_kind, assignee_id) WHERE assignee_id IS NOT NULL;
CREATE INDEX issue_list_seq      ON issue (list_seq);

CREATE TABLE issue_counter (
  id            INTEGER PRIMARY KEY CHECK (id = 1),
  next_number   INTEGER NOT NULL DEFAULT 1,
  last_list_seq INTEGER NOT NULL DEFAULT 0
);
INSERT INTO issue_counter (id) VALUES (1);

CREATE TABLE issue_file (
  issue_id   TEXT NOT NULL REFERENCES issue(id) ON DELETE CASCADE,
  file_id    TEXT NOT NULL,
  name       TEXT NOT NULL,
  mime_type  TEXT NOT NULL,
  size       INTEGER NOT NULL,
  position   INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (issue_id, file_id)
);
CREATE INDEX issue_file_order ON issue_file (issue_id, position, created_at);

CREATE TABLE issue_task (
  id                    TEXT PRIMARY KEY,
  issue_id              TEXT NOT NULL REFERENCES issue(id) ON DELETE CASCADE,
  agent_id              TEXT NOT NULL,
  session_id            TEXT,
  turn_id               TEXT,
  start_seq             INTEGER NOT NULL DEFAULT 0,
  status                TEXT NOT NULL
    CHECK (status IN ('queued','preparing','running','completed','failed','cancelled')),
  trigger_kind          TEXT NOT NULL
    CHECK (trigger_kind IN ('assign','status','comment','manual','rerun')),
  trigger_comment_id    TEXT,
  coalesced_comment_ids TEXT NOT NULL DEFAULT '[]',
  force_fresh_session   INTEGER NOT NULL DEFAULT 0,
  status_owned_revision INTEGER NOT NULL DEFAULT 0,
  cwd                   TEXT NOT NULL DEFAULT '',
  worktree_path         TEXT NOT NULL DEFAULT '',
  branch_name           TEXT NOT NULL DEFAULT '',
  prompt_snapshot       TEXT NOT NULL DEFAULT '',
  result_summary        TEXT NOT NULL DEFAULT '',
  error_code            INTEGER,
  error_msg             TEXT,
  queued_at             INTEGER NOT NULL,
  started_at            INTEGER,
  ended_at              INTEGER
);
CREATE UNIQUE INDEX issue_task_pending_unique
  ON issue_task (issue_id, agent_id)
  WHERE status = 'queued';
CREATE UNIQUE INDEX issue_task_active_unique
  ON issue_task (issue_id)
  WHERE status IN ('preparing', 'running');
CREATE INDEX issue_task_by_issue        ON issue_task (issue_id, queued_at DESC);
CREATE INDEX issue_task_active_by_issue ON issue_task (issue_id, status) WHERE status IN ('queued','preparing','running');
CREATE INDEX issue_task_queue           ON issue_task (status, queued_at ASC);
CREATE INDEX issue_task_by_agent        ON issue_task (agent_id, status, queued_at ASC);
CREATE INDEX issue_task_by_session      ON issue_task (session_id) WHERE session_id IS NOT NULL;
CREATE INDEX issue_task_by_turn         ON issue_task (turn_id) WHERE turn_id IS NOT NULL;

CREATE TABLE issue_comment (
  id             TEXT PRIMARY KEY,
  issue_id       TEXT NOT NULL REFERENCES issue(id) ON DELETE CASCADE,
  parent_id      TEXT REFERENCES issue_comment(id) ON DELETE SET NULL,
  author_kind    TEXT NOT NULL CHECK (author_kind IN ('user','agent','system')),
  author_id      TEXT NOT NULL DEFAULT '',
  source_task_id TEXT,
  content        TEXT NOT NULL,
  paths          TEXT NOT NULL DEFAULT '[]',
  resolved_at    INTEGER,
  deleted_at     INTEGER,
  revision       INTEGER NOT NULL DEFAULT 1,
  created_at     INTEGER NOT NULL,
  updated_at     INTEGER NOT NULL
);
CREATE INDEX issue_comment_by_issue ON issue_comment (issue_id, created_at ASC);

CREATE TABLE issue_comment_file (
  comment_id TEXT NOT NULL REFERENCES issue_comment(id) ON DELETE CASCADE,
  file_id    TEXT NOT NULL,
  name       TEXT NOT NULL,
  mime_type  TEXT NOT NULL,
  size       INTEGER NOT NULL,
  position   INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (comment_id, file_id)
);
CREATE INDEX issue_comment_file_order ON issue_comment_file (comment_id, position, created_at);

CREATE TABLE issue_activity (
  id         TEXT PRIMARY KEY,
  issue_id   TEXT NOT NULL REFERENCES issue(id) ON DELETE CASCADE,
  actor_kind TEXT NOT NULL CHECK (actor_kind IN ('user','agent','system')),
  actor_id   TEXT NOT NULL DEFAULT '',
  action     TEXT NOT NULL,
  details    TEXT NOT NULL DEFAULT '{}',
  created_at INTEGER NOT NULL
);
CREATE INDEX issue_activity_by_issue ON issue_activity (issue_id, created_at ASC);

CREATE TABLE issue_label (
  id          TEXT PRIMARY KEY,
  project_id  TEXT,
  name        TEXT NOT NULL,
  color       TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  created_at  INTEGER NOT NULL,
  updated_at  INTEGER NOT NULL
);
CREATE UNIQUE INDEX issue_label_global_name  ON issue_label (name) WHERE project_id IS NULL;
CREATE UNIQUE INDEX issue_label_project_name ON issue_label (project_id, name) WHERE project_id IS NOT NULL;

CREATE TABLE issue_to_label (
  issue_id TEXT NOT NULL REFERENCES issue(id) ON DELETE CASCADE,
  label_id TEXT NOT NULL REFERENCES issue_label(id) ON DELETE CASCADE,
  PRIMARY KEY (issue_id, label_id)
);
CREATE INDEX issue_to_label_by_label ON issue_to_label (label_id);
