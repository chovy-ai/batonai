package execution

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"slices"
	"strings"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/modules/issue/contract"
)

type turnPayload struct {
	ID     string              `json:"turn_id"`
	Status contract.TurnStatus `json:"status"`
	Reason *struct {
		Code int32  `json:"code"`
		Msg  string `json:"msg"`
	} `json:"reason,omitempty"`
}

// OnEvents handles committed agentrun session events inside the runtime callback's SQLite transaction.
func (e *Engine) OnEvents(ctx context.Context, rt *RuntimeSession, events []contract.SessionEvent) error {
	return e.onEvents(ctx, rt, events, true)
}

// RecoverAll runs during daemon startup to reconcile interrupted agentrun sessions and in-flight issue tasks.
func (e *Engine) RecoverAll(ctx context.Context) error {
	sessions, err := e.runtime.ListRecoverable(ctx)
	if err != nil {
		return fmt.Errorf("list recoverable issue sessions: %w", err)
	}
	for i := range sessions {
		if err := e.recoverRuntimeSession(ctx, sessions[i].ID); err != nil {
			return err
		}
	}
	return e.failOrphanedUnfinishedTasks(ctx)
}

// DispatchQueued runs after httpserver startup to wake all agents that have queued tasks waiting.
func (e *Engine) DispatchQueued(ctx context.Context) error {
	var queuedAgents []string
	if err := e.tx.InReadTx(ctx, func(readCtx context.Context) error {
		var err error
		queuedAgents, err = e.repo.ListDistinctQueuedAgentIDs(readCtx)
		if err != nil {
			return fmt.Errorf("list distinct queued agents: %w", err)
		}
		return nil
	}); err != nil {
		return fmt.Errorf("list queued issue agents: %w", err)
	}
	for _, agentID := range queuedAgents {
		e.scheduleAgent(agentID)
	}
	return nil
}

func (e *Engine) onEvents(ctx context.Context, rt *RuntimeSession, events []contract.SessionEvent, wakeAfterCommit bool) error {
	if rt == nil || len(events) == 0 {
		return nil
	}
	issue, ok, err := e.loadIssueForEventsInTx(ctx, rt.OwnerID)
	if err != nil || !ok {
		return err
	}

	task, hasTask, err := e.lookupTaskForEventsInTx(ctx, rt.OwnerID, events)
	if err != nil {
		return err
	}
	if hasTask {
		taskID := task.ID
		copiedEvents := events
		e.tx.AfterCommit(ctx, func(postCtx context.Context) {
			e.publisher.PublishTaskEvents(postCtx, taskID, copiedEvents)
		})
	}

	issueChanged := issue.PendingInteractions != rt.PendingInteractions
	if issueChanged {
		issue.PendingInteractions = rt.PendingInteractions
	}

	var taskPtr *contract.IssueTask
	if hasTask {
		taskPtr = &task
	}
	settledChanged, err := e.processCompletedTurnsInTx(ctx, &issue, taskPtr, rt, events, wakeAfterCommit)
	if err != nil {
		return err
	}
	if issueChanged || settledChanged {
		return e.saveIssueAfterEventsInTx(ctx, &issue)
	}
	return nil
}

func (e *Engine) loadIssueForEventsInTx(ctx context.Context, issueID string) (contract.Issue, bool, error) {
	issue, err := e.repo.GetIssue(ctx, issueID)
	if err != nil {
		if errors.Is(err, contract.ErrIssueNotFound) {
			return contract.Issue{}, false, nil
		}
		return contract.Issue{}, false, fmt.Errorf("load issue %s for runtime events: %w", issueID, err)
	}
	return issue, true, nil
}

func (e *Engine) lookupTaskForEventsInTx(ctx context.Context, issueID string, events []contract.SessionEvent) (contract.IssueTask, bool, error) {
	if turnID := findTurnID(events); turnID != "" {
		found, ok, err := e.repo.GetTaskByTurnID(ctx, turnID)
		if err != nil {
			return contract.IssueTask{}, false, fmt.Errorf("lookup task for turn %s: %w", turnID, err)
		}
		if ok {
			return found, true, nil
		}
	}
	found, ok, err := e.repo.GetActiveTaskForIssue(ctx, issueID)
	if err != nil {
		return contract.IssueTask{}, false, fmt.Errorf("lookup active task for issue %s: %w", issueID, err)
	}
	return found, ok, nil
}

