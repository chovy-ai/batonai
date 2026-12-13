package execution

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"slices"
	"strings"
	"sync"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/modules/issue/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/issue/internal/biz/trigger"
	"github.com/chovy-ai/batonai/daemon/internal/shared/clock"
	"github.com/chovy-ai/batonai/daemon/internal/shared/idgen"
	"github.com/chovy-ai/batonai/shared/errs"
)

const (
	defaultMaxConcurrentTasks = 1
	maxSubIssuesPerParent     = 20
	maxSubIssueDepth          = 2
	maxRecentCommentsForTool  = 50
)

// Engine implements contract.TaskService, contract.ToolService, board.ExecutionHooks,
// comment.ExecutionTrigger, and runtime event observation / startup recovery.
type Engine struct {
	repo      TaskRepository
	agents    AgentProvider
	projects  ProjectProvider
	worktrees WorktreeManager
	runtime   RuntimeGateway
	files     FileResolver
	jobs      JobQueue
	publisher EventPublisher
	tx        Tx
	clock     clock.Clock
	ids       idgen.Generator
	logger    *slog.Logger

	locks *inPlaceLockTable

	portMu   sync.RWMutex
	board    BoardPort
	comments CommentPort
}

var (
	_ contract.TaskService = (*Engine)(nil)
	_ contract.ToolService = (*Engine)(nil)
)

// New constructs an execution Engine.
func New(
	repo TaskRepository,
	agents AgentProvider,
	projects ProjectProvider,
	worktrees WorktreeManager,
	runtime RuntimeGateway,
	files FileResolver,
	jobs JobQueue,
	publisher EventPublisher,
	tx Tx,
	clk clock.Clock,
	ids idgen.Generator,
	logger *slog.Logger,
) *Engine {
	if logger == nil {
		logger = slog.Default()
	}
	return &Engine{
		repo:      repo,
		agents:    agents,
		projects:  projects,
		worktrees: worktrees,
		runtime:   runtime,
		files:     files,
		jobs:      jobs,
		publisher: publisher,
		tx:        tx,
		clock:     clk,
		ids:       ids,
		logger:    logger,
		locks:     newInPlaceLockTable(),
	}
}

// SetPorts connects narrow board and comment ports used by Observer fallback and Issue MCP tools.
func (e *Engine) SetPorts(b BoardPort, c CommentPort) {
	e.portMu.Lock()
	e.board = b
	e.comments = c
	e.portMu.Unlock()
}

// ListIssueTasks returns all execution tasks for an issue ordered newest-first.
func (e *Engine) ListIssueTasks(ctx context.Context, issueID string) ([]contract.IssueTask, error) {
	var out []contract.IssueTask
	err := e.tx.InReadTx(ctx, func(ctx context.Context) error {
		if _, err := e.repo.GetIssue(ctx, issueID); err != nil {
			return fmt.Errorf("load issue %s: %w", issueID, err)
		}
		items, err := e.repo.ListTasksByIssue(ctx, issueID)
		if err != nil {
			return fmt.Errorf("list tasks for issue %s: %w", issueID, err)
		}
		out = items
		return nil
	})
	if err != nil {
		return nil, fmt.Errorf("list issue tasks transaction: %w", err)
	}
	return out, nil
}

// GetIssueTask returns a single issue task by ID.
func (e *Engine) GetIssueTask(ctx context.Context, taskID string) (contract.IssueTask, error) {
	var out contract.IssueTask
	err := e.tx.InReadTx(ctx, func(ctx context.Context) error {
		task, err := e.repo.GetTask(ctx, taskID)
		if err != nil {
			return fmt.Errorf("load issue task %s: %w", taskID, err)
		}
		out = task
		return nil
	})
	if err != nil {
		return contract.IssueTask{}, fmt.Errorf("get issue task transaction: %w", err)
	}
	return out, nil
}

// RunIssue manually enqueues an execution task for an agent-assigned issue.
func (e *Engine) RunIssue(ctx context.Context, issueID string) (contract.IssueTask, error) {
	return e.manualEnqueue(ctx, issueID, contract.TriggerKindManual, false)
}

// RerunIssue manually enqueues a rerun task, optionally forcing a fresh runtime session.
func (e *Engine) RerunIssue(ctx context.Context, issueID string, freshSession bool) (contract.IssueTask, error) {
	return e.manualEnqueue(ctx, issueID, contract.TriggerKindRerun, freshSession)
}

