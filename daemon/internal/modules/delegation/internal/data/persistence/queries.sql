-- name: InsertRound :exec
INSERT INTO delegation_round (
    child_session_id, round, origin, submission_id, turn_id,
    cancelled, continue_submission_id, wake_submission_id, reported
) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?);

-- name: ListRoundsByChild :many
SELECT * FROM delegation_round
WHERE child_session_id = ?
ORDER BY round ASC;

-- name: ListUnreportedRounds :many
SELECT * FROM delegation_round
WHERE reported = 0
ORDER BY child_session_id ASC, round ASC;

-- name: ListUnreportedRoundsByChild :many
SELECT * FROM delegation_round
WHERE child_session_id = ? AND reported = 0
ORDER BY round ASC;

-- name: ListRoundsByWake :many
SELECT * FROM delegation_round
WHERE wake_submission_id = ?
ORDER BY child_session_id ASC, round ASC;

-- name: ListTrackedChildIDs :many
SELECT DISTINCT child_session_id FROM delegation_round
ORDER BY child_session_id ASC;

-- name: UpdateRound :exec
UPDATE delegation_round
SET turn_id = ?,
    cancelled = ?,
    continue_submission_id = ?,
    wake_submission_id = ?,
    reported = ?
WHERE child_session_id = ? AND round = ?;

-- name: DeleteRoundsByChild :exec
DELETE FROM delegation_round WHERE child_session_id = ?;

-- name: InsertQuestion :exec
INSERT INTO delegation_question (
    child_session_id, interaction_id, route, holder_session_id,
    submission_id, parent_turn_id, note, answered_by
) VALUES (?, ?, ?, ?, ?, ?, ?, ?);

-- name: GetQuestion :one
SELECT * FROM delegation_question
WHERE child_session_id = ? AND interaction_id = ?;

-- name: ListQuestionsByChild :many
SELECT * FROM delegation_question
WHERE child_session_id = ?
ORDER BY interaction_id ASC;

-- name: ListOpenQuestionsByHolder :many
SELECT * FROM delegation_question
WHERE holder_session_id = ? AND route = 'parent' AND answered_by IS NULL
ORDER BY child_session_id ASC, interaction_id ASC;

-- name: ListOpenQuestions :many
SELECT * FROM delegation_question
WHERE answered_by IS NULL
ORDER BY child_session_id ASC, interaction_id ASC;

-- name: UpdateQuestionCompare :execrows
UPDATE delegation_question
SET route = ?,
    holder_session_id = ?,
    submission_id = ?,
    parent_turn_id = ?,
    note = ?,
    answered_by = ?
WHERE child_session_id = ?
  AND interaction_id = ?
  AND route = sqlc.arg(expected_route)
  AND COALESCE(holder_session_id, '') = sqlc.arg(expected_holder);

-- name: DeleteQuestionsByChild :exec
DELETE FROM delegation_question WHERE child_session_id = ?;

-- name: InsertGrant :exec
INSERT OR IGNORE INTO delegation_grant (root_session_id, action, pattern)
VALUES (?, ?, ?);

-- name: ListGrantsByRoot :many
SELECT * FROM delegation_grant
WHERE root_session_id = ?
ORDER BY action ASC, pattern ASC;

-- name: DeleteGrantsByRoot :exec
DELETE FROM delegation_grant WHERE root_session_id = ?;

-- name: InsertGrantUse :exec
INSERT OR IGNORE INTO delegation_grant_use (child_session_id, interaction_id, action, pattern, created_at)
VALUES (?, ?, ?, ?, ?);

-- name: ListGrantUsesByChild :many
SELECT * FROM delegation_grant_use
WHERE child_session_id = ?
ORDER BY created_at ASC, interaction_id ASC;

-- name: DeleteGrantUsesByChild :exec
DELETE FROM delegation_grant_use WHERE child_session_id = ?;
