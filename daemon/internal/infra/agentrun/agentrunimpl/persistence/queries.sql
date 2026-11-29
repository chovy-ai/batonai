-- name: InsertSession :exec
INSERT INTO session (id, owner_kind, owner_id, provider, cwd, model, reasoning_effort,
  service_tier, permission_mode, instructions, home, kind, parent_session_id, parent_item_id,
  create_status, created_at, updated_at)
VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ready', ?, ?);

-- name: GetSession :one
SELECT * FROM session WHERE id = ?;

-- name: GetSessions :many
SELECT * FROM session WHERE id IN (sqlc.slice('ids'));

-- name: ListRecoverable :many
SELECT * FROM session WHERE owner_kind = ? AND (handle IS NOT NULL OR active_turn_id IS NOT NULL OR background_tasks > 0 OR id IN (SELECT session_id FROM agentrun_queue WHERE queued_count > 0))
ORDER BY created_at, id;

-- name: SaveSession :exec
UPDATE session SET native_ref = ?, handle = ?, cwd = ?, model = ?, reasoning_effort = ?,
  service_tier = ?, permission_mode = ?, active_turn_id = ?, last_seq = ?, pending_interactions = ?, background_tasks = ?,
  running_delegations = ?, updated_at = ?
WHERE id = ?;

-- name: DeleteSession :exec
DELETE FROM session WHERE id = ?;

-- name: NextTurnIndex :one
SELECT CAST(COALESCE(MAX(seq), 0) + 1 AS INTEGER) FROM turn WHERE session_id = ?;

-- name: ForkTurns :many
SELECT * FROM turn
WHERE session_id = sqlc.arg(session_id) AND seq > sqlc.arg(after_index) AND seq <= sqlc.arg(through_index)
ORDER BY seq LIMIT 100;

-- name: InsertTurn :exec
INSERT INTO turn (id, session_id, seq, status, started_at) VALUES (?, ?, ?, 'running', ?);

-- name: GetTurn :one
SELECT * FROM turn WHERE id = ?;

-- name: ListTurns :many
SELECT * FROM turn WHERE session_id = sqlc.arg(session_id) AND seq < sqlc.arg(before_index)
ORDER BY seq DESC LIMIT sqlc.arg(page_size);

-- name: TurnIndexBounds :one
SELECT CAST(COALESCE(MIN(seq), 0) AS INTEGER) AS first_index,
  CAST(COALESCE(MAX(seq), 0) AS INTEGER) AS last_index, COUNT(*) AS turn_count
FROM turn WHERE session_id = ?;

-- name: NavigationBefore :many
SELECT t.id, t.seq, CAST(COALESCE((
  SELECT substr(m.text, 1, 160) FROM message m
  WHERE m.turn_id = t.id AND m.role = 'user' AND m.steered = 0
  ORDER BY m.created_at, m.id LIMIT 1
), '') AS TEXT) AS preview
FROM turn t
WHERE t.session_id = sqlc.arg(session_id) AND t.seq < sqlc.arg(before_index)
ORDER BY t.seq DESC LIMIT sqlc.arg(page_size);

-- name: NavigationAfter :many
SELECT t.id, t.seq, CAST(COALESCE((
  SELECT substr(m.text, 1, 160) FROM message m
  WHERE m.turn_id = t.id AND m.role = 'user' AND m.steered = 0
  ORDER BY m.created_at, m.id LIMIT 1
), '') AS TEXT) AS preview
FROM turn t
WHERE t.session_id = sqlc.arg(session_id) AND t.seq > sqlc.arg(after_index)
ORDER BY t.seq LIMIT sqlc.arg(page_size);

-- name: SaveTurn :exec
UPDATE turn SET status = ?, native_turn_ref = ?, error_code = ?, error_msg = ?, input_tokens = ?,
  cached_input_tokens = ?, output_tokens = ?, reasoning_tokens = ?, cost_usd = ?, last_turn_seq = ?,
  context_tokens = ?, context_limit = ?, context_model = ?,
  interrupt_requested_at = ?, interrupt_code = ?, ended_at = ?
WHERE id = ?;

-- name: LatestContextUsage :one
SELECT context_tokens, context_limit, context_model FROM turn
WHERE session_id = ? AND context_tokens IS NOT NULL ORDER BY seq DESC LIMIT 1;

-- name: InsertMessage :exec
INSERT INTO message (id, session_id, turn_id, role, text, paths, steered, submission_id, kind, created_at)
VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?);

-- name: TurnMessages :many
SELECT * FROM message WHERE turn_id = ? ORDER BY created_at, id;

-- name: ConversationReferenceMessages :many
SELECT m.role, CAST(substr(m.text, -8000) AS TEXT) AS body, CAST(length(m.text) > 8000 AS INTEGER) AS truncated
FROM message m JOIN turn t ON t.id = m.turn_id
WHERE m.session_id = sqlc.arg(session_id) AND t.seq <= sqlc.arg(through_index)
ORDER BY t.seq DESC, m.created_at DESC, m.id DESC LIMIT 21;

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
SELECT e.* FROM event e WHERE e.session_id = ? AND e.turn_id = ? AND (NOT sqlc.arg(final_only) OR e.final = 1 OR e.seq IN (
  SELECT MAX(prior.seq) FROM event prior
  JOIN agent_background_task task ON task.session_id = prior.session_id AND task.item_id = prior.item_id
  WHERE task.session_id = e.session_id AND task.turn_id = e.turn_id AND task.status = 'in_progress'
  GROUP BY task.item_id
))
ORDER BY seq;

