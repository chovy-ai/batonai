ALTER TABLE conversation ADD COLUMN project_id TEXT;

CREATE TABLE conversation_import (
  provider TEXT NOT NULL,
  source_native_id TEXT NOT NULL,
  conversation_id TEXT NOT NULL REFERENCES conversation(id) ON DELETE CASCADE,
  PRIMARY KEY (provider, source_native_id)
) STRICT;
