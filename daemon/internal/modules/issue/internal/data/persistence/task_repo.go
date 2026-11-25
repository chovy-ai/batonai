package persistence

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/infra/store"
	"github.com/chovy-ai/batonai/daemon/internal/modules/issue/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/issue/internal/biz/execution"
)

// TaskRepo implements execution.TaskRepository over SQLite.
type TaskRepo struct {
	store    store.Store
	issues   *IssueRepo
	comments *CommentRepo
}

var _ execution.TaskRepository = (*TaskRepo)(nil)

// NewTaskRepo constructs a SQLite-backed task repository reusing issue and comment query methods.
func NewTaskRepo(storage store.Store, issues *IssueRepo, comments *CommentRepo) *TaskRepo {
	return &TaskRepo{store: storage, issues: issues, comments: comments}
}

// GetIssue delegates issue lookup to IssueRepo.
func (r *TaskRepo) GetIssue(ctx context.Context, issueID string) (contract.Issue, error) {
	return r.issues.GetIssue(ctx, issueID)
}

// GetStatus delegates status lookup to IssueRepo.
func (r *TaskRepo) GetStatus(ctx context.Context, key string) (contract.IssueStatus, error) {
	return r.issues.GetStatus(ctx, key)
}

// NextIssueListSeq allocates the next global issue list sequence number.
func (r *TaskRepo) NextIssueListSeq(ctx context.Context) (int64, error) {
	return r.issues.NextIssueListSeq(ctx)
}

// UpdateIssue persists an updated issue row.
func (r *TaskRepo) UpdateIssue(ctx context.Context, item *contract.Issue) (contract.Issue, error) {
	return r.issues.UpdateIssue(ctx, item)
}

// ListIssueFiles returns file attachments linked to an issue.
func (r *TaskRepo) ListIssueFiles(ctx context.Context, issueID string) ([]contract.FileRef, error) {
	return r.issues.ListIssueFiles(ctx, issueID)
}

// ListIssueLabels returns labels attached to an issue.
func (r *TaskRepo) ListIssueLabels(ctx context.Context, issueID string) ([]contract.IssueLabel, error) {
	return r.issues.ListIssueLabels(ctx, issueID)
}

// GetComment loads one comment by ID.
func (r *TaskRepo) GetComment(ctx context.Context, commentID string) (contract.IssueComment, error) {
	return r.comments.GetComment(ctx, commentID)
}

// ListCommentFiles returns file attachments for one comment.
func (r *TaskRepo) ListCommentFiles(ctx context.Context, commentID string) ([]contract.FileRef, error) {
	return r.comments.ListCommentFiles(ctx, commentID)
}

// ListCommentFilesByIssue returns comment file attachments grouped by comment ID.
func (r *TaskRepo) ListCommentFilesByIssue(ctx context.Context, issueID string) (map[string][]contract.FileRef, error) {
	return r.comments.ListCommentFilesByIssue(ctx, issueID)
}

// ListCommentsByIssue returns all comments on an issue.
func (r *TaskRepo) ListCommentsByIssue(ctx context.Context, issueID string) ([]contract.IssueComment, error) {
	return r.comments.ListCommentsByIssue(ctx, issueID)
}

// CountCommentsBySourceTask returns how many comments were posted by taskID.
func (r *TaskRepo) CountCommentsBySourceTask(ctx context.Context, taskID string) (int, error) {
	n, err := r.queries(ctx).CountCommentsBySourceTask(ctx, nullString(taskID))
	if err != nil {
		return 0, fmt.Errorf("count comments by source task %s: %w", taskID, err)
	}
	return int(n), nil
}

// CreateActivity inserts an audit activity row.
func (r *TaskRepo) CreateActivity(ctx context.Context, item *contract.IssueActivity) (contract.IssueActivity, error) {
	return r.issues.CreateActivity(ctx, item)
}

