-- Counters --

-- name: NextIssueNumber :one
UPDATE issue_counter
SET next_number = next_number + 1
WHERE id = 1
RETURNING next_number - 1 AS issue_number;

-- name: NextIssueListSeq :one
UPDATE issue_counter
SET last_list_seq = last_list_seq + 1
WHERE id = 1
RETURNING last_list_seq;

-- name: CurrentIssueListSeq :one
SELECT last_list_seq FROM issue_counter WHERE id = 1;

-- Statuses --

-- name: ListIssueStatuses :many
SELECT * FROM issue_status
WHERE (sqlc.arg(include_archived) = 1 OR archived_at IS NULL)
ORDER BY position ASC, key ASC;

-- name: GetIssueStatus :one
SELECT * FROM issue_status WHERE key = ?;

-- Issues --

-- name: CreateIssue :one
INSERT INTO issue (
    id, number, project_id, parent_issue_id, title, description, paths,
    status, priority, position, cwd, assignee_kind, assignee_id,
    creator_kind, creator_id, active_task_id, pending_interactions,
    worktree_path, branch_name, start_at, due_at, archived_at, pinned_at,
    revision, status_revision, list_seq, last_activity_at, created_at, updated_at
) VALUES (
    ?, ?, ?, ?, ?, ?, ?,
    ?, ?, ?, ?, ?, ?,
    ?, ?, ?, ?,
    ?, ?, ?, ?, ?, ?,
    ?, ?, ?, ?, ?, ?
)
RETURNING *;

-- name: GetIssue :one
SELECT * FROM issue WHERE id = ?;

-- name: ListIssues :many
SELECT * FROM issue
WHERE (sqlc.arg(include_archived) = 1 OR archived_at IS NULL)
  AND (sqlc.arg(filter_project) = 0 OR project_id = sqlc.arg(project_id))
  AND (sqlc.arg(filter_parent) = 0 OR parent_issue_id = sqlc.arg(parent_issue_id))
  AND (sqlc.arg(filter_status) = 0 OR status = sqlc.arg(status))
  AND (sqlc.arg(filter_priority) = 0 OR priority = sqlc.arg(priority))
  AND (sqlc.arg(filter_assignee) = 0 OR assignee_id = sqlc.arg(assignee_id))
ORDER BY position ASC, id ASC;

-- name: ListIssuesAfterSeq :many
SELECT * FROM issue
WHERE list_seq > sqlc.arg(after_list_seq)
ORDER BY list_seq ASC, id ASC;

-- name: ListSubIssues :many
SELECT * FROM issue
WHERE parent_issue_id = ? AND archived_at IS NULL
ORDER BY position ASC, id ASC;

-- name: ListIssuesByProject :many
SELECT * FROM issue
WHERE project_id = ?;

-- name: MaxIssuePositionInStatus :one
SELECT COALESCE(MAX(position), 0.0) FROM issue
WHERE status = ? AND archived_at IS NULL;

-- name: ListIssueIDsInStatus :many
SELECT id, position FROM issue
WHERE status = ? AND archived_at IS NULL
ORDER BY position ASC, id ASC;

-- name: UpdateIssuePosition :exec
UPDATE issue SET position = ? WHERE id = ?;

-- name: UpdateIssue :one
UPDATE issue
SET project_id = ?, parent_issue_id = ?, title = ?, description = ?, paths = ?,
    status = ?, priority = ?, position = ?, cwd = ?,
    assignee_kind = ?, assignee_id = ?,
    active_task_id = ?, pending_interactions = ?,
    worktree_path = ?, branch_name = ?,
    start_at = ?, due_at = ?, archived_at = ?, pinned_at = ?,
    revision = ?, status_revision = ?, list_seq = ?,
    last_activity_at = ?, updated_at = ?
WHERE id = ?
RETURNING *;

-- name: TouchIssueListSeq :one
UPDATE issue
SET list_seq = ?, last_activity_at = ?, updated_at = ?
WHERE id = ?
RETURNING *;

-- name: DetachIssuesFromProject :exec
UPDATE issue
SET project_id = NULL, list_seq = ?, updated_at = ?
WHERE id = ?;

-- name: DeleteIssue :execrows
DELETE FROM issue WHERE id = ?;

-- name: GetProjectIssueStatsRows :many
SELECT
    i.project_id,
    s.category,
    COUNT(*) AS cnt,
    SUM(CASE WHEN i.active_task_id IS NOT NULL THEN 1 ELSE 0 END) AS active_cnt
FROM issue i
JOIN issue_status s ON s.key = i.status
WHERE i.archived_at IS NULL AND i.project_id IS NOT NULL
GROUP BY i.project_id, s.category;

-- Issue Files --

-- name: ListIssueFiles :many
SELECT * FROM issue_file
WHERE issue_id = ?
ORDER BY position ASC, created_at ASC, file_id ASC;

