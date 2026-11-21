-- Replace the unreleased conversation storage with the session schema.
DROP TABLE event;
DROP TABLE message_file;
DROP TABLE interaction;
DROP TABLE message;
DROP TABLE submission;
DROP TABLE turn;
DROP TABLE conversation;
DELETE FROM file_ref WHERE owner_kind = 'agentconversation';
UPDATE conversation_list_counter SET last_seq = 0;

CREATE TABLE session (
  id                   TEXT PRIMARY KEY,
  owner_kind           TEXT NOT NULL,
  owner_id             TEXT NOT NULL,
  source_session_id    TEXT REFERENCES session(id),
  source_turn_id       TEXT,
  provider             TEXT NOT NULL,
  native_ref           TEXT,
  handle               TEXT,
  cwd                  TEXT NOT NULL,
  model                TEXT,
  reasoning_effort     TEXT,
  service_tier         TEXT,
  permission_mode      TEXT NOT NULL,
  instructions         TEXT,
  create_status        TEXT NOT NULL CHECK (create_status IN ('creating','ready','failed')),
  create_error_code    INTEGER,
  create_error_msg     TEXT,
  active_turn_id       TEXT,
  last_seq             INTEGER NOT NULL DEFAULT 0,
  pending_interactions INTEGER NOT NULL DEFAULT 0,
  created_at           INTEGER NOT NULL,
  updated_at           INTEGER NOT NULL
);

CREATE TABLE conversation (
  id                   TEXT PRIMARY KEY,
  session_id           TEXT NOT NULL,
  kind                 TEXT NOT NULL CHECK (kind IN ('main','fork','side')),
  title                TEXT NOT NULL DEFAULT '',
  pinned               INTEGER NOT NULL DEFAULT 0,
  archived             INTEGER NOT NULL DEFAULT 0,
  queue_revision       INTEGER NOT NULL DEFAULT 0,
  queue_paused         INTEGER NOT NULL DEFAULT 0,
  queue_error_code     INTEGER,
  queue_error_msg      TEXT,
  queue_count          INTEGER NOT NULL DEFAULT 0,
  list_seq             INTEGER NOT NULL DEFAULT 0,
  last_message_preview TEXT NOT NULL DEFAULT '',
  created_at           INTEGER NOT NULL,
  updated_at           INTEGER NOT NULL
);

CREATE TABLE turn (
  id                  TEXT PRIMARY KEY,
  session_id     TEXT NOT NULL REFERENCES session(id) ON DELETE CASCADE,
  seq                 INTEGER NOT NULL,
  native_turn_ref     TEXT,
  status              TEXT NOT NULL CHECK (status IN ('running','completed','interrupted','failed')),
  error_code          INTEGER,
  error_msg           TEXT,
  input_tokens        INTEGER,
  cached_input_tokens INTEGER,
  output_tokens       INTEGER,
  reasoning_tokens    INTEGER,
  cost_usd            REAL,
  last_turn_seq       INTEGER NOT NULL DEFAULT 0,
  interrupt_requested_at INTEGER,
  started_at          INTEGER NOT NULL,
  ended_at            INTEGER,
  UNIQUE (session_id, seq)
);

CREATE TABLE message (
  id              TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES session(id) ON DELETE CASCADE,
  turn_id         TEXT NOT NULL REFERENCES turn(id) ON DELETE CASCADE,
  role            TEXT NOT NULL CHECK (role IN ('user','assistant')),
  text            TEXT NOT NULL,
  paths           TEXT NOT NULL DEFAULT '[]',
  steered         INTEGER NOT NULL DEFAULT 0,
  submission_id   TEXT NOT NULL DEFAULT '',
  created_at      INTEGER NOT NULL
);

CREATE TABLE event (
  session_id TEXT NOT NULL REFERENCES session(id) ON DELETE CASCADE,
  seq             INTEGER NOT NULL,
  turn_id         TEXT REFERENCES turn(id) ON DELETE CASCADE,
  turn_seq        INTEGER,
  item_id         TEXT,
  type            TEXT NOT NULL,
  final           INTEGER NOT NULL DEFAULT 0,
  payload         TEXT NOT NULL,
  created_at      INTEGER NOT NULL,
  PRIMARY KEY (session_id, seq)
);

CREATE TABLE message_file (
  message_id TEXT NOT NULL REFERENCES message(id) ON DELETE CASCADE,
  file_id    TEXT NOT NULL,
  name       TEXT NOT NULL,
  mime_type  TEXT NOT NULL,
  size       INTEGER NOT NULL,
  position   INTEGER NOT NULL,
  PRIMARY KEY (message_id, file_id)
);

CREATE TABLE interaction (
  id              TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES session(id) ON DELETE CASCADE,
  turn_id         TEXT NOT NULL REFERENCES turn(id) ON DELETE CASCADE,
  item_id         TEXT,
  kind            TEXT NOT NULL CHECK (kind IN ('approval','question')),
  payload         TEXT NOT NULL,
  status          TEXT NOT NULL CHECK (status IN ('pending','approved','declined','answered','cancelled')),
  detached        INTEGER NOT NULL DEFAULT 0,
  answer          TEXT,
  resume_turn_id  TEXT,
  created_at      INTEGER NOT NULL,
  resolved_at     INTEGER
);

CREATE TABLE submission (
  id                           TEXT PRIMARY KEY,
  conversation_id              TEXT NOT NULL REFERENCES conversation(id) ON DELETE CASCADE,
  position                     INTEGER NOT NULL,
  item                         TEXT NOT NULL,
  status                       TEXT NOT NULL CHECK (status IN ('queued','attached','removed')),
  message_id                   TEXT,
  reserved_for_conversation_id TEXT REFERENCES conversation(id) ON DELETE SET NULL,
  created_at                   INTEGER NOT NULL
);

CREATE INDEX session_owner  ON session (owner_kind, owner_id);
CREATE INDEX session_source ON session (source_session_id);
CREATE UNIQUE INDEX conversation_session  ON conversation (session_id);
CREATE INDEX        conversation_list     ON conversation (kind, archived, pinned, updated_at);
CREATE INDEX        conversation_list_seq ON conversation (list_seq);
CREATE INDEX message_turn ON message (session_id, turn_id);
CREATE INDEX event_item  ON event (session_id, item_id, seq) WHERE item_id IS NOT NULL;
CREATE INDEX event_final ON event (session_id, turn_id, seq) WHERE final = 1;
CREATE INDEX interaction_open ON interaction (session_id, status);
CREATE INDEX submission_queue ON submission (conversation_id, position);