func (e *Engine) processCompletedTurnsInTx(
	ctx context.Context,
	issue *contract.Issue,
	task *contract.IssueTask,
	rt *RuntimeSession,
	events []contract.SessionEvent,
	wakeAfterCommit bool,
) (bool, error) {
	changed := false
	for i := range events {
		if events[i].Type != contract.EventTurnCompleted {
			continue
		}
		var turn turnPayload
		if err := json.Unmarshal(events[i].Payload, &turn); err != nil {
			return false, fmt.Errorf("decode turn.completed payload: %w", err)
		}
		targetTask, ok, err := e.resolveTaskForTurnInTx(ctx, task, turn.ID)
		if err != nil {
			return false, err
		}
		if !ok || !isTaskInFlight(targetTask.Status) {
			continue
		}
		task = &targetTask
		settledChanged, err := e.settleTaskInTx(ctx, issue, task, &turn, rt, wakeAfterCommit)
		if err != nil {
			return false, err
		}
		if settledChanged {
			changed = true
		}
	}
	return changed, nil
}

func (e *Engine) resolveTaskForTurnInTx(ctx context.Context, current *contract.IssueTask, turnID string) (contract.IssueTask, bool, error) {
	if current != nil {
		return *current, true, nil
	}
	if turnID == "" {
		return contract.IssueTask{}, false, nil
	}
	found, ok, err := e.repo.GetTaskByTurnID(ctx, turnID)
	if err != nil {
		return contract.IssueTask{}, false, fmt.Errorf("lookup task by completed turn %s: %w", turnID, err)
	}
	return found, ok, nil
}

func (e *Engine) saveIssueAfterEventsInTx(ctx context.Context, issue *contract.Issue) error {
	seq, err := e.repo.NextIssueListSeq(ctx)
	if err != nil {
		return fmt.Errorf("allocate issue list seq after runtime events: %w", err)
	}
	now := e.clock.Now().UTC()
	issue.ListSeq = seq
	issue.LastActivityAt = now
	issue.UpdatedAt = now
	updated, err := e.repo.UpdateIssue(ctx, issue)
	if err != nil {
		return fmt.Errorf("save issue %s after runtime events: %w", issue.ID, err)
	}
	published := updated
	e.tx.AfterCommit(ctx, func(postCtx context.Context) {
		e.publisher.PublishIssueUpdated(postCtx, seq, &published)
	})
	return nil
}

func (e *Engine) settleTaskInTx(
	ctx context.Context,
	issue *contract.Issue,
	task *contract.IssueTask,
	turn *turnPayload,
	rt *RuntimeSession,
	wakeAfterCommit bool,
) (bool, error) {
	now := e.clock.Now().UTC()
	finalStatus, activityAction := classifyTurnOutcome(turn.Status)

	task.Status = finalStatus
	task.EndedAt = &now
	if turn.Reason != nil {
		code := turn.Reason.Code
		task.ErrorCode = &code
		task.ErrorMsg = turn.Reason.Msg
	}

	if finalStatus == contract.TaskStatusCompleted {
		if err := e.postFallbackSummaryCommentInTx(ctx, issue.ID, task, rt.ID, turn.ID); err != nil {
			return false, err
		}
	}

	finished, err := e.repo.FinishTask(ctx, task)
	if err != nil {
		return false, fmt.Errorf("finish task %s: %w", task.ID, err)
	}
	*task = finished

	issueChanged := clearActiveTaskOnIssue(issue, task.ID, rt.PendingInteractions)
	autoSettled, err := e.maybeAutoSettleInReviewInTx(ctx, issue, task, finalStatus, now)
	if err != nil {
		return false, err
	}
	if autoSettled {
		issueChanged = true
	}

	details := map[string]any{
		"task_id":  task.ID,
		"agent_id": task.AgentID,
	}
	if task.ErrorMsg != "" {
		details["error"] = task.ErrorMsg
	}
	if err := e.recordActivityInTx(ctx, issue.ID, contract.ActorKindAgent, task.AgentID, activityAction, details, now); err != nil {
		return false, err
	}

	publishedTask := finished
	taskID := task.ID
	agentID := task.AgentID
	e.tx.AfterCommit(ctx, func(postCtx context.Context) {
		e.publisher.PublishTaskUpdated(postCtx, &publishedTask)
		if wakeAfterCommit {
			e.releaseLockAndWake(taskID, agentID)
		}
	})
	return issueChanged, nil
}

