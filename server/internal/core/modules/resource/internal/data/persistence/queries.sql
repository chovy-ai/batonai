-- name: GetResource :one
SELECT id, namespace, name, mime_type, size, sha256, object_key, visibility, meta, created_at
FROM resource.resource
WHERE id = $1 AND deleted_at IS NULL;

-- name: BatchGetResources :many
SELECT id, namespace, name, mime_type, size, sha256, object_key, visibility, meta, created_at
FROM resource.resource
WHERE id = ANY(sqlc.arg(ids)::text[]) AND deleted_at IS NULL;

-- name: FindResourceByDigest :one
SELECT id, namespace, name, mime_type, size, sha256, object_key, visibility, meta, created_at
FROM resource.resource
WHERE namespace = $1
  AND visibility = $2
  AND sha256 = $3
  AND deleted_at IS NULL
ORDER BY created_at ASC
LIMIT 1;

-- name: InsertResource :one
INSERT INTO resource.resource (
  id, namespace, name, mime_type, size, sha256, object_key, visibility, meta, created_at
) VALUES (
  $1, $2, $3, $4, $5, $6, $7, $8, $9, $10
)
ON CONFLICT (id) DO NOTHING
RETURNING id, namespace, name, mime_type, size, sha256, object_key, visibility, meta, created_at;

-- name: SoftDeleteResource :exec
UPDATE resource.resource
SET deleted_at = $2
WHERE id = $1 AND deleted_at IS NULL;

-- name: GetUpload :one
SELECT id, resource_id, namespace, name, mime_type, size, sha256, object_key,
       visibility, meta, status, multipart_ref, part_size, expires_at, created_at
FROM resource.upload
WHERE id = $1;

-- name: GetUploadByResourceID :one
SELECT id, resource_id, namespace, name, mime_type, size, sha256, object_key,
       visibility, meta, status, multipart_ref, part_size, expires_at, created_at
FROM resource.upload
WHERE resource_id = $1;

-- name: FindPendingUploadByDigest :one
SELECT id, resource_id, namespace, name, mime_type, size, sha256, object_key,
       visibility, meta, status, multipart_ref, part_size, expires_at, created_at
FROM resource.upload
WHERE namespace = $1
  AND visibility = $2
  AND sha256 = $3
  AND status = 'pending'
  AND expires_at > $4
ORDER BY expires_at DESC
LIMIT 1;

-- name: InsertUpload :one
INSERT INTO resource.upload (
  id, resource_id, namespace, name, mime_type, size, sha256, object_key,
  visibility, meta, status, multipart_ref, part_size, expires_at, created_at
) VALUES (
  $1, $2, $3, $4, $5, $6, $7, $8,
  $9, $10, $11, $12, $13, $14, $15
)
RETURNING id, resource_id, namespace, name, mime_type, size, sha256, object_key,
          visibility, meta, status, multipart_ref, part_size, expires_at, created_at;

-- name: MarkUploadCompleted :execrows
UPDATE resource.upload
SET status = 'completed',
    meta = $2
WHERE id = $1 AND status = 'pending';

-- name: MarkUploadAborted :execrows
UPDATE resource.upload
SET status = 'aborted'
WHERE id = $1 AND status = 'pending';
