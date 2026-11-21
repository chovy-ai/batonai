-- Build the new foreign-key graph before removing the old one.

CREATE TABLE session_new (
  id                   TEXT PRIMARY KEY,
  owner_kind           TEXT NOT NULL,
  owner_id             TEXT NOT NULL,
  source_session_id    TEXT REFERENCES session_new(id),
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

CREATE TABLE conversation_new (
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

CREATE TABLE turn_new (
  id                  TEXT PRIMARY KEY,
  session_id     TEXT NOT NULL REFERENCES session_new(id) ON DELETE CASCADE,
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

CREATE TABLE message_new (
  id              TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES session_new(id) ON DELETE CASCADE,
  turn_id         TEXT NOT NULL REFERENCES turn_new(id) ON DELETE CASCADE,
  role            TEXT NOT NULL CHECK (role IN ('user','assistant')),
  text            TEXT NOT NULL,
  paths           TEXT NOT NULL DEFAULT '[]',
  steered         INTEGER NOT NULL DEFAULT 0,
  submission_id   TEXT NOT NULL DEFAULT '',
  created_at      INTEGER NOT NULL
);

CREATE TABLE event_new (
  session_id TEXT NOT NULL REFERENCES session_new(id) ON DELETE CASCADE,
  seq             INTEGER NOT NULL,
  turn_id         TEXT REFERENCES turn_new(id) ON DELETE CASCADE,
  turn_seq        INTEGER,
  item_id         TEXT,
  type            TEXT NOT NULL,
  final           INTEGER NOT NULL DEFAULT 0,
  payload         TEXT NOT NULL,
  created_at      INTEGER NOT NULL,
  PRIMARY KEY (session_id, seq)
);

CREATE TABLE message_file_new (
  message_id TEXT NOT NULL REFERENCES message_new(id) ON DELETE CASCADE,
  file_id    TEXT NOT NULL,
  name       TEXT NOT NULL,
  mime_type  TEXT NOT NULL,
  size       INTEGER NOT NULL,
  position   INTEGER NOT NULL,
  PRIMARY KEY (message_id, file_id)
);

CREATE TABLE interaction_new (
  id              TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES session_new(id) ON DELETE CASCADE,
  turn_id         TEXT NOT NULL REFERENCES turn_new(id) ON DELETE CASCADE,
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

CREATE TABLE submission_new (
  id                           TEXT PRIMARY KEY,
  conversation_id              TEXT NOT NULL REFERENCES conversation_new(id) ON DELETE CASCADE,
  position                     INTEGER NOT NULL,
  item                         TEXT NOT NULL,
  status                       TEXT NOT NULL CHECK (status IN ('queued','attached','removed')),
  message_id                   TEXT,
  reserved_for_conversation_id TEXT REFERENCES conversation_new(id) ON DELETE SET NULL,
  created_at                   INTEGER NOT NULL
);

INSERT INTO session_new
SELECT id, 'agentconversation', id, source_conversation_id, source_turn_id,
       provider, native_ref, session_id, cwd, model, reasoning_effort, service_tier,
       permission_mode, side_instructions, create_status, create_error_code, create_error_msg,
       active_turn_id, last_seq, pending_interactions, created_at, updated_at
FROM conversation;

INSERT INTO conversation_new
SELECT id, id, kind, title, pinned, archived, queue_revision, queue_paused,
       CASE queue_error_code
         WHEN 201031 THEN 202012
         WHEN 201032 THEN 202013
         WHEN 201041 THEN 202014
         ELSE queue_error_code END,
       CASE queue_error_code
         WHEN 201031 THEN 'concurrent agent turn limit reached'
         WHEN 201032 THEN 'turn was interrupted'
         WHEN 201041 THEN 'daemon restarted'
         ELSE queue_error_msg END,
       queue_count, list_seq, last_message_preview, created_at, updated_at
FROM conversation;

INSERT INTO turn_new
SELECT id, conversation_id, seq, native_turn_ref, status,
       CASE error_code
         WHEN 201031 THEN 202012
         WHEN 201032 THEN 202013
         WHEN 201041 THEN 202014
         ELSE error_code END,
       CASE error_code
         WHEN 201031 THEN 'concurrent agent turn limit reached'
         WHEN 201032 THEN 'turn was interrupted'
         WHEN 201041 THEN 'daemon restarted'
         ELSE error_msg END,
       input_tokens, cached_input_tokens, output_tokens, reasoning_tokens, cost_usd,
       last_turn_seq, interrupt_requested_at, started_at, ended_at
FROM turn;

INSERT INTO message_new
SELECT message.id, message.conversation_id, message.turn_id, message.role, message.text, message.paths,
       message.steered, COALESCE(submission.id, ''), message.created_at
FROM message LEFT JOIN submission ON submission.message_id = message.id;

INSERT INTO event_new SELECT * FROM event;

UPDATE event_new
SET payload = json_set(payload,
    '$.reason.code', CASE json_extract(payload, '$.reason.code')
         WHEN 201031 THEN 202012
         WHEN 201032 THEN 202013
         WHEN 201041 THEN 202014
         ELSE json_extract(payload, '$.reason.code') END,
    '$.reason.msg', CASE json_extract(payload, '$.reason.code')
         WHEN 201031 THEN 'concurrent agent turn limit reached'
         WHEN 201032 THEN 'turn was interrupted'
         WHEN 201041 THEN 'daemon restarted'
         ELSE json_extract(payload, '$.reason.msg') END)
WHERE type IN ('turn.completed', 'queue.updated')
  AND json_extract(payload, '$.reason.code') IN (201031, 201032, 201041);

INSERT INTO message_file_new SELECT * FROM message_file;
INSERT INTO interaction_new SELECT * FROM interaction;
INSERT INTO submission_new SELECT * FROM submission;

DROP TABLE event;
DROP TABLE message_file;
DROP TABLE interaction;
DROP TABLE message;
DROP TABLE submission;
DROP TABLE turn;
DROP TABLE conversation;

ALTER TABLE session_new RENAME TO session;
ALTER TABLE conversation_new RENAME TO conversation;
ALTER TABLE turn_new RENAME TO turn;
ALTER TABLE message_new RENAME TO message;
ALTER TABLE event_new RENAME TO event;
ALTER TABLE message_file_new RENAME TO message_file;
ALTER TABLE interaction_new RENAME TO interaction;
ALTER TABLE submission_new RENAME TO submission;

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

-- Preserve conversation references as well as the new session references.
INSERT OR IGNORE INTO file_ref (file_id, owner_kind, owner_id, created_at)
SELECT message_file.file_id, 'session', message.session_id, message.created_at
FROM message_file JOIN message ON message.id = message_file.message_id;

INSERT OR IGNORE INTO file_ref (file_id, owner_kind, owner_id, created_at)
SELECT json_extract(payload, '$.file_id'), 'session', session_id, created_at
FROM event
WHERE type IN ('item.started', 'item.updated', 'item.completed')
  AND json_extract(payload, '$.kind') = 'image'
  AND NULLIF(json_extract(payload, '$.file_id'), '') IS NOT NULL;
