-- name: InsertTask :exec
INSERT INTO delegation_task(child_session_id,parent_session_id,target_kind,target_id,title,created_at) VALUES(?,?,?,?,?,?);
-- name: GetTask :one
SELECT * FROM delegation_task WHERE child_session_id=?;
-- name: ListTasks :many
SELECT * FROM delegation_task ORDER BY created_at,child_session_id;
-- name: DeleteTask :exec
DELETE FROM delegation_task WHERE child_session_id=?;
-- name: DeleteParentGrants :exec
DELETE FROM delegation_grant WHERE parent_session_id=?;
-- name: ListRounds :many
SELECT * FROM delegation_round WHERE child_session_id=? ORDER BY round;
-- name: SaveRound :exec
INSERT INTO delegation_round(child_session_id,round,submission_id,turn_id,status,continued,continue_submission_id,wake_submission_id,reported_at,created_at,updated_at)
VALUES(?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(child_session_id,round) DO UPDATE SET turn_id=excluded.turn_id,status=excluded.status,continued=excluded.continued,continue_submission_id=excluded.continue_submission_id,wake_submission_id=excluded.wake_submission_id,reported_at=excluded.reported_at,updated_at=excluded.updated_at;
-- name: ListQuestions :many
SELECT * FROM delegation_question WHERE child_session_id=? ORDER BY created_at,interaction_id;
-- name: SaveQuestion :exec
INSERT INTO delegation_question(child_session_id,interaction_id,route,reason,submission_id,parent_turn_id,note,answered_by,created_at,updated_at)
VALUES(?,?,?,?,?,?,?,?,?,?) ON CONFLICT(child_session_id,interaction_id) DO UPDATE SET route=excluded.route,reason=excluded.reason,submission_id=excluded.submission_id,parent_turn_id=excluded.parent_turn_id,note=excluded.note,answered_by=excluded.answered_by,updated_at=excluded.updated_at;
-- name: ListGrants :many
SELECT * FROM delegation_grant WHERE parent_session_id=?;
-- name: InsertGrant :exec
INSERT INTO delegation_grant(parent_session_id,action,pattern,created_at)VALUES(?,?,?,?) ON CONFLICT DO NOTHING;
-- name: ListGrantUses :many
SELECT * FROM delegation_grant_use WHERE child_session_id=? ORDER BY created_at;
-- name: InsertGrantUse :exec
INSERT INTO delegation_grant_use(child_session_id,interaction_id,action,pattern,created_at)VALUES(?,?,?,?,?) ON CONFLICT DO NOTHING;
