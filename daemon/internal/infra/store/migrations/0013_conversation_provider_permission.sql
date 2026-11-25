CREATE TABLE conversation_provider_permission (
  provider TEXT PRIMARY KEY CHECK (provider IN ('codex', 'claude')),
  permission_mode TEXT NOT NULL CHECK (permission_mode IN ('default', 'auto', 'full_access'))
) STRICT;