// CreateTask inserts a new issue_task row.
func (r *TaskRepo) CreateTask(ctx context.Context, item *contract.IssueTask) (contract.IssueTask, error) {
	coalescedJSON, err := encodeJSON(item.CoalescedCommentIDs)
	if err != nil {
		return contract.IssueTask{}, err
	}
	row, err := r.queries(ctx).CreateIssueTask(ctx, CreateIssueTaskParams{
		ID:                  item.ID,
		IssueID:             item.IssueID,
		AgentID:             item.AgentID,
		SessionID:           nullString(item.SessionID),
		TurnID:              nullString(item.TurnID),
		StartSeq:            item.StartSeq,
		Status:              string(item.Status),
		TriggerKind:         string(item.TriggerKind),
		TriggerCommentID:    nullString(item.TriggerCommentID),
		CoalescedCommentIds: coalescedJSON,
		ForceFreshSession:   boolInt(item.ForceFreshSession),
		StatusOwnedRevision: item.StatusOwnedRevision,
		Cwd:                 item.Cwd,
		WorktreePath:        item.WorktreePath,
		BranchName:          item.BranchName,
		PromptSnapshot:      item.PromptSnapshot,
		ResultSummary:       item.ResultSummary,
		ErrorCode:           nullInt32(item.ErrorCode),
		ErrorMsg:            nullString(item.ErrorMsg),
		QueuedAt:            item.QueuedAt.UTC().UnixMilli(),
		StartedAt:           nullTime(item.StartedAt),
		EndedAt:             nullTime(item.EndedAt),
	})
	if err != nil {
		return contract.IssueTask{}, fmt.Errorf("insert issue task: %w", err)
	}
	return taskFromRow(&row)
}

// GetTask loads one task by ID.
func (r *TaskRepo) GetTask(ctx context.Context, taskID string) (contract.IssueTask, error) {
	row, err := r.queries(ctx).GetIssueTask(ctx, taskID)
	if errors.Is(err, sql.ErrNoRows) {
		return contract.IssueTask{}, contract.ErrIssueTaskNotFound
	}
	if err != nil {
		return contract.IssueTask{}, fmt.Errorf("get issue task %s: %w", taskID, err)
	}
	return taskFromRow(&row)
}

// ListTasksByIssue returns all tasks for an issue ordered newest-first.
func (r *TaskRepo) ListTasksByIssue(ctx context.Context, issueID string) ([]contract.IssueTask, error) {
	rows, err := r.queries(ctx).ListIssueTasksByIssue(ctx, issueID)
	if err != nil {
		return nil, fmt.Errorf("list tasks for issue %s: %w", issueID, err)
	}
	return tasksFromRows(rows)
}

// GetQueuedTaskForIssueAgent returns an existing queued task for (issue, agent), if present.
func (r *TaskRepo) GetQueuedTaskForIssueAgent(ctx context.Context, issueID, agentID string) (contract.IssueTask, bool, error) {
	row, err := r.queries(ctx).GetQueuedTaskForIssueAgent(ctx, GetQueuedTaskForIssueAgentParams{
		IssueID: issueID,
		AgentID: agentID,
	})
	if errors.Is(err, sql.ErrNoRows) {
		return contract.IssueTask{}, false, nil
	}
	if err != nil {
		return contract.IssueTask{}, false, fmt.Errorf("get queued task for issue %s agent %s: %w", issueID, agentID, err)
	}
	item, err := taskFromRow(&row)
	if err != nil {
		return contract.IssueTask{}, false, err
	}
	return item, true, nil
}

// GetActiveTaskForIssue returns the active preparing/running task for an issue, if present.
func (r *TaskRepo) GetActiveTaskForIssue(ctx context.Context, issueID string) (contract.IssueTask, bool, error) {
	row, err := r.queries(ctx).GetActiveTaskForIssue(ctx, issueID)
	if errors.Is(err, sql.ErrNoRows) {
		return contract.IssueTask{}, false, nil
	}
	if err != nil {
		return contract.IssueTask{}, false, fmt.Errorf("get active task for issue %s: %w", issueID, err)
	}
	item, err := taskFromRow(&row)
	if err != nil {
		return contract.IssueTask{}, false, err
	}
	return item, true, nil
}

// GetRunningTaskForTool returns the running task matching (issue, session) for MCP tool auth.
func (r *TaskRepo) GetRunningTaskForTool(ctx context.Context, issueID, sessionID string) (contract.IssueTask, bool, error) {
	row, err := r.queries(ctx).GetRunningTaskForTool(ctx, GetRunningTaskForToolParams{
		IssueID:   issueID,
		SessionID: nullString(sessionID),
	})
	if errors.Is(err, sql.ErrNoRows) {
		return contract.IssueTask{}, false, nil
	}
	if err != nil {
		return contract.IssueTask{}, false, fmt.Errorf("get running task for tool issue %s session %s: %w", issueID, sessionID, err)
	}
	item, err := taskFromRow(&row)
	if err != nil {
		return contract.IssueTask{}, false, err
	}
	return item, true, nil
}