func (e *Engine) postFallbackSummaryCommentInTx(
	ctx context.Context,
	issueID string,
	task *contract.IssueTask,
	sessionID, turnID string,
) error {
	assistantText := e.extractAssistantTurnText(ctx, sessionID, turnID)
	if assistantText != "" {
		task.ResultSummary = excerpt(assistantText, 400)
	}
	commentCount, err := e.repo.CountCommentsBySourceTask(ctx, task.ID)
	if err != nil {
		return fmt.Errorf("count comments for task %s: %w", task.ID, err)
	}
	if commentCount > 0 || assistantText == "" {
		return nil
	}
	cp := e.commentPort()
	if cp == nil {
		return nil
	}
	if _, err := cp.CreateSystemOrAgentCommentInTx(ctx, &contract.CreateCommentInput{
		IssueID:      issueID,
		AuthorKind:   contract.ActorKindAgent,
		AuthorID:     task.AgentID,
		SourceTaskID: task.ID,
		Content:      assistantText,
	}); err != nil {
		return fmt.Errorf("create fallback agent comment for task %s: %w", task.ID, err)
	}
	return nil
}

func (e *Engine) maybeAutoSettleInReviewInTx(
	ctx context.Context,
	issue *contract.Issue,
	task *contract.IssueTask,
	finalStatus contract.TaskStatus,
	now time.Time,
) (bool, error) {
	if finalStatus != contract.TaskStatusCompleted ||
		task.StatusOwnedRevision <= 0 ||
		issue.Status != contract.StatusInProgress ||
		issue.StatusRevision != task.StatusOwnedRevision {
		return false, nil
	}
	prev := issue.Status
	issue.Status = contract.StatusInReview
	issue.StatusRevision++
	issue.Revision++
	if err := e.recordActivityInTx(ctx, issue.ID, contract.ActorKindAgent, task.AgentID, contract.ActionStatusChanged, map[string]any{
		"from":    prev,
		"to":      issue.Status,
		"task_id": task.ID,
	}, now); err != nil {
		return false, err
	}
	return true, nil
}

func (e *Engine) extractAssistantTurnText(ctx context.Context, sessionID, turnID string) string {
	if sessionID == "" || turnID == "" || e.runtime == nil {
		return ""
	}
	tc, err := e.runtime.ReadTurn(ctx, sessionID, turnID)
	if err != nil {
		return ""
	}
	for i := range slices.Backward(tc.Messages) {
		msg := &tc.Messages[i]
		if msg.Role != "assistant" {
			continue
		}
		if text := strings.TrimSpace(msg.Text); text != "" {
			return text
		}
	}
	return ""
}

func (e *Engine) recoverRuntimeSession(ctx context.Context, sessionID string) error {
	if err := e.tx.InTx(ctx, func(txCtx context.Context) error {
		events, err := e.runtime.Recover(txCtx, sessionID)
		if err != nil {
			return fmt.Errorf("recover issue runtime session %s: %w", sessionID, err)
		}
		if len(events) == 0 {
			return nil
		}
		updated, err := e.runtime.Get(txCtx, sessionID)
		if err != nil {
			return fmt.Errorf("reload recovered issue runtime session %s: %w", sessionID, err)
		}
		return e.onEvents(txCtx, &updated, events, false)
	}); err != nil {
		return fmt.Errorf("recover issue session %s: %w", sessionID, err)
	}
	return nil
}