// EnqueueInTx enqueues a new issue task (or reuses an existing queued task for the same issue+agent)
// inside the caller's write transaction, and schedules DrainAgent after commit.
func (e *Engine) EnqueueInTx(
	ctx context.Context,
	issue *contract.Issue,
	agentID string,
	kind contract.TriggerKind,
	commentID string,
	forceFresh bool,
) (contract.IssueTask, error) {
	if issue.ArchivedAt != nil || agentID == "" {
		return contract.IssueTask{}, nil
	}
	existing, found, err := e.repo.GetQueuedTaskForIssueAgent(ctx, issue.ID, agentID)
	if err != nil {
		return contract.IssueTask{}, fmt.Errorf("lookup queued task for issue %s: %w", issue.ID, err)
	}
	if found {
		return e.reuseQueuedTaskInTx(ctx, &existing, agentID, commentID)
	}

	now := e.clock.Now().UTC()
	taskID, err := e.ids.New()
	if err != nil {
		return contract.IssueTask{}, fmt.Errorf("generate task id: %w", err)
	}
	task := contract.IssueTask{
		ID:                taskID.String(),
		IssueID:           issue.ID,
		AgentID:           agentID,
		Status:            contract.TaskStatusQueued,
		TriggerKind:       kind,
		TriggerCommentID:  commentID,
		ForceFreshSession: forceFresh,
		QueuedAt:          now,
	}
	created, err := e.repo.CreateTask(ctx, &task)
	if err != nil {
		return contract.IssueTask{}, fmt.Errorf("create issue task: %w", err)
	}
	if err := e.recordActivityInTx(ctx, issue.ID, contract.ActorKindSystem, "", contract.ActionTaskQueued, map[string]any{
		"task_id":      created.ID,
		"agent_id":     agentID,
		"trigger_kind": string(kind),
	}, now); err != nil {
		return contract.IssueTask{}, err
	}
	published := created
	e.tx.AfterCommit(ctx, func(postCtx context.Context) {
		e.publisher.PublishTaskUpdated(postCtx, &published)
		e.scheduleAgent(agentID)
	})
	return created, nil
}

// CancelForIssueInTx cancels queued/preparing tasks and interrupts any running task for an issue
// (skipping callerTaskID so an agent updating its own issue status does not self-interrupt).
func (e *Engine) CancelForIssueInTx(ctx context.Context, issueID, callerTaskID string) (bool, error) {
	now := e.clock.Now().UTC()
	tasks, err := e.repo.ListTasksByIssue(ctx, issueID)
	if err != nil {
		return false, fmt.Errorf("list tasks for cancel on issue %s: %w", issueID, err)
	}
	hasRunning := false
	for i := range tasks {
		t := &tasks[i]
		if t.ID == callerTaskID {
			continue
		}
		switch t.Status {
		case contract.TaskStatusQueued, contract.TaskStatusPreparing:
			if err := e.cancelPreRunTaskInTx(ctx, t, now); err != nil {
				return false, err
			}
		case contract.TaskStatusRunning:
			hasRunning = true
			if err := e.interruptRunningTaskInTx(ctx, t); err != nil {
				return false, err
			}
		case contract.TaskStatusCompleted, contract.TaskStatusFailed, contract.TaskStatusCancelled:
		}
	}
	return hasRunning, nil
}

// CancelIssueTask cancels a single queued, preparing, or running task.
func (e *Engine) CancelIssueTask(ctx context.Context, taskID string) (contract.IssueTask, error) {
	var out contract.IssueTask
	err := e.tx.InTx(ctx, func(ctx context.Context) error {
		task, err := e.repo.GetTask(ctx, taskID)
		if err != nil {
			return fmt.Errorf("load task %s: %w", taskID, err)
		}
		now := e.clock.Now().UTC()
		switch task.Status {
		case contract.TaskStatusQueued, contract.TaskStatusPreparing:
			if err := e.cancelPreRunTaskInTx(ctx, &task, now); err != nil {
				return err
			}
			out = task
		case contract.TaskStatusRunning:
			if err := e.interruptRunningTaskInTx(ctx, &task); err != nil {
				return err
			}
			out = task
		case contract.TaskStatusCompleted, contract.TaskStatusFailed, contract.TaskStatusCancelled:
			out = task
		}
		return nil
	})
	if err != nil {
		return contract.IssueTask{}, fmt.Errorf("cancel issue task transaction: %w", err)
	}
	return out, nil
}

// PrepareIssueDeleteInTx cancels active tasks and schedules runtime session deletion inside DeleteIssue's transaction.
func (e *Engine) PrepareIssueDeleteInTx(ctx context.Context, issueID string) ([]func(context.Context) error, error) {
	if _, err := e.CancelForIssueInTx(ctx, issueID, ""); err != nil {
		return nil, err
	}
	sessionIDs, err := e.repo.ListDistinctSessionIDsByIssue(ctx, issueID)
	if err != nil {
		return nil, fmt.Errorf("list runtime sessions for issue %s: %w", issueID, err)
	}
	followups := make([]func(context.Context) error, 0, len(sessionIDs))
	for _, sid := range sessionIDs {
		followup, err := e.runtime.Delete(ctx, sid)
		if err != nil {
			return nil, fmt.Errorf("delete runtime session %s: %w", sid, err)
		}
		if followup != nil {
			followups = append(followups, followup)
		}
		deletedSessionID := sid
		e.tx.AfterCommit(ctx, func(postCtx context.Context) {
			if e.agents != nil {
				e.agents.DeleteMemorySession(postCtx, deletedSessionID)
			}
		})
	}
	return followups, nil
}