// GetTaskByTurnID returns the task associated with an agentrun turn ID, if present.
func (r *TaskRepo) GetTaskByTurnID(ctx context.Context, turnID string) (contract.IssueTask, bool, error) {
	row, err := r.queries(ctx).GetTaskByTurnID(ctx, nullString(turnID))
	if errors.Is(err, sql.ErrNoRows) {
		return contract.IssueTask{}, false, nil
	}
	if err != nil {
		return contract.IssueTask{}, false, fmt.Errorf("get task by turn %s: %w", turnID, err)
	}
	item, err := taskFromRow(&row)
	if err != nil {
		return contract.IssueTask{}, false, err
	}
	return item, true, nil
}

// ListQueuedTasksByAgent returns FIFO queued tasks for one agent.
func (r *TaskRepo) ListQueuedTasksByAgent(ctx context.Context, agentID string) ([]contract.IssueTask, error) {
	rows, err := r.queries(ctx).ListQueuedTasksByAgent(ctx, agentID)
	if err != nil {
		return nil, fmt.Errorf("list queued tasks for agent %s: %w", agentID, err)
	}
	return tasksFromRows(rows)
}

// CountActiveTasksByAgent returns the number of preparing/running tasks for one agent.
func (r *TaskRepo) CountActiveTasksByAgent(ctx context.Context, agentID string) (int, error) {
	n, err := r.queries(ctx).CountActiveTasksByAgent(ctx, agentID)
	if err != nil {
		return 0, fmt.Errorf("count active tasks for agent %s: %w", agentID, err)
	}
	return int(n), nil
}

// ListDistinctQueuedAgentIDs returns agent IDs that currently have queued tasks.
func (r *TaskRepo) ListDistinctQueuedAgentIDs(ctx context.Context) ([]string, error) {
	ids, err := r.queries(ctx).ListDistinctQueuedAgentIDs(ctx)
	if err != nil {
		return nil, fmt.Errorf("list distinct queued agent ids: %w", err)
	}
	return ids, nil
}

// ListUnfinishedTasks returns preparing or running tasks needing recovery.
func (r *TaskRepo) ListUnfinishedTasks(ctx context.Context) ([]contract.IssueTask, error) {
	rows, err := r.queries(ctx).ListUnfinishedTasks(ctx)
	if err != nil {
		return nil, fmt.Errorf("list unfinished tasks: %w", err)
	}
	return tasksFromRows(rows)
}

// ListActiveTasksByIssue returns queued, preparing, or running tasks for an issue.
func (r *TaskRepo) ListActiveTasksByIssue(ctx context.Context, issueID string) ([]contract.IssueTask, error) {
	rows, err := r.queries(ctx).ListActiveTasksByIssue(ctx, issueID)
	if err != nil {
		return nil, fmt.Errorf("list active tasks for issue %s: %w", issueID, err)
	}
	return tasksFromRows(rows)
}

// FindReusableSessionTask finds the latest task for (issue, agent, cwd) with a runtime session ID.
func (r *TaskRepo) FindReusableSessionTask(ctx context.Context, issueID, agentID, cwd string) (contract.IssueTask, bool, error) {
	row, err := r.queries(ctx).FindReusableSessionTask(ctx, FindReusableSessionTaskParams{
		IssueID: issueID,
		AgentID: agentID,
		Cwd:     cwd,
	})
	if errors.Is(err, sql.ErrNoRows) {
		return contract.IssueTask{}, false, nil
	}
	if err != nil {
		return contract.IssueTask{}, false, fmt.Errorf("find reusable session task for issue %s: %w", issueID, err)
	}
	item, err := taskFromRow(&row)
	if err != nil {
		return contract.IssueTask{}, false, err
	}
	return item, true, nil
}

// ListDistinctSessionIDsByIssue returns unique runtime session IDs ever used by an issue.
func (r *TaskRepo) ListDistinctSessionIDsByIssue(ctx context.Context, issueID string) ([]string, error) {
	rows, err := r.queries(ctx).ListDistinctSessionIDsByIssue(ctx, issueID)
	if err != nil {
		return nil, fmt.Errorf("list distinct session ids for issue %s: %w", issueID, err)
	}
	out := make([]string, 0, len(rows))
	for _, row := range rows {
		if row.Valid && row.String != "" {
			out = append(out, row.String)
		}
	}
	return out, nil
}

// FindLatestSessionTaskByIssue finds the latest task for issueID with a runtime session ID.
func (r *TaskRepo) FindLatestSessionTaskByIssue(ctx context.Context, issueID string) (contract.IssueTask, bool, error) {
	row, err := r.queries(ctx).FindLatestSessionTaskByIssue(ctx, issueID)
	if errors.Is(err, sql.ErrNoRows) {
		return contract.IssueTask{}, false, nil
	}
	if err != nil {
		return contract.IssueTask{}, false, fmt.Errorf("find latest session task for issue %s: %w", issueID, err)
	}
	item, err := taskFromRow(&row)
	if err != nil {
		return contract.IssueTask{}, false, err
	}
	return item, true, nil
}

