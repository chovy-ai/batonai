-- Child sessions (9.3.27): provider subagents and BatonAI delegations.
-- source_session_id and source_turn_id were never written; fork lineage lives on conversation.
DROP INDEX session_source;
ALTER TABLE session DROP COLUMN source_session_id;
ALTER TABLE session DROP COLUMN source_turn_id;

ALTER TABLE session ADD COLUMN kind TEXT NOT NULL DEFAULT 'main'
  CHECK (kind IN ('main', 'subagent', 'delegation'));
ALTER TABLE session ADD COLUMN parent_session_id TEXT REFERENCES session(id) ON DELETE CASCADE;
ALTER TABLE session ADD COLUMN parent_item_id TEXT;
ALTER TABLE session ADD COLUMN running_delegations INTEGER NOT NULL DEFAULT 0;
CREATE INDEX session_parent ON session (parent_session_id) WHERE parent_session_id IS NOT NULL;

ALTER TABLE turn ADD COLUMN interrupt_code INTEGER;
ALTER TABLE message ADD COLUMN kind TEXT NOT NULL DEFAULT '';