// RemoveWorktreeAfterCommit schedules best-effort removal of an issue's worktree on a background job.
func (e *Engine) RemoveWorktreeAfterCommit(_ context.Context, issue *contract.Issue) {
	if issue == nil || issue.WorktreePath == "" || e.worktrees == nil || e.jobs == nil {
		return
	}
	wtPath := issue.WorktreePath
	issueID := issue.ID
	projectID := issue.ProjectID
	explicitCwd := issue.Cwd
	e.jobs.Enqueue("worktree-remove:"+issueID, func(ctx context.Context) error {
		repoPath := e.resolveRepoHint(ctx, projectID, explicitCwd, wtPath)
		if err := e.worktrees.Remove(ctx, repoPath, wtPath); err != nil {
			e.logger.WarnContext(ctx, "remove worktree after issue delete failed",
				"issue_id", issueID, "worktree_path", wtPath, "error", err)
		}
		return nil
	})
}

// OnCommentCreatedInTx triggers steer, coalesce, or enqueue when a user posts a comment on an agent-assigned issue.
func (e *Engine) OnCommentCreatedInTx(
	ctx context.Context,
	issue *contract.Issue,
	comment *contract.IssueComment,
) error {
	if issue.ArchivedAt != nil {
		return nil
	}
	runningTask, queuedTask, err := e.resolveCommentTaskStateInTx(ctx, issue)
	if err != nil {
		return err
	}
	action := trigger.ResolveCommentAction(
		comment.AuthorKind,
		issue.AssigneeKind,
		issue.AssigneeID,
		runningTask != nil,
		queuedTask != nil,
	)
	return e.applyCommentActionInTx(ctx, issue, comment, action, runningTask, queuedTask)
}

// ListTaskTurns lists runtime turns for an issue task's session.
func (e *Engine) ListTaskTurns(ctx context.Context, taskID string, beforeIndex int64, limit int32) (contract.TurnPage, error) {
	var page contract.TurnPage
	err := e.tx.InReadTx(ctx, func(ctx context.Context) error {
		task, err := e.GetIssueTask(ctx, taskID)
		if err != nil {
			return err
		}
		if task.SessionID == "" {
			return nil
		}
		page, err = e.runtime.ListTurns(ctx, task.SessionID, beforeIndex, limit)
		if err != nil {
			return fmt.Errorf("list turns for task %s: %w", taskID, err)
		}
		session, err := e.runtime.Get(ctx, task.SessionID)
		if err != nil {
			return fmt.Errorf("read session cursor for task %s: %w", taskID, err)
		}
		page.LastSeq = session.LastSeq
		return nil
	})
	if err != nil {
		return contract.TurnPage{}, fmt.Errorf("read task turns snapshot: %w", err)
	}
	return page, nil
}

// ListTaskEvents lists runtime events for an issue task's session starting from at least task.StartSeq-1.
func (e *Engine) ListTaskEvents(ctx context.Context, taskID string, afterSeq int64, limit int32) (contract.EventPage, error) {
	task, err := e.GetIssueTask(ctx, taskID)
	if err != nil {
		return contract.EventPage{}, err
	}
	if task.SessionID == "" {
		return contract.EventPage{}, nil
	}
	minAfter := max(int64(0), task.StartSeq-1)
	if afterSeq < minAfter {
		afterSeq = minAfter
	}
	page, err := e.runtime.ListEvents(ctx, task.SessionID, afterSeq, limit)
	if err != nil {
		return contract.EventPage{}, fmt.Errorf("list events for task %s: %w", taskID, err)
	}
	return page, nil
}

// ReadTaskTurn reads full turn content for a task's session.
func (e *Engine) ReadTaskTurn(ctx context.Context, taskID, turnID string) (contract.TurnContent, error) {
	task, err := e.GetIssueTask(ctx, taskID)
	if err != nil {
		return contract.TurnContent{}, err
	}
	if task.SessionID == "" {
		return contract.TurnContent{}, contract.ErrIssueTaskNotFound
	}
	content, err := e.runtime.ReadTurn(ctx, task.SessionID, turnID)
	if err != nil {
		return contract.TurnContent{}, fmt.Errorf("read turn %s for task %s: %w", turnID, taskID, err)
	}
	return content, nil
}

// ReadTaskChange reads one file diff entry from a task's session event.
func (e *Engine) ReadTaskChange(ctx context.Context, taskID string, seq int64, index int32) (contract.FileEdit, error) {
	task, err := e.GetIssueTask(ctx, taskID)
	if err != nil {
		return contract.FileEdit{}, err
	}
	if task.SessionID == "" {
		return contract.FileEdit{}, contract.ErrIssueTaskNotFound
	}
	edit, err := e.runtime.ReadChange(ctx, task.SessionID, seq, index)
	if err != nil {
		return contract.FileEdit{}, fmt.Errorf("read change seq %d index %d for task %s: %w", seq, index, taskID, err)
	}
	return edit, nil
}

