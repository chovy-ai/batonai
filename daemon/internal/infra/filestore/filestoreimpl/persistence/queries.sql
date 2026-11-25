-- name: FileByDigest :one
SELECT * FROM file WHERE sha256 = ?;

-- name: FileByID :one
SELECT * FROM file WHERE id = ?;

-- name: InsertFile :exec
INSERT INTO file (id, sha256, path, name, mime_type, size, created_at) VALUES (?, ?, ?, ?, ?, ?, ?);

-- name: Retain :exec
INSERT INTO file_ref (file_id, owner_kind, owner_id, created_at) VALUES (?, ?, ?, ?)
ON CONFLICT DO NOTHING;

-- name: Release :exec
DELETE FROM file_ref WHERE owner_kind = ? AND owner_id = ?;
