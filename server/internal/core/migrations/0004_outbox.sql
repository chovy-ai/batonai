-- +goose Up
CREATE SCHEMA IF NOT EXISTS outbox;

CREATE TABLE outbox.event (
    id TEXT PRIMARY KEY,
    topic TEXT NOT NULL,
    dedup_key TEXT,
    payload BYTEA NOT NULL,
    attempts INTEGER NOT NULL,
    last_error TEXT NOT NULL DEFAULT '',
    available_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL,
    delivered_at TIMESTAMPTZ,
    failed_at TIMESTAMPTZ,
    UNIQUE (topic, dedup_key)
);

CREATE INDEX outbox_event_available_idx ON outbox.event (available_at ASC, created_at ASC);

-- +goose Down
DROP TABLE IF EXISTS outbox.event;
DROP SCHEMA IF EXISTS outbox;