// AnswerIssueInteraction answers a pending runtime interaction on an issue's active or latest session.
// If the interaction was detached by a daemon restart, it synthesizes a continuation Send matching modules/agent.
func (e *Engine) AnswerIssueInteraction(ctx context.Context, issueID, interactionID, status, answer string) error {
	sessionID, agentID, err := e.resolveInteractionTarget(ctx, issueID)
	if err != nil {
		return err
	}
	agentCtx := e.loadOptionalAgentContext(ctx, agentID)
	if err := e.tx.InTx(ctx, func(txCtx context.Context) error {
		return e.answerInteractionInTx(txCtx, issueID, sessionID, agentID, interactionID, status, answer, agentCtx)
	}); err != nil {
		return fmt.Errorf("answer issue interaction %s: %w", interactionID, err)
	}
	return nil
}

// InspectIssueWorktree reports live git worktree status for an issue without mutating state.
func (e *Engine) InspectIssueWorktree(ctx context.Context, issueID string) (contract.WorktreeStatus, error) {
	var issue contract.Issue
	if err := e.tx.InReadTx(ctx, func(ctx context.Context) error {
		var err error
		issue, err = e.repo.GetIssue(ctx, issueID)
		if err != nil {
			return fmt.Errorf("load issue %s for worktree inspect: %w", issueID, err)
		}
		return nil
	}); err != nil {
		return contract.WorktreeStatus{}, fmt.Errorf("inspect issue worktree read transaction: %w", err)
	}
	if issue.WorktreePath == "" || e.worktrees == nil {
		return contract.WorktreeStatus{Exists: false}, nil
	}
	status, err := e.worktrees.Inspect(ctx, issue.WorktreePath)
	if err != nil {
		return contract.WorktreeStatus{}, fmt.Errorf("inspect worktree for issue %s: %w", issueID, err)
	}
	if status.BranchName == "" {
		status.BranchName = issue.BranchName
	}
	return status, nil
}

// RemoveIssueWorktree removes an issue's Git worktree (retaining the branch) when no task is active.
func (e *Engine) RemoveIssueWorktree(ctx context.Context, issueID string) error {
	issue, err := e.loadIssueForWorktreeRemoval(ctx, issueID)
	if err != nil {
		return err
	}
	if issue.WorktreePath == "" || e.worktrees == nil {
		return nil
	}
	repoPath := e.resolveRepoHint(ctx, issue.ProjectID, issue.Cwd, issue.WorktreePath)
	if err := e.worktrees.Remove(ctx, repoPath, issue.WorktreePath); err != nil {
		return fmt.Errorf("remove worktree for issue %s: %w", issueID, err)
	}
	if err := e.tx.InTx(ctx, func(txCtx context.Context) error {
		return e.clearIssueWorktreeInTx(txCtx, issueID)
	}); err != nil {
		return fmt.Errorf("clear issue worktree metadata for %s: %w", issueID, err)
	}
	return nil
}

type optionalAgentContext struct {
	cfg    *AgentConfig
	skills []AgentSkill
}

func (e *Engine) boardPort() BoardPort {
	e.portMu.RLock()
	defer e.portMu.RUnlock()
	return e.board
}

func (e *Engine) commentPort() CommentPort {
	e.portMu.RLock()
	defer e.portMu.RUnlock()
	return e.comments
}

func (e *Engine) manualEnqueue(
	ctx context.Context,
	issueID string,
	kind contract.TriggerKind,
	forceFresh bool,
) (contract.IssueTask, error) {
	var created contract.IssueTask
	err := e.tx.InTx(ctx, func(ctx context.Context) error {
		issue, err := e.repo.GetIssue(ctx, issueID)
		if err != nil {
			return fmt.Errorf("load issue %s: %w", issueID, err)
		}
		if issue.ArchivedAt != nil {
			return contract.ErrIssueArchived
		}
		if issue.AssigneeKind != contract.AssigneeKindAgent || issue.AssigneeID == "" {
			return contract.ErrIssueTaskNotAssigned
		}
		if _, hasActive, err := e.repo.GetActiveTaskForIssue(ctx, issueID); err != nil {
			return fmt.Errorf("check active task for issue %s: %w", issueID, err)
		} else if hasActive {
			return contract.ErrIssueTaskBusy
		}
		if _, hasQueued, err := e.repo.GetQueuedTaskForIssueAgent(ctx, issueID, issue.AssigneeID); err != nil {
			return fmt.Errorf("check queued task for issue %s: %w", issueID, err)
		} else if hasQueued {
			return contract.ErrIssueTaskBusy
		}
		task, err := e.EnqueueInTx(ctx, &issue, issue.AssigneeID, kind, "", forceFresh)
		if err != nil {
			return err
		}
		created = task
		return nil
	})
	if err != nil {
		return contract.IssueTask{}, fmt.Errorf("manual enqueue transaction: %w", err)
	}
	return created, nil
}

