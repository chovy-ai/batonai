CREATE TABLE conversation_compaction (
  conversation_id TEXT NOT NULL REFERENCES conversation(id) ON DELETE CASCADE,
  client_request_id TEXT NOT NULL,
  turn_id TEXT NOT NULL,
  PRIMARY KEY (conversation_id, client_request_id)
) STRICT;
