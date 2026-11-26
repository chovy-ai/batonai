-- 0027_im.sql (owner: modules/im)

CREATE TABLE im_bot (
  id                 TEXT PRIMARY KEY,
  agent_id           TEXT NOT NULL,
  platform           TEXT NOT NULL CHECK (platform IN ('feishu', 'scripted')),
  name               TEXT NOT NULL,
  enabled            INTEGER NOT NULL DEFAULT 0 CHECK (enabled IN (0, 1)),
  app_key            TEXT NOT NULL DEFAULT '',
  bot_external_id    TEXT NOT NULL DEFAULT '',
  credentials_enc    BLOB NOT NULL,
  default_cwd        TEXT NOT NULL DEFAULT '',
  group_trigger_mode TEXT NOT NULL DEFAULT 'mention_only'
    CHECK (group_trigger_mode IN ('mention_only', 'all')),
  created_at         INTEGER NOT NULL,
  updated_at         INTEGER NOT NULL
);
CREATE UNIQUE INDEX im_bot_enabled_agent_platform
  ON im_bot (agent_id, platform)
  WHERE enabled = 1;
CREATE UNIQUE INDEX im_bot_enabled_app_key
  ON im_bot (platform, app_key)
  WHERE enabled = 1 AND app_key <> '';
CREATE INDEX im_bot_agent ON im_bot (agent_id);

CREATE TABLE im_binding (
  id            TEXT PRIMARY KEY,
  bot_id        TEXT NOT NULL REFERENCES im_bot(id) ON DELETE CASCADE,
  chat_type     TEXT NOT NULL CHECK (chat_type IN ('p2p', 'group')),
  binding_key   TEXT NOT NULL,
  chat_id       TEXT NOT NULL,
  session_id    TEXT NOT NULL,
  delivered_seq INTEGER NOT NULL DEFAULT 0,
  archived_at   INTEGER,
  created_at    INTEGER NOT NULL,
  updated_at    INTEGER NOT NULL
);
CREATE UNIQUE INDEX im_binding_active_route
  ON im_binding (bot_id, binding_key)
  WHERE archived_at IS NULL;
CREATE UNIQUE INDEX im_binding_session ON im_binding (session_id);

CREATE TABLE im_inbound_dedup (
  bot_id              TEXT NOT NULL REFERENCES im_bot(id) ON DELETE CASCADE,
  external_message_id TEXT NOT NULL,
  claim_token         TEXT NOT NULL,
  received_at         INTEGER NOT NULL,
  processed_at        INTEGER,
  PRIMARY KEY (bot_id, external_message_id)
);
CREATE INDEX im_inbound_dedup_received ON im_inbound_dedup (received_at);

CREATE TABLE im_pending_message (
  id           TEXT PRIMARY KEY,
  binding_id   TEXT NOT NULL REFERENCES im_binding(id) ON DELETE CASCADE,
  payload_json TEXT NOT NULL,
  created_at   INTEGER NOT NULL
);
CREATE INDEX im_pending_message_binding ON im_pending_message (binding_id, created_at, id);

CREATE TABLE im_turn_delivery (
  turn_id            TEXT PRIMARY KEY,
  binding_id         TEXT NOT NULL REFERENCES im_binding(id) ON DELETE CASCADE,
  trigger_message_id TEXT NOT NULL DEFAULT '',
  trigger_thread_id  TEXT NOT NULL DEFAULT '',
  trigger_sender_id  TEXT NOT NULL DEFAULT '',
  reply_message_ref  TEXT NOT NULL DEFAULT '',
  phase              TEXT NOT NULL DEFAULT 'pending'
    CHECK (phase IN ('pending', 'streaming', 'settled')),
  created_at         INTEGER NOT NULL,
  updated_at         INTEGER NOT NULL
);
CREATE INDEX im_turn_delivery_binding ON im_turn_delivery (binding_id, created_at);

CREATE TABLE im_interaction_msg (
  interaction_id       TEXT PRIMARY KEY,
  binding_id           TEXT NOT NULL REFERENCES im_binding(id) ON DELETE CASCADE,
  external_message_ref TEXT NOT NULL,
  resolved_at          INTEGER,
  created_at           INTEGER NOT NULL
);
CREATE INDEX im_interaction_msg_binding
  ON im_interaction_msg (binding_id)
  WHERE resolved_at IS NULL;
