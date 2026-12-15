-- +goose Up
CREATE SCHEMA IF NOT EXISTS sandbox;

-- Drop any legacy table left over from the removed 0002_sandbox migration before recreating.
DROP TABLE IF EXISTS sandbox.sandbox;

-- state is written only by the server; status, idle, reason, version and reported_at only by the
-- sandbox's Register and ReportStatus (docs/domains/cloud-agent-design.md 7.2).
CREATE TABLE sandbox.sandbox (
    id TEXT PRIMARY KEY,
    workspace_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    kind TEXT NOT NULL,
    vendor TEXT NOT NULL,
    vendor_instance_id TEXT NOT NULL,
    endpoint_url TEXT NOT NULL,
    control_key TEXT NOT NULL,
    state TEXT NOT NULL,
    status TEXT NOT NULL,
    idle BOOLEAN NOT NULL,
    reason TEXT NOT NULL,
    version TEXT NOT NULL,
    reported_at TIMESTAMPTZ,
    instance_id TEXT NOT NULL,
    instance_started_at TIMESTAMPTZ,
    disk_id TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL,
    UNIQUE (vendor, vendor_instance_id)
);

CREATE INDEX sandbox_workspace_created_idx ON sandbox.sandbox (workspace_id, created_at DESC);
CREATE INDEX sandbox_user_idx ON sandbox.sandbox (user_id);

-- +goose Down
DROP TABLE IF EXISTS sandbox.sandbox;
DROP SCHEMA IF EXISTS sandbox;
