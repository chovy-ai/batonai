-- +goose Up
ALTER TABLE sandbox.sandbox
    ADD COLUMN IF NOT EXISTS template TEXT NOT NULL DEFAULT '';

-- +goose Down
ALTER TABLE sandbox.sandbox
    DROP COLUMN IF EXISTS template;
