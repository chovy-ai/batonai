-- name: Create :exec
INSERT INTO example_records (id, value) VALUES (?, ?);

-- name: Get :one
SELECT id, value FROM example_records WHERE id = ?;
