CREATE TABLE agent (
  id                      TEXT PRIMARY KEY,
  name                    TEXT NOT NULL UNIQUE,
  description             TEXT NOT NULL DEFAULT '' CHECK (length(description) <= 255),
  avatar                  TEXT,
  provider                TEXT NOT NULL,
  instructions            TEXT NOT NULL DEFAULT '',
  model                   TEXT,
  reasoning_effort        TEXT,
  service_tier            TEXT,
  permission_mode         TEXT NOT NULL DEFAULT 'default',
  custom_env              TEXT NOT NULL DEFAULT '{}',
  custom_args             TEXT NOT NULL DEFAULT '[]',
  mcp_config              TEXT,
  conversation_starters   TEXT NOT NULL DEFAULT '[]'
    CHECK (json_type(conversation_starters) = 'array' AND json_array_length(conversation_starters) <= 3),
  disabled_runtime_skills TEXT NOT NULL DEFAULT '[]',
  max_concurrent_tasks    INTEGER NOT NULL DEFAULT 6,
  archived_at             INTEGER,
  created_at              INTEGER NOT NULL,
  updated_at              INTEGER NOT NULL
);

CREATE TABLE skill (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL UNIQUE,
  description TEXT NOT NULL DEFAULT '',
  content     TEXT NOT NULL DEFAULT '',
  config      TEXT NOT NULL DEFAULT '{}',
  created_at  INTEGER NOT NULL,
  updated_at  INTEGER NOT NULL
);

CREATE TABLE skill_file (
  id         TEXT PRIMARY KEY,
  skill_id   TEXT NOT NULL REFERENCES skill(id) ON DELETE CASCADE,
  path       TEXT NOT NULL,
  content    TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  UNIQUE (skill_id, path)
);

CREATE TABLE agent_skill (
  agent_id   TEXT NOT NULL REFERENCES agent(id) ON DELETE CASCADE,
  skill_id   TEXT NOT NULL REFERENCES skill(id) ON DELETE CASCADE,
  enabled    INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (agent_id, skill_id)
);
CREATE INDEX agent_skill_skill ON agent_skill (skill_id);

CREATE TABLE agent_session (
  id                   TEXT PRIMARY KEY,
  agent_id             TEXT NOT NULL REFERENCES agent(id),
  session_id           TEXT NOT NULL UNIQUE,
  title                TEXT NOT NULL DEFAULT '',
  archived             INTEGER NOT NULL DEFAULT 0,
  last_message_preview TEXT NOT NULL DEFAULT '',
  created_at           INTEGER NOT NULL,
  list_seq             INTEGER NOT NULL DEFAULT 0,
  updated_at           INTEGER NOT NULL
);
CREATE INDEX agent_session_list     ON agent_session (agent_id, archived, updated_at);
CREATE INDEX agent_session_list_seq ON agent_session (list_seq);

CREATE TABLE agent_session_list_counter (
  id       INTEGER PRIMARY KEY CHECK (id = 1),
  last_seq INTEGER NOT NULL DEFAULT 0
);
INSERT INTO agent_session_list_counter (id) VALUES (1);