// ClaimQueuedTask transitions a queued task to preparing atomically.
func (r *TaskRepo) ClaimQueuedTask(ctx context.Context, taskID string) (bool, error) {
	n, err := r.queries(ctx).ClaimQueuedTask(ctx, taskID)
	if err != nil {
		return false, fmt.Errorf("claim queued task %s: %w", taskID, err)
	}
	return n > 0, nil
}

// RequeuePreparingTask reverts a preparing task back to queued atomically.
func (r *TaskRepo) RequeuePreparingTask(ctx context.Context, taskID string) (bool, error) {
	n, err := r.queries(ctx).RequeuePreparingTask(ctx, taskID)
	if err != nil {
		return false, fmt.Errorf("requeue preparing task %s: %w", taskID, err)
	}
	return n > 0, nil
}

// UpdateTaskCoalescedComments updates the coalesced comment IDs JSON array on a queued task.
func (r *TaskRepo) UpdateTaskCoalescedComments(ctx context.Context, taskID string, ids []string) (contract.IssueTask, error) {
	raw, err := encodeJSON(ids)
	if err != nil {
		return contract.IssueTask{}, err
	}
	row, err := r.queries(ctx).UpdateTaskCoalescedComments(ctx, UpdateTaskCoalescedCommentsParams{
		CoalescedCommentIds: raw,
		ID:                  taskID,
	})
	if errors.Is(err, sql.ErrNoRows) {
		return contract.IssueTask{}, contract.ErrIssueTaskNotFound
	}
	if err != nil {
		return contract.IssueTask{}, fmt.Errorf("update task %s coalesced comments: %w", taskID, err)
	}
	return taskFromRow(&row)
}

// MarkTaskRunning transitions a preparing task to running with session/turn/workspace metadata.
func (r *TaskRepo) MarkTaskRunning(ctx context.Context, item *contract.IssueTask) (contract.IssueTask, error) {
	row, err := r.queries(ctx).MarkTaskRunning(ctx, MarkTaskRunningParams{
		SessionID:           nullString(item.SessionID),
		TurnID:              nullString(item.TurnID),
		StartSeq:            item.StartSeq,
		StatusOwnedRevision: item.StatusOwnedRevision,
		Cwd:                 item.Cwd,
		WorktreePath:        item.WorktreePath,
		BranchName:          item.BranchName,
		PromptSnapshot:      item.PromptSnapshot,
		StartedAt:           nullTime(item.StartedAt),
		ID:                  item.ID,
	})
	if errors.Is(err, sql.ErrNoRows) {
		return contract.IssueTask{}, contract.ErrIssueTaskNotFound
	}
	if err != nil {
		return contract.IssueTask{}, fmt.Errorf("mark task %s running: %w", item.ID, err)
	}
	return taskFromRow(&row)
}

// FinishTask sets a task's terminal status, summary, error fields, and ended_at.
func (r *TaskRepo) FinishTask(ctx context.Context, item *contract.IssueTask) (contract.IssueTask, error) {
	row, err := r.queries(ctx).FinishIssueTask(ctx, FinishIssueTaskParams{
		Status:        string(item.Status),
		ResultSummary: item.ResultSummary,
		ErrorCode:     nullInt32(item.ErrorCode),
		ErrorMsg:      nullString(item.ErrorMsg),
		EndedAt:       nullTime(item.EndedAt),
		ID:            item.ID,
	})
	if errors.Is(err, sql.ErrNoRows) {
		return contract.IssueTask{}, contract.ErrIssueTaskNotFound
	}
	if err != nil {
		return contract.IssueTask{}, fmt.Errorf("finish task %s: %w", item.ID, err)
	}
	return taskFromRow(&row)
}

// CancelQueuedOrPreparingTasksByIssue marks queued/preparing tasks of an issue as cancelled.
func (r *TaskRepo) CancelQueuedOrPreparingTasksByIssue(ctx context.Context, issueID string, endedAt time.Time) error {
	if err := r.queries(ctx).CancelQueuedOrPreparingTasksByIssue(ctx, CancelQueuedOrPreparingTasksByIssueParams{
		EndedAt: sql.NullInt64{Int64: endedAt.UTC().UnixMilli(), Valid: true},
		IssueID: issueID,
	}); err != nil {
		return fmt.Errorf("cancel queued or preparing tasks for issue %s: %w", issueID, err)
	}
	return nil
}

func (r *TaskRepo) queries(ctx context.Context) *Queries {
	return New(r.store.DB(ctx))
}
