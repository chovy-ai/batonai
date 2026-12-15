-- name: InsertSandbox :exec
INSERT INTO sandbox.sandbox (
    id, workspace_id, user_id, kind, vendor, vendor_instance_id, endpoint_url,
    control_key, state, status, idle, reason, version, reported_at, instance_id,
    instance_started_at, disk_id, created_at, updated_at, template
) VALUES (
    $1, $2, $3, $4, $5, $6, $7,
    $8, $9, $10, $11, $12, $13, $14, $15,
    $16, $17, $18, $19, $20
);

-- name: GetSandbox :one
SELECT id, workspace_id, user_id, kind, vendor, vendor_instance_id, endpoint_url,
       control_key, state, status, idle, reason, version, reported_at, instance_id,
       instance_started_at, disk_id, created_at, updated_at, template
FROM sandbox.sandbox
WHERE id = $1;

-- name: ListSandboxesByWorkspace :many
SELECT id, workspace_id, user_id, kind, vendor, vendor_instance_id, endpoint_url,
       control_key, state, status, idle, reason, version, reported_at, instance_id,
       instance_started_at, disk_id, created_at, updated_at, template
FROM sandbox.sandbox
WHERE workspace_id = $1
ORDER BY created_at DESC;

-- name: ListSandboxesByUser :many
SELECT id, workspace_id, user_id, kind, vendor, vendor_instance_id, endpoint_url,
       control_key, state, status, idle, reason, version, reported_at, instance_id,
       instance_started_at, disk_id, created_at, updated_at, template
FROM sandbox.sandbox
WHERE user_id = $1
ORDER BY created_at DESC;

-- name: LockSandboxDisk :one
SELECT disk_id FROM sandbox.sandbox WHERE id = $1 FOR UPDATE;

-- name: UpdateSandboxRegistration :exec
UPDATE sandbox.sandbox
SET version = $2, state = $3, disk_id = $4, reported_at = $5, updated_at = $5
WHERE id = $1;

-- name: UpdateSandboxStatus :exec
UPDATE sandbox.sandbox
SET status = $2, idle = $3, reason = $4, reported_at = $5, updated_at = $5
WHERE id = $1;

-- name: UpdateSandboxEndpointAndState :exec
UPDATE sandbox.sandbox
SET endpoint_url = $2, state = $3, updated_at = $4
WHERE id = $1;

-- name: UpdateSandboxInstanceIfNewer :one
UPDATE sandbox.sandbox
SET instance_id = $2, instance_started_at = $3, updated_at = $4
WHERE id = $1
  AND (instance_started_at IS NULL OR instance_started_at < $3)
RETURNING id, workspace_id, user_id, kind, vendor, vendor_instance_id, endpoint_url,
          control_key, state, status, idle, reason, version, reported_at, instance_id,
          instance_started_at, disk_id, created_at, updated_at, template;

-- name: UpdateSandboxState :exec
UPDATE sandbox.sandbox
SET state = $2, updated_at = $3
WHERE id = $1;

-- name: ReplaceSandboxVendorInstance :exec
-- A new vendor instance has a new disk and a new executor: forget the old executor instance.
UPDATE sandbox.sandbox
SET vendor_instance_id = $2, endpoint_url = $3, control_key = $4, state = $5,
    instance_id = '', instance_started_at = NULL, disk_id = '', updated_at = $6
WHERE id = $1;
