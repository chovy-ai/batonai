-- name: InsertSession :exec
INSERT INTO session (id, parent_session_id, root_session_id, parent_item_id, agent_id, provider, cwd,
  model, reasoning_effort, service_tier, permission_mode, title, title_state, last_turn_sent_at,
  client_request_id, request_fingerprint, created_at)
VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);

-- name: GetSession :one
SELECT * FROM session WHERE id = ?;

-- name: GetSessions :many
SELECT * FROM session WHERE id IN (sqlc.slice('ids'));

-- name: SessionForRequest :one
SELECT * FROM session WHERE client_request_id = ?;

-- name: SaveSession :exec
UPDATE session SET model = ?, reasoning_effort = ?, service_tier = ?, permission_mode = ?,
  active_native_session_id = ?, last_seq = ?, title = ?, title_state = ?, pinned = ?, archived = ?,
  last_turn_sent_at = ?, completion_seq = ?, read_completion_seq = ?
WHERE id = ?;

-- name: DeleteSession :exec
DELETE FROM session WHERE id = ?;

-- name: ChildSessions :many
SELECT * FROM session WHERE parent_session_id = ? ORDER BY created_at, id;

-- name: DescendantSessionIDs :many
SELECT id FROM session WHERE root_session_id = ? ORDER BY created_at, id;

-- name: SessionIDsByAgent :many
SELECT id FROM session WHERE agent_id = ? ORDER BY created_at, id;

-- name: RecentChildCwds :many
SELECT cwd FROM session WHERE parent_session_id IS NOT NULL
GROUP BY cwd ORDER BY MAX(created_at) DESC, cwd LIMIT ?;