func (e *Engine) reuseQueuedTaskInTx(
	ctx context.Context,
	existing *contract.IssueTask,
	agentID, commentID string,
) (contract.IssueTask, error) {
	if commentID != "" && existing.TriggerCommentID != commentID {
		coalesced := appendUnique(existing.CoalescedCommentIDs, commentID)
		updated, err := e.repo.UpdateTaskCoalescedComments(ctx, existing.ID, coalesced)
		if err != nil {
			return contract.IssueTask{}, fmt.Errorf("coalesce comment on task %s: %w", existing.ID, err)
		}
		published := updated
		e.tx.AfterCommit(ctx, func(postCtx context.Context) {
			e.publisher.PublishTaskUpdated(postCtx, &published)
			e.scheduleAgent(agentID)
		})
		return updated, nil
	}
	e.tx.AfterCommit(ctx, func(context.Context) {
		e.scheduleAgent(agentID)
	})
	return *existing, nil
}

func (e *Engine) cancelPreRunTaskInTx(ctx context.Context, task *contract.IssueTask, now time.Time) error {
	task.Status = contract.TaskStatusCancelled
	task.EndedAt = &now
	finished, err := e.repo.FinishTask(ctx, task)
	if err != nil {
		return fmt.Errorf("cancel task %s: %w", task.ID, err)
	}
	*task = finished
	if err := e.recordActivityInTx(ctx, task.IssueID, contract.ActorKindSystem, "", contract.ActionTaskCancelled, map[string]any{
		"task_id": task.ID,
	}, now); err != nil {
		return err
	}
	taskID := task.ID
	agentID := task.AgentID
	published := finished
	e.tx.AfterCommit(ctx, func(postCtx context.Context) {
		e.publisher.PublishTaskUpdated(postCtx, &published)
		e.releaseLockAndWake(taskID, agentID)
	})
	return nil
}

func (e *Engine) interruptRunningTaskInTx(ctx context.Context, task *contract.IssueTask) error {
	if task.SessionID == "" || task.TurnID == "" {
		return nil
	}
	followup, err := e.runtime.Interrupt(ctx, task.SessionID, task.TurnID)
	if err != nil {
		if e.runtime.IsSteerRaceErr(err) {
			return nil
		}
		return fmt.Errorf("interrupt task %s: %w", task.ID, err)
	}
	if followup != nil {
		sessionID := task.SessionID
		e.tx.AfterCommit(ctx, func(postCtx context.Context) {
			e.runFollowup(postCtx, sessionID, followup)
		})
	}
	return nil
}

func (e *Engine) resolveCommentTaskStateInTx(
	ctx context.Context,
	issue *contract.Issue,
) (*contract.IssueTask, *contract.IssueTask, error) {
	if issue.AssigneeKind != contract.AssigneeKindAgent || issue.AssigneeID == "" {
		return nil, nil, nil
	}
	active, hasActive, err := e.repo.GetActiveTaskForIssue(ctx, issue.ID)
	if err != nil {
		return nil, nil, fmt.Errorf("check active task for comment on issue %s: %w", issue.ID, err)
	}
	if hasActive && active.Status == contract.TaskStatusRunning {
		return &active, nil, nil
	}
	queued, hasQueued, err := e.repo.GetQueuedTaskForIssueAgent(ctx, issue.ID, issue.AssigneeID)
	if err != nil {
		return nil, nil, fmt.Errorf("check queued task for comment on issue %s: %w", issue.ID, err)
	}
	if hasQueued {
		return nil, &queued, nil
	}
	return nil, nil, nil
}

func (e *Engine) applyCommentActionInTx(
	ctx context.Context,
	issue *contract.Issue,
	comment *contract.IssueComment,
	action trigger.CommentAction,
	runningTask, queuedTask *contract.IssueTask,
) error {
	switch action {
	case trigger.CommentActionNone:
		return nil
	case trigger.CommentActionCoalesce:
		coalesced := appendUnique(queuedTask.CoalescedCommentIDs, comment.ID)
		updated, err := e.repo.UpdateTaskCoalescedComments(ctx, queuedTask.ID, coalesced)
		if err != nil {
			return fmt.Errorf("coalesce comment %s into task %s: %w", comment.ID, queuedTask.ID, err)
		}
		published := updated
		e.tx.AfterCommit(ctx, func(postCtx context.Context) {
			e.publisher.PublishTaskUpdated(postCtx, &published)
		})
		return nil
	case trigger.CommentActionEnqueue:
		_, err := e.EnqueueInTx(ctx, issue, issue.AssigneeID, contract.TriggerKindComment, comment.ID, false)
		return err
	case trigger.CommentActionSteer:
		taskCopy := *runningTask
		issueCopy := *issue
		commentCopy := *comment
		e.tx.AfterCommit(ctx, func(context.Context) {
			if e.jobs == nil {
				return
			}
			e.jobs.Enqueue("issue-steer:"+issueCopy.ID, func(jobCtx context.Context) error {
				return e.steerRunningTask(jobCtx, &issueCopy, &taskCopy, &commentCopy)
			})
		})
		return nil
	default:
		return nil
	}
}

