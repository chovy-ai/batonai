CREATE TABLE conversation (
  id                     TEXT PRIMARY KEY,
  kind                   TEXT NOT NULL CHECK (kind IN ('main','fork','side')),
  source_conversation_id TEXT REFERENCES conversation(id),
  source_turn_id         TEXT,
  provider               TEXT NOT NULL,
  native_ref             TEXT,
  session_id             TEXT,
  cwd                    TEXT NOT NULL,
  model                  TEXT,
  reasoning_effort       TEXT,
  service_tier           TEXT,
  permission_mode        TEXT NOT NULL,
  title                  TEXT NOT NULL DEFAULT '',
  pinned                 INTEGER NOT NULL DEFAULT 0,
  archived               INTEGER NOT NULL DEFAULT 0,
  create_status          TEXT NOT NULL CHECK (create_status IN ('creating','ready','failed')),
  create_error_code      INTEGER,
  create_error_msg       TEXT,
  side_instructions      TEXT,
  active_turn_id         TEXT,
  last_seq               INTEGER NOT NULL DEFAULT 0,
  queue_revision         INTEGER NOT NULL DEFAULT 0,
  queue_paused           INTEGER NOT NULL DEFAULT 0,
  queue_error_code       INTEGER,
  queue_error_msg        TEXT,
  list_seq               INTEGER NOT NULL DEFAULT 0,
  last_message_preview   TEXT NOT NULL DEFAULT '',
  queue_count            INTEGER NOT NULL DEFAULT 0,
  pending_interactions   INTEGER NOT NULL DEFAULT 0,
  created_at             INTEGER NOT NULL,
  updated_at             INTEGER NOT NULL
);
CREATE INDEX conversation_list     ON conversation (kind, archived, pinned, updated_at);
CREATE INDEX conversation_list_seq ON conversation (list_seq);
CREATE INDEX conversation_source   ON conversation (source_conversation_id, kind);

CREATE TABLE turn (
  id                  TEXT PRIMARY KEY,
  conversation_id     TEXT NOT NULL REFERENCES conversation(id) ON DELETE CASCADE,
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
  UNIQUE (conversation_id, seq)
);

CREATE TABLE message (
  id              TEXT PRIMARY KEY,
  conversation_id TEXT NOT NULL REFERENCES conversation(id) ON DELETE CASCADE,
  turn_id         TEXT NOT NULL REFERENCES turn(id) ON DELETE CASCADE,
  role            TEXT NOT NULL CHECK (role IN ('user','assistant')),
  text            TEXT NOT NULL,
  paths           TEXT NOT NULL DEFAULT '[]',
  steered         INTEGER NOT NULL DEFAULT 0,
  created_at      INTEGER NOT NULL
);
CREATE INDEX message_turn ON message (conversation_id, turn_id);

CREATE TABLE event (
  conversation_id TEXT NOT NULL REFERENCES conversation(id) ON DELETE CASCADE,
  seq             INTEGER NOT NULL,
  turn_id         TEXT REFERENCES turn(id) ON DELETE CASCADE,
  turn_seq        INTEGER,
  item_id         TEXT,
  type            TEXT NOT NULL,
  final           INTEGER NOT NULL DEFAULT 0,
  payload         TEXT NOT NULL,
  created_at      INTEGER NOT NULL,
  PRIMARY KEY (conversation_id, seq)
);
CREATE INDEX event_item  ON event (conversation_id, item_id, seq) WHERE item_id IS NOT NULL;
CREATE INDEX event_final ON event (conversation_id, turn_id, seq) WHERE final = 1;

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
  conversation_id TEXT NOT NULL REFERENCES conversation(id) ON DELETE CASCADE,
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
CREATE INDEX interaction_open ON interaction (conversation_id, status);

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
CREATE INDEX submission_queue ON submission (conversation_id, position);

CREATE TABLE conversation_list_counter (
  id       INTEGER PRIMARY KEY CHECK (id = 1),
  last_seq INTEGER NOT NULL DEFAULT 0
);
INSERT INTO conversation_list_counter (id) VALUES (1);
