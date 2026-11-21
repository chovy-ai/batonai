-- name: GetConversation :one
SELECT * FROM conversation WHERE id = ?;

-- name: ListConversations :many
SELECT * FROM conversation WHERE list_seq > ? ORDER BY list_seq;

-- name: RecoveryConversations :many
SELECT * FROM conversation
WHERE session_id IS NOT NULL OR active_turn_id IS NOT NULL OR queue_count > 0;

-- name: InsertConversation :exec
INSERT INTO conversation (id, kind, provider, cwd, model, reasoning_effort, service_tier,
                          permission_mode, create_status, created_at, updated_at)
VALUES (?, 'main', ?, ?, ?, ?, ?, ?, 'ready', ?, ?);

-- name: SaveConversation :exec
UPDATE conversation SET native_ref = ?, session_id = ?, cwd = ?, model = ?, reasoning_effort = ?,
  service_tier = ?, permission_mode = ?, title = ?, archived = ?, active_turn_id = ?, last_seq = ?,
  queue_revision = ?, queue_paused = ?, queue_error_code = ?, queue_error_msg = ?, list_seq = ?,
  last_message_preview = ?, queue_count = ?, pending_interactions = ?, updated_at = ?
WHERE id = ?;

-- name: DeleteConversation :exec
DELETE FROM conversation WHERE id = ?;

-- name: NextListSeq :one
UPDATE conversation_list_counter SET last_seq = last_seq + 1 WHERE id = 1 RETURNING last_seq;

-- name: ListSeq :one
SELECT last_seq FROM conversation_list_counter WHERE id = 1;

-- name: NextTurnIndex :one
SELECT CAST(COALESCE(MAX(seq), 0) + 1 AS INTEGER) FROM turn WHERE conversation_id = ?;

-- name: InsertTurn :exec
INSERT INTO turn (id, conversation_id, seq, status, started_at) VALUES (?, ?, ?, 'running', ?);

-- name: GetTurn :one
SELECT * FROM turn WHERE id = ?;

-- name: ListTurns :many
SELECT * FROM turn WHERE conversation_id = sqlc.arg(conversation_id) AND seq < sqlc.arg(before_index)
ORDER BY seq DESC LIMIT sqlc.arg(page_size);

-- name: SaveTurn :exec
UPDATE turn SET status = ?, native_turn_ref = ?, error_code = ?, error_msg = ?, input_tokens = ?,
  cached_input_tokens = ?, output_tokens = ?, reasoning_tokens = ?, cost_usd = ?, last_turn_seq = ?,
  interrupt_requested_at = ?, ended_at = ?
WHERE id = ?;

-- name: InsertMessage :exec
INSERT INTO message (id, conversation_id, turn_id, role, text, paths, steered, created_at)
VALUES (?, ?, ?, ?, ?, ?, ?, ?);

-- name: TurnMessages :many
SELECT message.*, CAST(COALESCE(submission.id, '') AS TEXT) AS submission_id
FROM message LEFT JOIN submission ON message.id = submission.message_id
WHERE message.turn_id = ? ORDER BY message.created_at, message.id;

-- name: InsertMessageFile :exec
INSERT INTO message_file (message_id, file_id, name, mime_type, size, position)
VALUES (?, ?, ?, ?, ?, ?);

-- name: MessageFiles :many
SELECT * FROM message_file WHERE message_id = ? ORDER BY position;

-- name: InsertEvent :exec
INSERT INTO event (conversation_id, seq, turn_id, turn_seq, item_id, type, final, payload, created_at)
VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?);

-- name: FirstItemEvent :one
SELECT * FROM event WHERE conversation_id = ? AND item_id = ? ORDER BY seq LIMIT 1;

-- name: ListEvents :many
SELECT * FROM event WHERE conversation_id = ? AND seq > ? ORDER BY seq LIMIT ?;

-- name: TurnEvents :many
SELECT * FROM event WHERE conversation_id = ? AND turn_id = ? AND (NOT sqlc.arg(final_only) OR final = 1)
ORDER BY seq;

-- name: InsertInteraction :exec
INSERT INTO interaction (id, conversation_id, turn_id, item_id, kind, payload, status, created_at)
VALUES (?, ?, ?, ?, ?, ?, 'pending', ?);

-- name: GetInteraction :one
SELECT * FROM interaction WHERE id = ? AND conversation_id = ?;

-- name: TurnInteractions :many
SELECT * FROM interaction WHERE turn_id = ? ORDER BY created_at, id;

-- name: PendingInteractions :many
SELECT * FROM interaction WHERE conversation_id = ? AND status = 'pending' ORDER BY created_at, id;

-- name: SaveInteraction :exec
UPDATE interaction SET status = ?, detached = ?, answer = ?, resume_turn_id = ?, resolved_at = ?
WHERE id = ?;

-- name: QueuedSubmissions :many
SELECT * FROM submission WHERE conversation_id = ? AND status = 'queued' ORDER BY position, id;

-- name: InsertSubmission :exec
INSERT INTO submission (id, conversation_id, position, item, status, created_at)
VALUES (?, ?, ?, ?, 'queued', ?);

-- name: GetSubmission :one
SELECT * FROM submission WHERE conversation_id = ? AND id = ?;

-- name: SaveSubmission :exec
UPDATE submission SET status = ?, message_id = ? WHERE id = ?;