func (e *Engine) steerRunningTask(
	ctx context.Context,
	issue *contract.Issue,
	task *contract.IssueTask,
	comment *contract.IssueComment,
) error {
	text := buildCommentSteerText(comment)
	err := e.runtime.Steer(ctx, task.SessionID, task.TurnID, text, comment.Files, comment.Paths)
	if err == nil {
		return nil
	}
	if !e.runtime.IsSteerRaceErr(err) {
		e.logger.WarnContext(ctx, "steer running issue task failed",
			"issue_id", issue.ID, "task_id", task.ID, "error", err)
		return nil
	}
	if txErr := e.tx.InTx(ctx, func(txCtx context.Context) error {
		latest, err := e.repo.GetIssue(txCtx, issue.ID)
		if err != nil {
			if errors.Is(err, contract.ErrIssueNotFound) {
				return nil
			}
			return fmt.Errorf("reload issue %s after steer race: %w", issue.ID, err)
		}
		if latest.ArchivedAt != nil || latest.AssigneeKind != contract.AssigneeKindAgent || latest.AssigneeID == "" {
			return nil
		}
		_, err = e.EnqueueInTx(txCtx, &latest, latest.AssigneeID, contract.TriggerKindComment, comment.ID, false)
		return err
	}); txErr != nil {
		return fmt.Errorf("fallback enqueue after steer race on issue %s: %w", issue.ID, txErr)
	}
	return nil
}

func (e *Engine) resolveInteractionTarget(ctx context.Context, issueID string) (string, string, error) {
	var sessionID string
	var agentID string
	err := e.tx.InReadTx(ctx, func(ctx context.Context) error {
		issue, err := e.repo.GetIssue(ctx, issueID)
		if err != nil {
			return fmt.Errorf("load issue %s: %w", issueID, err)
		}
		if issue.ArchivedAt != nil {
			return contract.ErrIssueArchived
		}
		if active, ok, err := e.repo.GetActiveTaskForIssue(ctx, issueID); err != nil {
			return fmt.Errorf("lookup active task for issue %s: %w", issueID, err)
		} else if ok && active.SessionID != "" {
			sessionID = active.SessionID
			agentID = active.AgentID
			return nil
		}
		latest, ok, err := e.repo.FindLatestSessionTaskByIssue(ctx, issueID)
		if err != nil {
			return fmt.Errorf("lookup latest session task for issue %s: %w", issueID, err)
		}
		if !ok || latest.SessionID == "" {
			return contract.ErrIssueTaskNotFound
		}
		sessionID = latest.SessionID
		agentID = latest.AgentID
		return nil
	})
	if err != nil {
		return "", "", fmt.Errorf("resolve interaction target for issue %s: %w", issueID, err)
	}
	return sessionID, agentID, nil
}

func (e *Engine) loadOptionalAgentContext(ctx context.Context, agentID string) optionalAgentContext {
	if agentID == "" || e.agents == nil {
		return optionalAgentContext{}
	}
	cfg, err := e.agents.GetAgent(ctx, agentID)
	if err != nil || cfg.Archived {
		return optionalAgentContext{}
	}
	out := optionalAgentContext{cfg: &cfg}
	if skills, skillsErr := e.agents.SkillsForLaunch(ctx, agentID); skillsErr == nil {
		out.skills = skills
	}
	return out
}

func (e *Engine) answerInteractionInTx(
	ctx context.Context,
	issueID, sessionID, agentID, interactionID, status, answer string,
	agentCtx optionalAgentContext,
) error {
	result, err := e.runtime.Answer(ctx, sessionID, interactionID, status, answer)
	if err != nil {
		return fmt.Errorf("answer interaction %s: %w", interactionID, err)
	}
	rt, err := e.runtime.Get(ctx, sessionID)
	if err != nil {
		return fmt.Errorf("read session %s after answer: %w", sessionID, err)
	}
	issue, err := e.repo.GetIssue(ctx, issueID)
	if err != nil {
		return fmt.Errorf("reload issue %s after answer: %w", issueID, err)
	}
	if err := e.syncPendingInteractionsInTx(ctx, &issue, rt.PendingInteractions); err != nil {
		return err
	}
	e.publishInteractionEventsAfterCommit(ctx, issueID, result.Events)

	if len(result.DetachedInteractions) > 0 {
		return e.resumeDetachedInteractionsInTx(ctx, &issue, &rt, sessionID, agentID, result.DetachedInteractions, agentCtx)
	}
	if result.Followup != nil {
		followup := result.Followup
		e.tx.AfterCommit(ctx, func(postCtx context.Context) {
			e.runFollowup(postCtx, sessionID, followup)
		})
	}
	return nil
}