-- name: ListAllIssueFiles :many
SELECT * FROM issue_file
ORDER BY issue_id ASC, position ASC, created_at ASC, file_id ASC;

-- name: ReplaceIssueFile :exec
INSERT INTO issue_file (issue_id, file_id, name, mime_type, size, position, created_at)
VALUES (?, ?, ?, ?, ?, ?, ?);

-- name: DeleteIssueFiles :exec
DELETE FROM issue_file WHERE issue_id = ?;

-- Labels --

-- name: ListLabels :many
SELECT * FROM issue_label
WHERE (sqlc.arg(filter_project) = 0 OR project_id IS NULL OR project_id = sqlc.arg(project_id))
ORDER BY name ASC, id ASC;

-- name: GetLabel :one
SELECT * FROM issue_label WHERE id = ?;

-- name: CreateLabel :one
INSERT INTO issue_label (id, project_id, name, color, description, created_at, updated_at)
VALUES (?, ?, ?, ?, ?, ?, ?)
RETURNING *;

-- name: UpdateLabel :one
UPDATE issue_label
SET name = ?, color = ?, description = ?, updated_at = ?
WHERE id = ?
RETURNING *;

-- name: DeleteLabel :execrows
DELETE FROM issue_label WHERE id = ?;

-- name: DeleteProjectLabels :exec
DELETE FROM issue_label WHERE project_id = ?;

-- name: ListIssueLabels :many
SELECT l.* FROM issue_label l
JOIN issue_to_label m ON m.label_id = l.id
WHERE m.issue_id = ?
ORDER BY l.name ASC, l.id ASC;

-- name: ListAllIssueLabels :many
SELECT m.issue_id, l.id, l.project_id, l.name, l.color, l.description, l.created_at, l.updated_at
FROM issue_to_label m
JOIN issue_label l ON l.id = m.label_id
ORDER BY m.issue_id ASC, l.name ASC, l.id ASC;

-- name: ClearIssueLabels :exec
DELETE FROM issue_to_label WHERE issue_id = ?;

-- name: AttachIssueLabel :exec
INSERT OR IGNORE INTO issue_to_label (issue_id, label_id) VALUES (?, ?);

-- Comments & Comment Files --

-- name: ListCommentsByIssue :many
SELECT * FROM issue_comment
WHERE issue_id = ?
ORDER BY created_at ASC, id ASC;

-- name: ListRecentCommentsByIssue :many
SELECT * FROM issue_comment
WHERE issue_id = ? AND deleted_at IS NULL
ORDER BY created_at DESC, id DESC
LIMIT ?;

-- name: GetComment :one
SELECT * FROM issue_comment WHERE id = ?;

-- name: CountCommentReplies :one
SELECT COUNT(*) FROM issue_comment
WHERE parent_id = ?;

-- name: CountCommentsBySourceTask :one
SELECT COUNT(*) FROM issue_comment
WHERE source_task_id = ? AND deleted_at IS NULL;

-- name: ListAllCommentIDsByIssue :many
SELECT id FROM issue_comment WHERE issue_id = ?;

-- name: CreateComment :one
INSERT INTO issue_comment (
    id, issue_id, parent_id, author_kind, author_id, source_task_id,
    content, paths, resolved_at, deleted_at, revision, created_at, updated_at
) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
RETURNING *;

-- name: UpdateComment :one
UPDATE issue_comment
SET content = ?, paths = ?, revision = revision + 1, updated_at = ?
WHERE id = ?
RETURNING *;

-- name: SetCommentResolved :one
UPDATE issue_comment
SET resolved_at = ?, updated_at = ?
WHERE id = ?
RETURNING *;

-- name: SoftDeleteComment :one
UPDATE issue_comment
SET content = '', paths = '[]', deleted_at = ?, updated_at = ?
WHERE id = ?
RETURNING *;

-- name: HardDeleteComment :execrows
DELETE FROM issue_comment WHERE id = ?;

-- name: ListCommentFiles :many
SELECT * FROM issue_comment_file
WHERE comment_id = ?
ORDER BY position ASC, created_at ASC, file_id ASC;

-- name: ListCommentFilesByIssue :many
SELECT f.* FROM issue_comment_file f
JOIN issue_comment c ON c.id = f.comment_id
WHERE c.issue_id = ? AND c.deleted_at IS NULL
ORDER BY f.comment_id ASC, f.position ASC, f.created_at ASC, f.file_id ASC;

-- name: InsertCommentFile :exec
INSERT INTO issue_comment_file (comment_id, file_id, name, mime_type, size, position, created_at)
VALUES (?, ?, ?, ?, ?, ?, ?);

-- name: DeleteCommentFiles :exec
DELETE FROM issue_comment_file WHERE comment_id = ?;