-- name: SessionActivity :one
-- Counts computed on read (B3 #5, B20) and the derived fields of contract.Session.
SELECT
  CAST(COALESCE((SELECT t.id FROM turn t WHERE t.session_id = sqlc.arg(session_id) AND t.status = 'running'), '') AS TEXT) AS running_turn_id,
  (SELECT COUNT(*) FROM session_submission q WHERE q.session_id = sqlc.arg(session_id) AND q.status = 'queued' AND q.system = 0) AS queue_count,
  (SELECT COUNT(*) FROM session_submission q WHERE q.session_id = sqlc.arg(session_id) AND q.status = 'queued' AND q.system = 1) AS hidden_count,
  (SELECT COUNT(*) FROM interaction i WHERE i.session_id = sqlc.arg(session_id) AND i.status = 'pending') AS pending_interactions,
  (SELECT COUNT(*) FROM session_background_task b WHERE b.session_id = sqlc.arg(session_id) AND b.status = 'in_progress') AS background_tasks;

-- name: CompletionTurnID :one
SELECT CAST(COALESCE((SELECT e.turn_id FROM event e WHERE e.session_id = s.id AND e.seq = s.completion_seq), '') AS TEXT)
FROM session s WHERE s.id = ?;

-- name: ListSegment :many
-- One keyset page of a main-list segment (pinned: 0,1; recent: 0,0; archived: 1,0). The first page
-- passes cursor_sent_at = max int64 and cursor_id = ''.
SELECT * FROM session
WHERE parent_session_id IS NULL AND archived = sqlc.arg(archived) AND pinned = sqlc.arg(pinned)
  AND (last_turn_sent_at < sqlc.arg(cursor_sent_at)
    OR (last_turn_sent_at = sqlc.arg(cursor_sent_at) AND id < sqlc.arg(cursor_id)))
ORDER BY last_turn_sent_at DESC, id DESC
LIMIT sqlc.arg(page_size);

-- name: SearchSessions :many
-- Main sessions whose title contains the query, ASCII case-insensitively like SQLite's LIKE but
-- without wildcards, newest first, keyset paged.
SELECT * FROM session
WHERE parent_session_id IS NULL AND instr(lower(title), lower(sqlc.arg(query))) > 0
  AND (last_turn_sent_at < sqlc.arg(cursor_sent_at)
    OR (last_turn_sent_at = sqlc.arg(cursor_sent_at) AND id < sqlc.arg(cursor_id)))
ORDER BY last_turn_sent_at DESC, id DESC
LIMIT sqlc.arg(page_size);

-- name: RecoverableSessionIDs :many
SELECT id FROM session
WHERE id IN (SELECT session_id FROM turn WHERE status = 'running')
  OR id IN (SELECT session_id FROM session_background_task WHERE status = 'in_progress')
  OR id IN (SELECT session_id FROM interaction WHERE status = 'pending')
  OR id IN (SELECT session_id FROM session_submission WHERE status = 'queued')
ORDER BY created_at, id;

-- name: InsertNativeSession :exec
INSERT INTO native_session (id, session_id, provider, home, status, reason, created_at)
VALUES (?, ?, ?, ?, 'pending', ?, ?);

-- name: GetNativeSession :one
SELECT * FROM native_session WHERE id = ?;

-- name: SaveNativeSession :exec
UPDATE native_session SET native_ref = ?, status = ? WHERE id = ?;

-- name: NativeSessions :many
SELECT * FROM native_session WHERE session_id = ? ORDER BY created_at, id;

-- name: OpenNativeSessions :many
-- Native sessions of every session that are not retired, for handle cleanup and recovery.
SELECT * FROM native_session WHERE status <> 'retired' ORDER BY session_id, created_at, id;

-- name: NextTurnSeq :one
SELECT CAST(COALESCE(MAX(seq), 0) + 1 AS INTEGER) FROM turn WHERE session_id = ?;

-- name: InsertTurn :exec
INSERT INTO turn (id, session_id, seq, native_session_id, status, client_request_id, started_at)
VALUES (?, ?, ?, ?, 'running', ?, ?);

-- name: GetTurn :one
SELECT * FROM turn WHERE session_id = ? AND id = ?;

-- name: RunningTurn :one
SELECT * FROM turn WHERE session_id = ? AND status = 'running';

-- name: LatestTurn :one
SELECT * FROM turn WHERE session_id = ? ORDER BY seq DESC LIMIT 1;

-- name: TurnForRequest :one
SELECT * FROM turn WHERE session_id = ? AND client_request_id = ?;

-- name: SaveTurn :exec
UPDATE turn SET status = ?, error_code = ?, error_msg = ?, interrupt_requested_at = ?, interrupt_code = ?,
  input_tokens = ?, cached_input_tokens = ?, output_tokens = ?, reasoning_tokens = ?, cost_usd = ?,
  context_tokens = ?, context_limit = ?, context_model = ?, ended_at = ?
WHERE id = ?;

-- name: ListTurnsBefore :many
SELECT * FROM turn WHERE session_id = sqlc.arg(session_id) AND seq < sqlc.arg(before_seq)
ORDER BY seq DESC LIMIT sqlc.arg(page_size);

-- name: TurnSeqBounds :one
SELECT CAST(COALESCE(MIN(seq), 0) AS INTEGER) AS first_seq,
  CAST(COALESCE(MAX(seq), 0) AS INTEGER) AS last_seq, COUNT(*) AS turn_count
FROM turn WHERE session_id = ?;

-- name: NavigationBefore :many
SELECT t.id, t.seq, CAST(COALESCE((
  SELECT substr(m.text, 1, 160) FROM message m
  WHERE m.turn_id = t.id AND m.steered = 0
  ORDER BY m.seq, m.id LIMIT 1
), '') AS TEXT) AS preview
FROM turn t
WHERE t.session_id = sqlc.arg(session_id) AND t.seq < sqlc.arg(before_seq)
ORDER BY t.seq DESC LIMIT sqlc.arg(page_size);

-- name: NavigationAfter :many
SELECT t.id, t.seq, CAST(COALESCE((
  SELECT substr(m.text, 1, 160) FROM message m
  WHERE m.turn_id = t.id AND m.steered = 0
  ORDER BY m.seq, m.id LIMIT 1
), '') AS TEXT) AS preview
FROM turn t
WHERE t.session_id = sqlc.arg(session_id) AND t.seq > sqlc.arg(after_seq)
ORDER BY t.seq LIMIT sqlc.arg(page_size);

-- name: CountOtherRunningTurns :one
-- Capacity admission: the write transaction serializes it (old queue-capacity.go).
SELECT COUNT(*) FROM turn WHERE status = 'running' AND session_id <> ?;

-- name: LatestContextUsage :one
SELECT context_tokens, context_limit, context_model FROM turn
WHERE session_id = ? AND context_tokens IS NOT NULL ORDER BY seq DESC LIMIT 1;

-- name: NativeSessionTurns :many
-- Turns run under one native session, oldest first, for "what it last saw" and handoff.
SELECT * FROM turn WHERE session_id = ? AND native_session_id = ? ORDER BY seq;

-- name: InsertItem :exec
INSERT INTO session_item (session_id, item_id, turn_id, seq, kind, status, payload, updated_at)
VALUES (?, ?, ?, ?, ?, ?, ?, ?);

-- name: UpsertItem :exec
-- seq, turn_id and kind keep their first values.
INSERT INTO session_item (session_id, item_id, turn_id, seq, kind, status, payload, updated_at)
VALUES (?, ?, ?, ?, ?, ?, ?, ?)
ON CONFLICT (session_id, item_id) DO UPDATE SET
  status = excluded.status, payload = excluded.payload, updated_at = excluded.updated_at;

-- name: GetItem :one
SELECT * FROM session_item WHERE session_id = ? AND item_id = ?;

-- name: TurnItems :many
SELECT * FROM session_item WHERE session_id = ? AND turn_id = ? ORDER BY seq;

-- name: ItemsOfTurns :many
SELECT * FROM session_item WHERE session_id = sqlc.arg(session_id) AND turn_id IN (sqlc.slice('turn_ids'))
ORDER BY seq;

-- name: ResourceItems :many
-- Settled items carrying file changes or an image, newest first, before an item seq.
SELECT * FROM session_item
WHERE session_id = sqlc.arg(session_id) AND seq < sqlc.arg(before_seq) AND status <> 'in_progress'
  AND (kind = 'image' OR json_array_length(payload, '$.changes') > 0)
ORDER BY seq DESC LIMIT sqlc.arg(page_size);

-- name: IncompleteChanges :one
SELECT EXISTS (
  SELECT 1 FROM session_item WHERE session_id = ? AND status <> 'in_progress'
  AND json_extract(payload, '$.changes_incomplete') = 1
);

-- name: TurnSteps :many
-- Top-level command, file_change and tool_call items of a turn after an item seq.
SELECT * FROM session_item
WHERE session_id = sqlc.arg(session_id) AND turn_id = sqlc.arg(turn_id) AND seq > sqlc.arg(after_seq)
  AND kind IN ('command', 'file_change', 'tool_call') AND json_extract(payload, '$.parent_item_id') IS NULL
ORDER BY seq LIMIT sqlc.arg(page_size);

-- name: LastAssistantText :one
SELECT * FROM session_item
WHERE session_id = ? AND turn_id = ? AND kind = 'assistant_text' AND COALESCE(json_extract(payload, '$.text'), '') <> ''
ORDER BY seq DESC LIMIT 1;

-- name: RecentAssistantTexts :many
-- Completed assistant_text items, newest first, for reference and handoff history.
SELECT i.seq, t.seq AS turn_seq, i.payload FROM session_item i JOIN turn t ON t.id = i.turn_id
WHERE i.session_id = sqlc.arg(session_id) AND i.kind = 'assistant_text' AND i.status = 'completed'
  AND t.seq <= sqlc.arg(through_turn_seq)
ORDER BY i.seq DESC LIMIT sqlc.arg(page_size);

-- name: InsertEvent :exec
INSERT INTO event (session_id, seq, turn_id, item_id, type, payload, created_at)
VALUES (?, ?, ?, ?, ?, ?, ?);

-- name: ListEvents :many
SELECT * FROM event WHERE session_id = ? AND seq > ? ORDER BY seq LIMIT ?;

-- name: GetEvent :one
SELECT * FROM event WHERE session_id = ? AND seq = ?;

-- name: FirstRetainedSeq :one
-- The oldest retained event seq other than the kept completion event; 0 when none.
SELECT CAST(COALESCE(MIN(e.seq), 0) AS INTEGER) FROM event e JOIN session s ON s.id = e.session_id
WHERE e.session_id = ? AND e.seq <> s.completion_seq;

-- name: PurgeEvents :execrows
-- Events older than the cutoff, except each session's completion_seq event (brief section 9, gap 3).
DELETE FROM event WHERE event.created_at < sqlc.arg(cutoff)
  AND NOT EXISTS (SELECT 1 FROM session s WHERE s.id = event.session_id AND s.completion_seq = event.seq);

-- name: InsertMessage :exec
INSERT INTO message (id, session_id, turn_id, kind, text, paths, steered, submission_id, seq, created_at)
VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?);

