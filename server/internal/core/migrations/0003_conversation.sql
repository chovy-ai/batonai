-- +goose Up
CREATE SCHEMA IF NOT EXISTS conversation;

CREATE TABLE conversation.session (
    id TEXT PRIMARY KEY,
    workspace_id TEXT NOT NULL,
    sandbox_id TEXT NOT NULL,
    provider TEXT NOT NULL,
    cwd TEXT NOT NULL,
    model TEXT NOT NULL,
    reasoning_effort TEXT NOT NULL,
    speed TEXT NOT NULL,
    permission_mode TEXT NOT NULL,
    active_native_session_id TEXT NOT NULL,
    last_seq BIGINT NOT NULL,
    report_instance_id TEXT NOT NULL,
    acked_report_seq BIGINT NOT NULL,
    title TEXT NOT NULL,
    title_state TEXT NOT NULL,
    pinned BOOLEAN NOT NULL,
    archived BOOLEAN NOT NULL,
    last_turn_sent_at TIMESTAMPTZ,
    completed_turn_id TEXT NOT NULL,
    completion_seq BIGINT NOT NULL,
    read_completion_seq BIGINT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX conversation_session_workspace_idx ON conversation.session (workspace_id, created_at DESC);
CREATE INDEX conversation_session_sandbox_idx ON conversation.session (sandbox_id);

CREATE TABLE conversation.native_session (
    id TEXT PRIMARY KEY,
    workspace_id TEXT NOT NULL,
    session_id TEXT NOT NULL REFERENCES conversation.session(id) ON DELETE CASCADE,
    provider TEXT NOT NULL,
    home TEXT NOT NULL,
    native_ref TEXT NOT NULL,
    status TEXT NOT NULL,
    reason TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX conversation_native_session_session_idx ON conversation.native_session (session_id, created_at DESC);

CREATE TABLE conversation.turn (
    id TEXT PRIMARY KEY,
    workspace_id TEXT NOT NULL,
    session_id TEXT NOT NULL REFERENCES conversation.session(id) ON DELETE CASCADE,
    seq BIGINT NOT NULL,
    native_session_id TEXT NOT NULL,
    instance_id TEXT NOT NULL,
    status TEXT NOT NULL,
    error_code BIGINT NOT NULL,
    error_msg TEXT NOT NULL,
    interrupt_requested_at TIMESTAMPTZ,
    interrupt_code BIGINT NOT NULL,
    input_tokens BIGINT NOT NULL,
    cached_input_tokens BIGINT NOT NULL,
    output_tokens BIGINT NOT NULL,
    reasoning_tokens BIGINT NOT NULL,
    cost_usd DOUBLE PRECISION NOT NULL,
    context_tokens BIGINT NOT NULL,
    context_limit BIGINT,
    context_model TEXT NOT NULL,
    started_at TIMESTAMPTZ NOT NULL,
    ended_at TIMESTAMPTZ,
    UNIQUE (session_id, seq)
);

CREATE INDEX conversation_turn_session_idx ON conversation.turn (session_id, seq ASC);

CREATE TABLE conversation.turn_item (
    session_id TEXT NOT NULL REFERENCES conversation.session(id) ON DELETE CASCADE,
    item_id TEXT NOT NULL,
    workspace_id TEXT NOT NULL,
    turn_id TEXT NOT NULL REFERENCES conversation.turn(id) ON DELETE CASCADE,
    seq BIGINT NOT NULL,
    kind TEXT NOT NULL,
    status TEXT NOT NULL,
    payload TEXT NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL,
    PRIMARY KEY (session_id, item_id)
);

CREATE INDEX conversation_turn_item_turn_idx ON conversation.turn_item (session_id, turn_id, seq ASC);

CREATE TABLE conversation.event (
    session_id TEXT NOT NULL REFERENCES conversation.session(id) ON DELETE CASCADE,
    seq BIGINT NOT NULL,
    workspace_id TEXT NOT NULL,
    turn_id TEXT REFERENCES conversation.turn(id) ON DELETE CASCADE,
    item_id TEXT NOT NULL,
    type TEXT NOT NULL,
    payload TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL,
    PRIMARY KEY (session_id, seq)
);

CREATE INDEX conversation_event_created_idx ON conversation.event (created_at ASC);

CREATE TABLE conversation.message (
    id TEXT PRIMARY KEY,
    workspace_id TEXT NOT NULL,
    session_id TEXT NOT NULL REFERENCES conversation.session(id) ON DELETE CASCADE,
    turn_id TEXT REFERENCES conversation.turn(id) ON DELETE CASCADE,
    kind TEXT NOT NULL,
    text TEXT NOT NULL,
    steered BOOLEAN NOT NULL,
    submission_id TEXT NOT NULL,
    seq BIGINT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX conversation_message_session_idx ON conversation.message (session_id, seq ASC);

CREATE TABLE conversation.interaction (
    id TEXT PRIMARY KEY,
    workspace_id TEXT NOT NULL,
    session_id TEXT NOT NULL REFERENCES conversation.session(id) ON DELETE CASCADE,
    turn_id TEXT NOT NULL REFERENCES conversation.turn(id) ON DELETE CASCADE,
    item_id TEXT NOT NULL,
    kind TEXT NOT NULL,
    payload TEXT NOT NULL,
    status TEXT NOT NULL,
    detached BOOLEAN NOT NULL,
    answer TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL,
    resolved_at TIMESTAMPTZ
);

CREATE INDEX conversation_interaction_session_idx ON conversation.interaction (session_id, created_at ASC);

CREATE TABLE conversation.session_queue (
    session_id TEXT PRIMARY KEY REFERENCES conversation.session(id) ON DELETE CASCADE,
    workspace_id TEXT NOT NULL,
    revision BIGINT NOT NULL,
    paused BOOLEAN NOT NULL,
    error_code BIGINT NOT NULL,
    error_msg TEXT NOT NULL
);

CREATE TABLE conversation.session_submission (
    id TEXT PRIMARY KEY,
    workspace_id TEXT NOT NULL,
    session_id TEXT NOT NULL REFERENCES conversation.session(id) ON DELETE CASCADE,
    position BIGINT NOT NULL,
    input TEXT NOT NULL,
    context TEXT NOT NULL,
    system BOOLEAN NOT NULL,
    status TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX conversation_submission_session_idx ON conversation.session_submission (session_id, position ASC);

CREATE TABLE conversation.session_background_task (
    session_id TEXT NOT NULL REFERENCES conversation.session(id) ON DELETE CASCADE,
    task_ref TEXT NOT NULL,
    workspace_id TEXT NOT NULL,
    turn_id TEXT NOT NULL REFERENCES conversation.turn(id) ON DELETE CASCADE,
    item_id TEXT NOT NULL,
    description TEXT NOT NULL,
    summary TEXT NOT NULL,
    status TEXT NOT NULL,
    PRIMARY KEY (session_id, task_ref)
);

CREATE TABLE conversation.provider_permission (
    workspace_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    provider TEXT NOT NULL,
    permission_mode TEXT NOT NULL,
    PRIMARY KEY (workspace_id, user_id, provider)
);

-- +goose Down
DROP TABLE IF EXISTS conversation.provider_permission;
DROP TABLE IF EXISTS conversation.session_background_task;
DROP TABLE IF EXISTS conversation.session_submission;
DROP TABLE IF EXISTS conversation.session_queue;
DROP TABLE IF EXISTS conversation.interaction;
DROP TABLE IF EXISTS conversation.message;
DROP TABLE IF EXISTS conversation.event;
DROP TABLE IF EXISTS conversation.turn_item;
DROP TABLE IF EXISTS conversation.turn;
DROP TABLE IF EXISTS conversation.native_session;
DROP TABLE IF EXISTS conversation.session;
DROP SCHEMA IF EXISTS conversation;