-- Activities --

-- name: CreateActivity :one
INSERT INTO issue_activity (id, issue_id, actor_kind, actor_id, action, details, created_at)
VALUES (?, ?, ?, ?, ?, ?, ?)
RETURNING *;

-- name: ListActivitiesByIssue :many
SELECT * FROM issue_activity
WHERE issue_id = ?
ORDER BY created_at ASC, id ASC;

-- Tasks --

-- name: CreateIssueTask :one
INSERT INTO issue_task (
    id, issue_id, agent_id, session_id, turn_id, start_seq,
    status, trigger_kind, trigger_comment_id, coalesced_comment_ids,
    force_fresh_session, status_owned_revision, cwd, worktree_path, branch_name,
    prompt_snapshot, result_summary, error_code, error_msg,
    queued_at, started_at, ended_at
) VALUES (
    ?, ?, ?, ?, ?, ?,
    ?, ?, ?, ?,
    ?, ?, ?, ?, ?,
    ?, ?, ?, ?,
    ?, ?, ?
)
RETURNING *;

-- name: GetIssueTask :one
SELECT * FROM issue_task WHERE id = ?;

-- name: ListIssueTasksByIssue :many
SELECT * FROM issue_task
WHERE issue_id = ?
ORDER BY queued_at DESC, id DESC;

-- name: GetQueuedTaskForIssueAgent :one
SELECT * FROM issue_task
WHERE issue_id = ? AND agent_id = ? AND status = 'queued'
LIMIT 1;

-- name: GetActiveTaskForIssue :one
SELECT * FROM issue_task
WHERE issue_id = ? AND status IN ('preparing', 'running')
LIMIT 1;

-- name: GetRunningTaskForTool :one
SELECT * FROM issue_task
WHERE issue_id = ? AND session_id = ? AND status = 'running'
LIMIT 1;

-- name: GetTaskByTurnID :one
SELECT * FROM issue_task
WHERE turn_id = ?
LIMIT 1;

-- name: ListQueuedTasksByAgent :many
SELECT * FROM issue_task
WHERE agent_id = ? AND status = 'queued'
ORDER BY queued_at ASC, id ASC;

-- name: CountActiveTasksByAgent :one
SELECT COUNT(*) FROM issue_task
WHERE agent_id = ? AND status IN ('preparing', 'running');

-- name: ListDistinctQueuedAgentIDs :many
SELECT DISTINCT agent_id FROM issue_task
WHERE status = 'queued';

-- name: ListUnfinishedTasks :many
SELECT * FROM issue_task
WHERE status IN ('preparing', 'running')
ORDER BY queued_at ASC, id ASC;

-- name: ListActiveTasksByIssue :many
SELECT * FROM issue_task
WHERE issue_id = ? AND status IN ('queued', 'preparing', 'running')
ORDER BY queued_at ASC, id ASC;

-- name: FindReusableSessionTask :one
SELECT * FROM issue_task
WHERE issue_id = ? AND agent_id = ? AND cwd = ? AND session_id IS NOT NULL AND session_id != ''
ORDER BY queued_at DESC, id DESC
LIMIT 1;

-- name: ListDistinctSessionIDsByIssue :many
SELECT DISTINCT session_id FROM issue_task
WHERE issue_id = ? AND session_id IS NOT NULL AND session_id != '';

-- name: FindLatestSessionTaskByIssue :one
SELECT * FROM issue_task
WHERE issue_id = ? AND session_id IS NOT NULL AND session_id != ''
ORDER BY queued_at DESC, id DESC
LIMIT 1;

-- name: ClaimQueuedTask :execrows
UPDATE issue_task
SET status = 'preparing'
WHERE id = ? AND status = 'queued';

-- name: RequeuePreparingTask :execrows
UPDATE issue_task
SET status = 'queued'
WHERE id = ? AND status = 'preparing';

-- name: UpdateTaskCoalescedComments :one
UPDATE issue_task
SET coalesced_comment_ids = ?
WHERE id = ?
RETURNING *;

-- name: MarkTaskRunning :one
UPDATE issue_task
SET status = 'running', session_id = ?, turn_id = ?, start_seq = ?,
    status_owned_revision = ?, cwd = ?, worktree_path = ?, branch_name = ?,
    prompt_snapshot = ?, started_at = ?
WHERE id = ? AND status = 'preparing'
RETURNING *;

-- Projects --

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

-- name: FinishIssueTask :one
UPDATE issue_task
SET status = ?, result_summary = ?, error_code = ?, error_msg = ?, ended_at = ?
WHERE id = ?
RETURNING *;

-- name: CancelQueuedOrPreparingTasksByIssue :exec
UPDATE issue_task
SET status = 'cancelled', ended_at = ?
WHERE issue_id = ? AND status IN ('queued', 'preparing');