func (e *Engine) syncPendingInteractionsInTx(ctx context.Context, issue *contract.Issue, pending int) error {
	if issue.PendingInteractions == pending {
		return nil
	}
	seq, err := e.repo.NextIssueListSeq(ctx)
	if err != nil {
		return fmt.Errorf("allocate issue list seq after answer: %w", err)
	}
	issue.PendingInteractions = pending
	issue.ListSeq = seq
	issue.UpdatedAt = e.clock.Now().UTC()
	updated, err := e.repo.UpdateIssue(ctx, issue)
	if err != nil {
		return fmt.Errorf("update issue %s pending interactions: %w", issue.ID, err)
	}
	*issue = updated
	publishedIssue := updated
	e.tx.AfterCommit(ctx, func(postCtx context.Context) {
		e.publisher.PublishIssueUpdated(postCtx, seq, &publishedIssue)
	})
	return nil
}

func (e *Engine) publishInteractionEventsAfterCommit(ctx context.Context, issueID string, events []contract.SessionEvent) {
	if len(events) == 0 {
		return
	}
	var targetTaskID string
	if active, ok, err := e.repo.GetActiveTaskForIssue(ctx, issueID); err == nil && ok {
		targetTaskID = active.ID
	} else if latest, ok, err := e.repo.FindLatestSessionTaskByIssue(ctx, issueID); err == nil && ok {
		targetTaskID = latest.ID
	}
	if targetTaskID == "" {
		return
	}
	e.tx.AfterCommit(ctx, func(postCtx context.Context) {
		e.publisher.PublishTaskEvents(postCtx, targetTaskID, events)
	})
}

func (e *Engine) resumeDetachedInteractionsInTx(
	ctx context.Context,
	issue *contract.Issue,
	rt *RuntimeSession,
	sessionID, agentID string,
	detached []DetachedInteraction,
	agentCtx optionalAgentContext,
) error {
	if agentCtx.cfg == nil {
		return contract.ErrIssueAssigneeUnavailable
	}
	sendIn := detachedInput(detached)
	mem := e.agents.PrepareMemoryTurn(ctx, sessionID, agentID, rt.Cwd, false)
	if mem.Commit != nil {
		e.tx.AfterCommit(ctx, mem.Commit)
	}
	sendIn.Context = mem.Reminder
	sendIn.Launch = buildRuntimeLaunch(issue.ID, sessionID, agentCtx.cfg, agentCtx.skills, mem)
	sendRes, err := e.runtime.Send(ctx, sessionID, &sendIn)
	if err != nil {
		return fmt.Errorf("resume detached interaction on session %s: %w", sessionID, err)
	}
	now := e.clock.Now().UTC()
	resumedID, err := e.ids.New()
	if err != nil {
		return fmt.Errorf("generate resumed task id: %w", err)
	}
	resumedTask := contract.IssueTask{
		ID:           resumedID.String(),
		IssueID:      issue.ID,
		AgentID:      agentID,
		SessionID:    sessionID,
		TurnID:       sendRes.TurnID,
		StartSeq:     sendRes.StartSeq,
		Status:       contract.TaskStatusRunning,
		TriggerKind:  contract.TriggerKindManual,
		Cwd:          rt.Cwd,
		WorktreePath: issue.WorktreePath,
		BranchName:   issue.BranchName,
		QueuedAt:     now,
		StartedAt:    &now,
	}
	created, err := e.repo.CreateTask(ctx, &resumedTask)
	if err != nil {
		return fmt.Errorf("create detached-resume task: %w", err)
	}
	seq, err := e.repo.NextIssueListSeq(ctx)
	if err != nil {
		return fmt.Errorf("allocate issue list seq on detached resume: %w", err)
	}
	issue.ActiveTaskID = created.ID
	issue.PendingInteractions = sendRes.Session.PendingInteractions
	issue.ListSeq = seq
	issue.LastActivityAt = now
	issue.UpdatedAt = now
	updatedIssue, err := e.repo.UpdateIssue(ctx, issue)
	if err != nil {
		return fmt.Errorf("update issue %s on detached resume: %w", issue.ID, err)
	}
	publishedIssue := updatedIssue
	publishedTask := created
	sendEvents := sendRes.Events
	followup := sendRes.Followup
	e.tx.AfterCommit(ctx, func(postCtx context.Context) {
		e.publisher.PublishIssueUpdated(postCtx, seq, &publishedIssue)
		e.publisher.PublishTaskUpdated(postCtx, &publishedTask)
		if len(sendEvents) > 0 {
			e.publisher.PublishTaskEvents(postCtx, publishedTask.ID, sendEvents)
		}
		e.runFollowup(postCtx, sessionID, followup)
	})
	return nil
}

