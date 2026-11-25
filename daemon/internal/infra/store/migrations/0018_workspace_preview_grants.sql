CREATE TABLE workspace_preview_grant (
  grant_id TEXT PRIMARY KEY,
  conversation_id TEXT NOT NULL REFERENCES conversation(id) ON DELETE CASCADE,
  root_path TEXT NOT NULL,
  root_identity TEXT NOT NULL,
  file_name TEXT NOT NULL,
  UNIQUE (conversation_id, root_path, file_name)
);
