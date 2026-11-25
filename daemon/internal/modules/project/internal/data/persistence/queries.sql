-- name: NextProjectListSeq :one
UPDATE project_list_counter
SET last_seq = last_seq + 1
WHERE id = 1
RETURNING last_seq;

-- name: CurrentProjectListSeq :one
SELECT last_seq FROM project_list_counter WHERE id = 1;

-- name: CreateProject :one
INSERT INTO project (
    id, title, description, icon, status, priority, lead_kind, lead_id,
    start_at, due_at, list_seq, created_at, updated_at
) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
RETURNING *;

-- name: GetProject :one
SELECT * FROM project WHERE id = ?;

-- name: ListProjects :many
SELECT * FROM project
WHERE (sqlc.arg(include_archived) = 1 OR archived_at IS NULL)
ORDER BY created_at DESC, id DESC;

-- name: ListProjectsAfterSeq :many
SELECT * FROM project
WHERE list_seq > sqlc.arg(after_list_seq)
ORDER BY list_seq ASC, id ASC;

-- name: UpdateProject :one
UPDATE project
SET title = ?, description = ?, icon = ?, status = ?, priority = ?,
    lead_kind = ?, lead_id = ?, start_at = ?, due_at = ?,
    list_seq = ?, updated_at = ?
WHERE id = ?
RETURNING *;

-- name: ArchiveProject :one
UPDATE project
SET archived_at = ?, list_seq = ?, updated_at = ?
WHERE id = ?
RETURNING *;

-- name: RestoreProject :one
UPDATE project
SET archived_at = NULL, list_seq = ?, updated_at = ?
WHERE id = ?
RETURNING *;

-- name: DeleteProject :execrows
DELETE FROM project WHERE id = ?;

-- name: ListProjectResources :many
SELECT * FROM project_resource
WHERE project_id = ?
ORDER BY position ASC, created_at ASC, id ASC;

-- name: ListAllProjectResources :many
SELECT * FROM project_resource
ORDER BY project_id ASC, position ASC, created_at ASC, id ASC;

-- name: GetProjectResource :one
SELECT * FROM project_resource
WHERE id = ? AND project_id = ?;

-- name: MaxProjectResourcePosition :one
SELECT COALESCE(MAX(position), -1) FROM project_resource
WHERE project_id = ?;

-- name: CreateProjectResource :one
INSERT INTO project_resource (
    id, project_id, kind, path, label, execution_mode, position, created_at, updated_at
) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
ON CONFLICT(project_id, path) DO NOTHING
RETURNING *;

-- name: UpdateProjectResource :one
UPDATE project_resource
SET label = ?, execution_mode = ?, position = ?, updated_at = ?
WHERE id = ? AND project_id = ?
RETURNING *;

-- name: DeleteProjectResource :execrows
DELETE FROM project_resource
WHERE id = ? AND project_id = ?;

-- name: TouchProjectListSeq :one
UPDATE project
SET list_seq = ?, updated_at = ?
WHERE id = ?
RETURNING *;