-- name: InsertMessageFile :exec
INSERT INTO message_file (message_id, file_id, name, position) VALUES (?, ?, ?, ?);

-- name: TurnMessages :many
SELECT * FROM message WHERE session_id = ? AND turn_id = ? ORDER BY seq, id;

-- name: MessagesOfTurns :many
SELECT * FROM message WHERE session_id = sqlc.arg(session_id) AND turn_id IN (sqlc.slice('turn_ids'))
ORDER BY seq, id;

-- name: MessageFiles :many
SELECT * FROM message_file WHERE message_id IN (sqlc.slice('message_ids')) ORDER BY message_id, position;

-- name: FirstUserMessage :one
-- The first non-steered user message, for title generation.
SELECT m.* FROM message m JOIN turn t ON t.id = m.turn_id
WHERE m.session_id = ? AND m.steered = 0
ORDER BY t.seq, m.seq, m.id LIMIT 1;

-- name: RecentMessages :many
-- Messages newest first, for reference and handoff history.
SELECT m.seq, t.seq AS turn_seq, m.text FROM message m JOIN turn t ON t.id = m.turn_id
WHERE m.session_id = sqlc.arg(session_id) AND t.seq <= sqlc.arg(through_turn_seq)
ORDER BY m.seq DESC LIMIT sqlc.arg(page_size);

