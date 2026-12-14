-- +goose Up
CREATE SCHEMA IF NOT EXISTS sandbox;

CREATE TABLE sandbox.sandbox (
    id TEXT PRIMARY KEY,
    workspace_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    kind TEXT NOT NULL,
    vendor TEXT NOT NULL,
    vendor_instance_id TEXT NOT NULL,
    endpoint_url TEXT NOT NULL,
    control_key_ciphertext BYTEA NOT NULL,
    status TEXT NOT NULL,
    idle BOOLEAN NOT NULL,
    reason TEXT NOT NULL,
    version TEXT NOT NULL,
    instance_id TEXT NOT NULL,
    instance_started_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX sandbox_workspace_created_idx ON sandbox.sandbox (workspace_id, created_at DESC);

-- +goose Down
DROP TABLE IF EXISTS sandbox.sandbox;
DROP SCHEMA IF EXISTS sandbox;
