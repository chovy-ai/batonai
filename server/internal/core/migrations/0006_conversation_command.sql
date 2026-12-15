-- +goose Up
-- Commands for the sandbox's local queue (docs/domains/cloud-agent-design.md 7.1, 7.2). No foreign key to
-- the session: the close command written when a session is deleted must stay to be delivered.
CREATE TABLE conversation.command (
    id TEXT PRIMARY KEY,
    workspace_id TEXT NOT NULL,
    session_id TEXT NOT NULL,
    sandbox_id TEXT NOT NULL,
    seq BIGINT NOT NULL,
    kind TEXT NOT NULL,
    turn_id TEXT NOT NULL,
    native_session_id TEXT NOT NULL,
    payload TEXT NOT NULL,
    status TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL,
    delivered_at TIMESTAMPTZ,
    claimed_at TIMESTAMPTZ,
    UNIQUE (session_id, seq)
);

CREATE INDEX conversation_command_sandbox_idx ON conversation.command (sandbox_id, status, created_at);
CREATE INDEX conversation_command_turn_idx ON conversation.command (turn_id);

-- DEFAULTs only backfill existing rows; inserts always set these columns.
ALTER TABLE conversation.session ADD COLUMN last_command_seq BIGINT NOT NULL DEFAULT 0;
-- A closed conversation cannot continue: its sandbox's persistent disk is gone (vendor instance
-- replaced, or the sandbox deleted).
ALTER TABLE conversation.session ADD COLUMN closed_at TIMESTAMPTZ;
ALTER TABLE conversation.session ADD COLUMN close_reason TEXT NOT NULL DEFAULT '';

-- +goose Down
ALTER TABLE conversation.session DROP COLUMN IF EXISTS close_reason;
ALTER TABLE conversation.session DROP COLUMN IF EXISTS closed_at;
ALTER TABLE conversation.session DROP COLUMN IF EXISTS last_command_seq;
DROP TABLE IF EXISTS conversation.command;