-- name: ResourceMessageFiles :many
-- Attachments of messages before a seq, newest message first.
SELECT m.seq, m.turn_id, m.id AS message_id, f.file_id, f.name, f.position
FROM message m JOIN message_file f ON f.message_id = m.id
WHERE m.session_id = sqlc.arg(session_id) AND m.seq < sqlc.arg(before_seq)
ORDER BY m.seq DESC, f.position LIMIT sqlc.arg(page_size);

-- name: SessionFileIDs :many
SELECT DISTINCT f.file_id FROM message m JOIN message_file f ON f.message_id = m.id WHERE m.session_id = ?;

-- name: InsertInteraction :exec
INSERT INTO interaction (id, session_id, turn_id, item_id, kind, payload, status, created_at)
VALUES (?, ?, ?, ?, ?, ?, 'pending', ?);

-- name: GetInteraction :one
SELECT * FROM interaction WHERE session_id = ? AND id = ?;

-- name: SaveInteraction :exec
UPDATE interaction SET status = ?, detached = ?, answer = ?, resolved_at = ? WHERE session_id = ? AND id = ?;

-- name: PendingInteractions :many
SELECT * FROM interaction WHERE session_id = ? AND status = 'pending' ORDER BY created_at, id;

-- name: TurnInteractions :many
SELECT * FROM interaction WHERE session_id = ? AND turn_id = ? ORDER BY created_at, id;