func (e *Engine) failOrphanedUnfinishedTasks(ctx context.Context) error {
	restartCode := e.runtime.DaemonRestartedCode()
	err := e.tx.InTx(ctx, func(txCtx context.Context) error {
		unfinished, err := e.repo.ListUnfinishedTasks(txCtx)
		if err != nil {
			return fmt.Errorf("list unfinished issue tasks: %w", err)
		}
		now := e.clock.Now().UTC()
		for i := range unfinished {
			if err := e.failOrphanedTaskInTx(txCtx, &unfinished[i], restartCode, now); err != nil {
				return err
			}
		}
		return nil
	})
	if err != nil {
		return fmt.Errorf("reconcile unfinished issue tasks: %w", err)
	}
	return nil
}

func (e *Engine) failOrphanedTaskInTx(ctx context.Context, task *contract.IssueTask, restartCode int32, now time.Time) error {
	if !isTaskInFlight(task.Status) {
		return nil
	}
	task.Status = contract.TaskStatusFailed
	code := restartCode
	task.ErrorCode = &code
	task.ErrorMsg = "daemon restarted"
	task.EndedAt = &now
	finished, err := e.repo.FinishTask(ctx, task)
	if err != nil {
		return fmt.Errorf("fail orphaned task %s: %w", task.ID, err)
	}
	if err := e.clearOrphanedActiveTaskInTx(ctx, task.IssueID, task.ID, now); err != nil {
		return err
	}
	pubTask := finished
	e.tx.AfterCommit(ctx, func(postCtx context.Context) {
		e.publisher.PublishTaskUpdated(postCtx, &pubTask)
	})
	return nil
}

func (e *Engine) clearOrphanedActiveTaskInTx(ctx context.Context, issueID, taskID string, now time.Time) error {
	issue, err := e.repo.GetIssue(ctx, issueID)
	if err != nil {
		if errors.Is(err, contract.ErrIssueNotFound) {
			return nil
		}
		return fmt.Errorf("load issue %s during recovery: %w", issueID, err)
	}
	if issue.ActiveTaskID != taskID {
		return nil
	}
	seq, err := e.repo.NextIssueListSeq(ctx)
	if err != nil {
		return fmt.Errorf("allocate issue list seq during recovery: %w", err)
	}
	issue.ActiveTaskID = ""
	issue.ListSeq = seq
	issue.UpdatedAt = now
	updated, err := e.repo.UpdateIssue(ctx, &issue)
	if err != nil {
		return fmt.Errorf("clear orphaned active task on issue %s: %w", issueID, err)
	}
	pubIssue := updated
	e.tx.AfterCommit(ctx, func(postCtx context.Context) {
		e.publisher.PublishIssueUpdated(postCtx, seq, &pubIssue)
	})
	return nil
}

func classifyTurnOutcome(status contract.TurnStatus) (contract.TaskStatus, string) {
	switch status {
	case contract.TurnStatusCompleted:
		return contract.TaskStatusCompleted, contract.ActionTaskCompleted
	case contract.TurnStatusInterrupted:
		return contract.TaskStatusCancelled, contract.ActionTaskCancelled
	case contract.TurnStatusFailed, contract.TurnStatusRunning:
		return contract.TaskStatusFailed, contract.ActionTaskFailed
	default:
		return contract.TaskStatusFailed, contract.ActionTaskFailed
	}
}

func clearActiveTaskOnIssue(issue *contract.Issue, taskID string, pendingInteractions int) bool {
	changed := false
	if issue.ActiveTaskID == taskID {
		issue.ActiveTaskID = ""
		changed = true
	}
	if issue.PendingInteractions != pendingInteractions {
		issue.PendingInteractions = pendingInteractions
		changed = true
	}
	return changed
}

func findTurnID(events []contract.SessionEvent) string {
	for i := range events {
		if events[i].TurnID != "" {
			return events[i].TurnID
		}
	}
	return ""
}

func isTaskInFlight(status contract.TaskStatus) bool {
	return status == contract.TaskStatusPreparing || status == contract.TaskStatusRunning
}