-- name: ResourceEvents :many
SELECT * FROM event
WHERE session_id = sqlc.arg(session_id) AND seq < sqlc.arg(before_seq) AND final = 1
AND (
  (type = 'message.created' AND json_array_length(payload, '$.files') > 0)
  OR (type = 'item.completed' AND (
    json_array_length(payload, '$.changes') > 0 OR json_extract(payload, '$.kind') = 'image'
  ))
)
ORDER BY seq DESC LIMIT sqlc.arg(page_size);

-- name: IncompleteWorkspaceChanges :one
SELECT EXISTS (
  SELECT 1 FROM event WHERE session_id = ? AND type = 'item.completed' AND final = 1
  AND json_extract(payload, '$.changes_incomplete') = 1
);

-- name: ResourceEvent :one
SELECT * FROM event
WHERE session_id = ? AND seq = ? AND type = 'item.completed' AND final = 1;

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

-- name: BackgroundTask :one
SELECT * FROM agent_background_task WHERE session_id = ? AND native_id = ?;

-- name: WriteBackgroundTask :exec
INSERT INTO agent_background_task (session_id, native_id, turn_id, item_id, description, summary, status)
VALUES (?, ?, ?, ?, ?, ?, ?)
ON CONFLICT (session_id, native_id) DO UPDATE SET
  description = excluded.description, summary = excluded.summary, status = excluded.status;

-- name: ActiveBackgroundTasks :many
SELECT * FROM agent_background_task WHERE session_id = ? AND status = 'in_progress'
ORDER BY item_id;

-- name: FirstUserMessage :one
SELECT m.text FROM message m JOIN turn t ON t.id = m.turn_id
WHERE m.session_id = ? AND m.role = 'user' AND m.steered = 0
ORDER BY t.seq, m.created_at, m.id LIMIT 1;

-- name: ChildSessions :many
SELECT * FROM session WHERE parent_session_id = ? ORDER BY created_at, id;

-- name: FirstTurn :one
SELECT * FROM turn WHERE session_id = ? ORDER BY seq LIMIT 1;

-- name: EntryCompleted :one
SELECT EXISTS (
  SELECT 1 FROM event WHERE session_id = ? AND item_id = ? AND type = 'item.completed'
);

-- name: UnsettledDelegations :many
SELECT child.* FROM session child
WHERE child.kind = 'delegation' AND child.parent_session_id IS NOT NULL AND child.parent_item_id IS NOT NULL
AND EXISTS (SELECT 1 FROM turn t WHERE t.session_id = child.id AND t.status <> 'running')
AND NOT EXISTS (
  SELECT 1 FROM event e
  WHERE e.session_id = child.parent_session_id AND e.item_id = child.parent_item_id AND e.type = 'item.completed'
)
ORDER BY child.created_at, child.id;

-- name: QueuedSubmissions :many
SELECT * FROM agentrun_submission WHERE session_id = ? AND status = 'queued' ORDER BY position, id;

-- name: InsertSubmission :exec
INSERT INTO agentrun_submission (id, session_id, position, item, status, created_at, client_request_id, request_fingerprint)
VALUES (?, ?, ?, ?, 'queued', ?, ?, ?);

-- name: SubmissionForRequest :one
SELECT * FROM agentrun_submission WHERE session_id = ? AND client_request_id = ?;

-- name: GetSubmission :one
SELECT * FROM agentrun_submission WHERE session_id = ? AND id = ?;

-- name: SaveSubmission :exec
UPDATE agentrun_submission SET status = ?, message_id = ? WHERE id = ?;

-- name: SetQueuedPosition :exec
UPDATE agentrun_submission SET position = ? WHERE session_id = ? AND id = ? AND status = 'queued';

-- name: SaveQueuedItem :execrows
UPDATE agentrun_submission SET item = ? WHERE session_id = ? AND id = ? AND status = 'queued';


-- name: GetQueue :one
SELECT * FROM agentrun_queue WHERE session_id = ?;

-- name: GetQueues :many
SELECT * FROM agentrun_queue WHERE session_id IN (sqlc.slice('session_ids'));

-- name: UpsertQueue :exec
INSERT INTO agentrun_queue (session_id, revision, paused, error_code, error_msg, queued_count, priority_target, priority_turn, priority_ready, priority_resume)
VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
ON CONFLICT (session_id) DO UPDATE SET revision=excluded.revision, paused=excluded.paused,
 error_code=excluded.error_code, error_msg=excluded.error_msg, queued_count=excluded.queued_count,
 priority_target=excluded.priority_target, priority_turn=excluded.priority_turn,
 priority_ready=excluded.priority_ready, priority_resume=excluded.priority_resume;

-- name: QueuesWithSubmissions :many
SELECT session_id FROM agentrun_queue WHERE queued_count > 0 ORDER BY session_id;
