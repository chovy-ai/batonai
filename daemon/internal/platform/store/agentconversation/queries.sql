-- name: GetConversation :one
SELECT * FROM conversation WHERE id = ?;

-- name: ListConversations :many
SELECT * FROM conversation WHERE list_seq > ? ORDER BY list_seq;

-- name: ConversationsWithQueue :many
SELECT * FROM conversation WHERE queue_count > 0 ORDER BY id;

-- name: InsertConversation :exec
INSERT INTO conversation (id, session_id, kind, created_at, updated_at)
VALUES (?, ?, 'main', ?, ?);

-- name: SaveConversation :exec
UPDATE conversation SET title = ?, archived = ?,
  queue_revision = ?, queue_paused = ?, queue_error_code = ?, queue_error_msg = ?, list_seq = ?,
  last_message_preview = ?, queue_count = ?, updated_at = ?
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
INSERT INTO submission (id, conversation_id, position, item, status, created_at)
VALUES (?, ?, ?, ?, 'queued', ?);

-- name: GetSubmission :one
SELECT * FROM submission WHERE conversation_id = ? AND id = ?;

-- name: SaveSubmission :exec
UPDATE submission SET status = ?, message_id = ? WHERE id = ?;
