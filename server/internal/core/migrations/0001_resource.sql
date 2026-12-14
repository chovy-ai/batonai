-- +goose Up
CREATE SCHEMA IF NOT EXISTS resource;

CREATE TABLE resource.resource (
  id          TEXT PRIMARY KEY,
  namespace   TEXT NOT NULL,
  name        TEXT NOT NULL,
  mime_type   TEXT NOT NULL,
  size        BIGINT NOT NULL CHECK (size >= 0),
  sha256      TEXT NOT NULL,
  object_key  TEXT NOT NULL,
  visibility  TEXT NOT NULL DEFAULT 'private'
    CHECK (visibility IN ('private', 'public')),
  meta        JSONB,
  deleted_at  TIMESTAMPTZ,
  created_at  TIMESTAMPTZ NOT NULL
);

CREATE INDEX resource_dedup
  ON resource.resource (namespace, visibility, sha256)
  WHERE deleted_at IS NULL;

CREATE TABLE resource.upload (
  id            TEXT PRIMARY KEY,
  resource_id   TEXT NOT NULL UNIQUE,
  namespace     TEXT NOT NULL,
  name          TEXT NOT NULL,
  mime_type     TEXT NOT NULL,
  size          BIGINT NOT NULL CHECK (size > 0),
  sha256        TEXT NOT NULL,
  object_key    TEXT NOT NULL,
  visibility    TEXT NOT NULL DEFAULT 'private'
    CHECK (visibility IN ('private', 'public')),
  meta          JSONB,
  status        TEXT NOT NULL
    CHECK (status IN ('pending', 'completed', 'aborted')),
  multipart_ref TEXT,
  part_size     BIGINT,
  expires_at    TIMESTAMPTZ NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL,
  CHECK ((multipart_ref IS NULL) = (part_size IS NULL)),
  CHECK (part_size IS NULL OR part_size >= 1048576)
);

CREATE INDEX upload_resume
  ON resource.upload (namespace, visibility, sha256, expires_at DESC)
  WHERE status = 'pending';

CREATE INDEX upload_pending_expires
  ON resource.upload (expires_at)
  WHERE status = 'pending';

-- +goose Down
DROP TABLE IF EXISTS resource.upload;
DROP TABLE IF EXISTS resource.resource;
DROP SCHEMA IF EXISTS resource;
