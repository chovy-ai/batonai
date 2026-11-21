-- name: InsertSession :exec
INSERT INTO session (id, owner_kind, owner_id, provider, cwd, model, reasoning_effort,
  service_tier, permission_mode, instructions, home, create_status, created_at, updated_at)
VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ready', ?, ?);

-- name: GetSession :one
SELECT * FROM session WHERE id = ?;

-- name: GetSessions :many
SELECT * FROM session WHERE id IN (sqlc.slice('ids'));

-- name: ListRecoverable :many
SELECT * FROM session WHERE owner_kind = ? AND (handle IS NOT NULL OR active_turn_id IS NOT NULL)
ORDER BY created_at, id;

-- name: SaveSession :exec
UPDATE session SET native_ref = ?, handle = ?, cwd = ?, model = ?, reasoning_effort = ?,
  service_tier = ?, permission_mode = ?, active_turn_id = ?, last_seq = ?, pending_interactions = ?,
  updated_at = ?
WHERE id = ?;

-- name: DeleteSession :exec
DELETE FROM session WHERE id = ?;

-- name: NextTurnIndex :one
SELECT CAST(COALESCE(MAX(seq), 0) + 1 AS INTEGER) FROM turn WHERE session_id = ?;

-- name: InsertTurn :exec
INSERT INTO turn (id, session_id, seq, status, started_at) VALUES (?, ?, ?, 'running', ?);

-- name: GetTurn :one
SELECT * FROM turn WHERE id = ?;

-- name: ListTurns :many
SELECT * FROM turn WHERE session_id = sqlc.arg(session_id) AND seq < sqlc.arg(before_index)
ORDER BY seq DESC LIMIT sqlc.arg(page_size);

-- name: SaveTurn :exec
UPDATE turn SET status = ?, native_turn_ref = ?, error_code = ?, error_msg = ?, input_tokens = ?,
  cached_input_tokens = ?, output_tokens = ?, reasoning_tokens = ?, cost_usd = ?, last_turn_seq = ?,
  interrupt_requested_at = ?, ended_at = ?
WHERE id = ?;

-- name: InsertMessage :exec
INSERT INTO message (id, session_id, turn_id, role, text, paths, steered, submission_id, created_at)
VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?);

-- name: TurnMessages :many
SELECT * FROM message WHERE turn_id = ? ORDER BY created_at, id;

-- name: InsertMessageFile :exec
INSERT INTO message_file (message_id, file_id, name, mime_type, size, position)
VALUES (?, ?, ?, ?, ?, ?);

-- name: MessageFiles :many
SELECT * FROM message_file WHERE message_id = ? ORDER BY position;

-- name: InsertEvent :exec
INSERT INTO event (session_id, seq, turn_id, turn_seq, item_id, type, final, payload, created_at)
VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?);

-- name: FirstItemEvent :one
SELECT * FROM event WHERE session_id = ? AND item_id = ? ORDER BY seq LIMIT 1;

-- name: ListEvents :many
SELECT * FROM event WHERE session_id = ? AND seq > ? ORDER BY seq LIMIT ?;

-- name: TurnEvents :many
SELECT * FROM event WHERE session_id = ? AND turn_id = ? AND (NOT sqlc.arg(final_only) OR final = 1)
ORDER BY seq;

-- name: InsertInteraction :exec
INSERT INTO interaction (id, session_id, turn_id, item_id, kind, payload, status, created_at)
VALUES (?, ?, ?, ?, ?, ?, 'pending', ?);

-- name: GetInteraction :one
SELECT * FROM interaction WHERE id = ? AND session_id = ?;

-- name: TurnInteractions :many
SELECT * FROM interaction WHERE turn_id = ? ORDER BY created_at, id;

-- name: PendingInteractions :many
SELECT * FROM interaction WHERE session_id = ? AND status = 'pending' ORDER BY created_at, id;

-- name: SaveInteraction :exec
UPDATE interaction SET status = ?, detached = ?, answer = ?, resume_turn_id = ?, resolved_at = ?
WHERE id = ?;