func (e *Engine) loadIssueForWorktreeRemoval(ctx context.Context, issueID string) (contract.Issue, error) {
	var issue contract.Issue
	err := e.tx.InReadTx(ctx, func(ctx context.Context) error {
		var err error
		issue, err = e.repo.GetIssue(ctx, issueID)
		if err != nil {
			return fmt.Errorf("load issue %s for worktree removal: %w", issueID, err)
		}
		_, hasActive, err := e.repo.GetActiveTaskForIssue(ctx, issueID)
		if err != nil {
			return fmt.Errorf("check active task for worktree removal on %s: %w", issueID, err)
		}
		if hasActive {
			return contract.ErrTaskActive
		}
		return nil
	})
	if err != nil {
		return contract.Issue{}, fmt.Errorf("prepare worktree removal for %s: %w", issueID, err)
	}
	return issue, nil
}

func (e *Engine) clearIssueWorktreeInTx(ctx context.Context, issueID string) error {
	current, err := e.repo.GetIssue(ctx, issueID)
	if err != nil {
		return fmt.Errorf("reload issue %s after worktree removal: %w", issueID, err)
	}
	if _, hasActive, err := e.repo.GetActiveTaskForIssue(ctx, issueID); err != nil {
		return fmt.Errorf("recheck active task for %s: %w", issueID, err)
	} else if hasActive {
		return contract.ErrTaskActive
	}
	seq, err := e.repo.NextIssueListSeq(ctx)
	if err != nil {
		return fmt.Errorf("allocate issue list seq after worktree removal: %w", err)
	}
	current.WorktreePath = ""
	current.BranchName = ""
	current.ListSeq = seq
	current.UpdatedAt = e.clock.Now().UTC()
	updated, err := e.repo.UpdateIssue(ctx, &current)
	if err != nil {
		return fmt.Errorf("update issue %s after worktree removal: %w", issueID, err)
	}
	published := updated
	e.tx.AfterCommit(ctx, func(postCtx context.Context) {
		e.publisher.PublishIssueUpdated(postCtx, seq, &published)
	})
	return nil
}

func (e *Engine) resolveRepoHint(ctx context.Context, projectID, explicitCwd, fallback string) string {
	if strings.TrimSpace(explicitCwd) != "" {
		return explicitCwd
	}
	if projectID != "" && e.projects != nil {
		if proj, err := e.projects.GetProject(ctx, projectID); err == nil && len(proj.Resources) > 0 {
			return proj.Resources[0].Path
		}
	}
	return fallback
}

func (e *Engine) recordActivityInTx(
	ctx context.Context,
	issueID string,
	actorKind contract.ActorKind,
	actorID string,
	action string,
	details map[string]any,
	now time.Time,
) error {
	payload := "{}"
	if len(details) > 0 {
		raw, err := json.Marshal(details)
		if err != nil {
			return fmt.Errorf("marshal activity details: %w", err)
		}
		payload = string(raw)
	}
	actID, err := e.ids.New()
	if err != nil {
		return fmt.Errorf("generate activity id: %w", err)
	}
	item := contract.IssueActivity{
		ID:        actID.String(),
		IssueID:   issueID,
		ActorKind: actorKind,
		ActorID:   actorID,
		Action:    action,
		Details:   payload,
		CreatedAt: now,
	}
	created, err := e.repo.CreateActivity(ctx, &item)
	if err != nil {
		return fmt.Errorf("create activity %s for issue %s: %w", action, issueID, err)
	}
	published := created
	e.tx.AfterCommit(ctx, func(postCtx context.Context) {
		e.publisher.PublishActivityCreated(postCtx, &published)
	})
	return nil
}

func (e *Engine) runFollowup(ctx context.Context, sessionID string, followup Followup) {
	if followup == nil {
		return
	}
	if err := followup(ctx); err != nil {
		e.logger.WarnContext(ctx, "issue runtime followup failed", "session_id", sessionID, "error", err)
	}
}

func (e *Engine) releaseLockAndWake(taskID, agentID string) {
	waiters := e.locks.releaseForTask(taskID)
	seen := make(map[string]struct{}, len(waiters)+1)
	if agentID != "" {
		seen[agentID] = struct{}{}
		e.scheduleAgent(agentID)
	}
	for _, waiter := range waiters {
		if _, ok := seen[waiter]; ok {
			continue
		}
		seen[waiter] = struct{}{}
		e.scheduleAgent(waiter)
	}
}

func errorCodeFromErr(err error) *int32 {
	if err == nil {
		return nil
	}
	if coded, ok := errs.Find(err); ok {
		code := int32(coded.Code())
		return &code
	}
	return nil
}

func appendUnique(items []string, value string) []string {
	if slices.Contains(items, value) {
		return items
	}
	return append(items, value)
}