-- name: InteractionsOfTurns :many
SELECT * FROM interaction WHERE session_id = sqlc.arg(session_id) AND turn_id IN (sqlc.slice('turn_ids'))
ORDER BY created_at, id;

-- name: ListInteractions :many
SELECT * FROM interaction
WHERE session_id = sqlc.arg(session_id) AND (CAST(sqlc.arg(pending_only) AS INTEGER) = 0 OR status = 'pending')
ORDER BY created_at, id;

-- name: GetQueue :one
SELECT * FROM session_queue WHERE session_id = ?;

-- name: UpsertQueue :exec
INSERT INTO session_queue (session_id, revision, paused, error_code, error_msg, priority_target,
  priority_turn, priority_ready, priority_resume)
VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
ON CONFLICT (session_id) DO UPDATE SET revision = excluded.revision, paused = excluded.paused,
  error_code = excluded.error_code, error_msg = excluded.error_msg,
  priority_target = excluded.priority_target, priority_turn = excluded.priority_turn,
  priority_ready = excluded.priority_ready, priority_resume = excluded.priority_resume;

-- name: QueuedSubmissions :many
SELECT * FROM session_submission WHERE session_id = ? AND status = 'queued' ORDER BY position, id;

-- name: GetSubmission :one
SELECT * FROM session_submission WHERE session_id = ? AND id = ?;

-- name: SubmissionForRequest :one
SELECT * FROM session_submission WHERE session_id = ? AND client_request_id = ?;

-- name: InsertSubmission :exec
INSERT INTO session_submission (id, session_id, position, item, context, system, status,
  client_request_id, request_fingerprint, created_at)
VALUES (?, ?, ?, ?, ?, ?, 'queued', ?, ?, ?);

-- name: SetSubmissionStatus :exec
UPDATE session_submission SET status = ? WHERE session_id = ? AND id = ?;

-- name: SetSubmissionPosition :exec
UPDATE session_submission SET position = ? WHERE session_id = ? AND id = ? AND status = 'queued';

-- name: SetQueuedItem :execrows
UPDATE session_submission SET item = ?, context = ? WHERE session_id = ? AND id = ? AND status = 'queued';

-- name: WaitingQueues :many
-- Sessions whose queue can take a free slot: queued items, unpaused, no send-now target and no
-- running turn, first come first served.
SELECT q.session_id FROM session_submission q
WHERE q.status = 'queued'
  AND NOT EXISTS (SELECT 1 FROM session_queue sq WHERE sq.session_id = q.session_id
    AND (sq.paused = 1 OR sq.priority_target IS NOT NULL))
  AND NOT EXISTS (SELECT 1 FROM turn t WHERE t.session_id = q.session_id AND t.status = 'running')
GROUP BY q.session_id ORDER BY MIN(q.created_at), q.session_id;

-- name: GetBackgroundTask :one
SELECT * FROM session_background_task WHERE session_id = ? AND task_ref = ?;

-- name: UpsertBackgroundTask :exec
INSERT INTO session_background_task (session_id, task_ref, turn_id, item_id, description, summary, status)
VALUES (?, ?, ?, ?, ?, ?, ?)
ON CONFLICT (session_id, task_ref) DO UPDATE SET
  description = excluded.description, summary = excluded.summary, status = excluded.status;

-- name: OpenBackgroundTasks :many
SELECT * FROM session_background_task WHERE session_id = ? AND status = 'in_progress' ORDER BY item_id;

-- name: ListProviderPermissions :many
SELECT * FROM conversation_provider_permission ORDER BY provider;

-- name: UpsertProviderPermission :exec
INSERT INTO conversation_provider_permission (provider, permission_mode) VALUES (?, ?)
ON CONFLICT (provider) DO UPDATE SET permission_mode = excluded.permission_mode;
