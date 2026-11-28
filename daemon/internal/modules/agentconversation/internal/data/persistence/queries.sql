-- name: GetConversation :one
SELECT * FROM conversation WHERE id = ?;

-- name: ListConversations :many
SELECT * FROM conversation WHERE list_seq > ? ORDER BY list_seq;

-- name: ConversationsWithQueue :many
SELECT * FROM conversation WHERE queue_count > 0 ORDER BY id;

-- name: InsertConversation :exec
INSERT INTO conversation (id, session_id, kind, created_at, updated_at)
VALUES (?, ?, 'main', ?, ?);

-- name: InsertSideConversation :exec
INSERT INTO conversation (
  id, session_id, kind, title, created_at, updated_at,
  side_source_id, side_source_turn_id, side_quote, side_context
) VALUES (?, ?, 'side', ?, ?, ?, ?, ?, ?, ?);

-- name: RecordConversationCreation :exec
INSERT INTO conversation_creation_receipt (client_request_id, conversation_id, request_fingerprint)
VALUES (?, ?, ?);

-- name: ConversationCreation :one
SELECT * FROM conversation_creation_receipt WHERE client_request_id = ?;

-- name: SaveConversation :exec
UPDATE conversation SET title = ?, title_state = ?, archived = ?, pinned = ?,
  queue_revision = ?, queue_paused = ?, queue_error_code = ?, queue_error_msg = ?, list_seq = ?,
  last_message_preview = ?, queue_count = ?, updated_at = ?, last_turn_sent_at = ?,
  completed_turn_id = ?, completion_seq = ?, read_completion_seq = ?,
  queue_priority_target = ?, queue_priority_turn = ?, queue_priority_ready = ?, queue_priority_resume = ?
WHERE id = ?;

-- name: DeleteConversation :exec
DELETE FROM conversation WHERE id = ?;

-- name: NextListSeq :one
UPDATE conversation_list_counter SET last_seq = last_seq + 1 WHERE id = 1 RETURNING last_seq;

-- name: ListSeq :one
SELECT last_seq FROM conversation_list_counter WHERE id = 1;

-- name: QueuedSubmissions :many
SELECT * FROM submission WHERE conversation_id = ? AND status = 'queued' ORDER BY position, id;

-- name: InsertSubmission :exec
INSERT INTO submission (id, conversation_id, position, item, status, created_at, client_request_id, request_fingerprint)
VALUES (?, ?, ?, ?, 'queued', ?, ?, ?);

-- name: SubmissionForRequest :one
SELECT * FROM submission WHERE conversation_id = ? AND client_request_id = ?;

-- name: GetSubmission :one
SELECT * FROM submission WHERE conversation_id = ? AND id = ?;

-- name: SaveSubmission :exec
UPDATE submission SET status = ?, message_id = ? WHERE id = ?;

-- name: SetQueuedPosition :exec
UPDATE submission SET position = ? WHERE conversation_id = ? AND id = ? AND status = 'queued';

-- name: SaveQueuedItem :execrows
UPDATE submission SET item = ? WHERE conversation_id = ? AND id = ? AND status = 'queued';

-- name: InsertFolderProject :exec
INSERT INTO conversation_project (id, path, title, created_at) VALUES (?, ?, ?, ?)
ON CONFLICT(path) DO NOTHING;

-- name: FolderProjectByPath :one
SELECT * FROM conversation_project WHERE path = ?;

-- name: ListFolderProjects :many
SELECT * FROM conversation_project ORDER BY created_at, id;

-- name: ListProviderPermissions :many
SELECT provider, permission_mode FROM conversation_provider_permission ORDER BY provider;

-- name: SaveProviderPermission :exec
INSERT INTO conversation_provider_permission (provider, permission_mode) VALUES (?, ?)
ON CONFLICT (provider) DO UPDATE SET permission_mode = excluded.permission_mode;

-- name: InsertForkConversation :exec
INSERT INTO conversation (
  id, session_id, kind, title, last_message_preview, created_at, updated_at, fork_source_id, fork_source_turn_id
) VALUES (?, ?, 'fork', ?, ?, ?, ?, ?, ?);

-- name: FindCompaction :one
SELECT turn_id FROM conversation_compaction WHERE conversation_id = ? AND client_request_id = ?;

-- name: RecordCompaction :exec
INSERT INTO conversation_compaction (conversation_id, client_request_id, turn_id) VALUES (?, ?, ?);

-- name: FolderProjectByID :one
SELECT id FROM conversation_project WHERE id = ?;

-- name: ImportedConversation :one
SELECT conversation_id FROM conversation_import WHERE provider = ? AND source_native_id = ?;

-- name: RecordImport :exec
INSERT INTO conversation_import (provider, source_native_id, conversation_id) VALUES (?, ?, ?);

-- name: InsertImportedConversation :exec
INSERT INTO conversation (
  id, session_id, kind, title, last_message_preview, created_at, updated_at, project_id
) VALUES (?, ?, 'main', ?, ?, ?, ?, ?);

-- name: UpsertWorkspaceGrant :one
INSERT INTO workspace_preview_grant(grant_id, conversation_id, root_path, root_identity, file_name)
VALUES (?, ?, ?, ?, ?)
ON CONFLICT (conversation_id, root_path, file_name)
DO UPDATE SET root_identity = excluded.root_identity
RETURNING *;

-- name: WorkspaceGrantByID :one
SELECT * FROM workspace_preview_grant WHERE grant_id = ? AND conversation_id = ?;

-- name: ListWorkspaceGrants :many
SELECT * FROM workspace_preview_grant WHERE conversation_id = ?
ORDER BY length(root_path) DESC, file_name DESC, grant_id LIMIT 129;

-- name: InsertChildConversation :exec
INSERT INTO conversation (id, session_id, kind, title, title_state, parent_conversation_id, created_at, updated_at)
VALUES (?, ?, 'main', ?, ?, ?, ?, ?);

-- name: ChildConversations :many
SELECT * FROM conversation WHERE parent_conversation_id = ? ORDER BY created_at, id;
