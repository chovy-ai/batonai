package execution

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/modules/issue/contract"
)

type preparedWorkspace struct {
	cwd          string
	worktreePath string
	branchName   string
	realPathLock string // non-empty when an in_place lock was acquired for this task
}

type preparedRun struct {
	agent      AgentConfig
	skills     []AgentSkill
	workspace  preparedWorkspace
	promptText string
	files      []contract.FileRef
	paths      []contract.PathRef
	issue      contract.Issue
}

type taskPromptContext struct {
	issue           contract.Issue
	issueFiles      []contract.FileRef
	issueLabels     []contract.IssueLabel
	triggerComments []contract.IssueComment
	commentFiles    []contract.FileRef
	commentPaths    []contract.PathRef
}

// DrainAgent claims queued tasks for an agent up to its MaxConcurrentTasks limit and executes
// the three-stage prepare/launch pipeline without holding any SQLite write lock across I/O.
func (e *Engine) DrainAgent(ctx context.Context, agentID string) error {
	if agentID == "" {
		return nil
	}
	agentCfg, err := e.agents.GetAgent(ctx, agentID)
	if err != nil {
		e.logger.WarnContext(ctx, "drain issue agent: load agent failed", "agent_id", agentID, "error", err)
		return nil
	}
	if agentCfg.Archived {
		e.failAllQueuedForUnavailableAgent(ctx, agentID, contract.ErrIssueAssigneeUnavailable)
		return nil
	}
	limit := agentCfg.MaxConcurrentTasks
	if limit <= 0 {
		limit = defaultMaxConcurrentTasks
	}

	for {
		claimed, ok, err := e.claimNextTask(ctx, agentID, limit)
		if err != nil {
			return err
		}
		if !ok {
			return nil
		}
		if !e.prepareAndLaunchTask(ctx, &claimed, &agentCfg) {
			return nil
		}
	}
}

func (e *Engine) scheduleAgent(agentID string) {
	if agentID == "" || e.jobs == nil {
		return
	}
	e.jobs.Enqueue("issue-agent:"+agentID, func(ctx context.Context) error {
		return e.DrainAgent(ctx, agentID)
	})
}

func (e *Engine) failAllQueuedForUnavailableAgent(ctx context.Context, agentID string, cause error) {
	var queued []contract.IssueTask
	if err := e.tx.InReadTx(ctx, func(ctx context.Context) error {
		var err error
		queued, err = e.repo.ListQueuedTasksByAgent(ctx, agentID)
		if err != nil {
			return fmt.Errorf("list queued tasks for unavailable agent %s: %w", agentID, err)
		}
		return nil
	}); err != nil {
		return
	}
	for i := range queued {
		e.failPreparedTask(ctx, &queued[i], cause)
	}
}

// Stage 1: short WriteTx to atomically claim one queued task (queued -> preparing) while respecting
// agent concurrency and per-issue single-active-task constraints.
func (e *Engine) claimNextTask(ctx context.Context, agentID string, limit int) (contract.IssueTask, bool, error) {
	var claimed contract.IssueTask
	var ok bool
	err := e.tx.InTx(ctx, func(txCtx context.Context) error {
		activeCount, err := e.repo.CountActiveTasksByAgent(txCtx, agentID)
		if err != nil {
			return fmt.Errorf("count active tasks for agent %s: %w", agentID, err)
		}
		if activeCount >= limit {
			return nil
		}
		queued, err := e.repo.ListQueuedTasksByAgent(txCtx, agentID)
		if err != nil {
			return fmt.Errorf("list queued tasks for agent %s: %w", agentID, err)
		}
		item, found, err := e.claimFirstEligibleInTx(txCtx, queued)
		if err != nil {
			return err
		}
		claimed = item
		ok = found
		return nil
	})
	if err != nil {
		return contract.IssueTask{}, false, fmt.Errorf("claim next task transaction: %w", err)
	}
	return claimed, ok, nil
}

func (e *Engine) claimFirstEligibleInTx(ctx context.Context, queued []contract.IssueTask) (contract.IssueTask, bool, error) {
	for i := range queued {
		candidate := queued[i]
		_, hasActive, err := e.repo.GetActiveTaskForIssue(ctx, candidate.IssueID)
		if err != nil {
			return contract.IssueTask{}, false, fmt.Errorf("check active task for issue %s: %w", candidate.IssueID, err)
		}
		if hasActive {
			continue
		}
		ok, err := e.repo.ClaimQueuedTask(ctx, candidate.ID)
		if err != nil {
			return contract.IssueTask{}, false, fmt.Errorf("claim queued task %s: %w", candidate.ID, err)
		}
		if !ok {
			continue
		}
		candidate.Status = contract.TaskStatusPreparing
		published := candidate
		e.tx.AfterCommit(ctx, func(postCtx context.Context) {
			e.publisher.PublishTaskUpdated(postCtx, &published)
		})
		return candidate, true, nil
	}
	return contract.IssueTask{}, false, nil
}

// Stage 2 (off-tx I/O) + Stage 3 (WriteTx commit) for one claimed task.
// Returns true if DrainAgent may attempt to claim another task, false if this task was requeued due to lock contention.
func (e *Engine) prepareAndLaunchTask(ctx context.Context, task *contract.IssueTask, agentCfg *AgentConfig) bool {
	prep, deferred, err := e.prepareOffTx(ctx, task, agentCfg)
	if deferred {
		e.requeuePreparingTask(ctx, task)
		return false
	}
	if err != nil {
		e.failPreparedTask(ctx, task, err)
		return true
	}

	if err := e.launchInTx(ctx, task, prep); err != nil {
		if prep.workspace.realPathLock != "" {
			e.releaseLockAndWake(task.ID, "")
		}
		e.failPreparedTask(ctx, task, err)
		return true
	}
	return true
}

func (e *Engine) prepareOffTx(
	ctx context.Context,
	task *contract.IssueTask,
	agentCfg *AgentConfig,
) (*preparedRun, bool, error) {
	promptCtx, err := e.loadTaskPromptContext(ctx, task)
	if err != nil {
		return nil, false, err
	}
	skills, err := e.agents.SkillsForLaunch(ctx, agentCfg.ID)
	if err != nil {
		return nil, false, fmt.Errorf("load launch skills for agent %s: %w", agentCfg.ID, err)
	}

	proj := e.loadOptionalProject(ctx, promptCtx.issue.ProjectID)
	ws, deferred, err := e.prepareWorkspaceOffTx(ctx, task, &promptCtx.issue, proj)
	if deferred || err != nil {
		return nil, deferred, err
	}

	promptText, files, paths := assembleTaskPrompt(task, &promptCtx, proj)
	return &preparedRun{
		agent:      *agentCfg,
		skills:     skills,
		workspace:  ws,
		promptText: promptText,
		files:      files,
		paths:      paths,
		issue:      promptCtx.issue,
	}, false, nil
}

func (e *Engine) loadTaskPromptContext(ctx context.Context, task *contract.IssueTask) (taskPromptContext, error) {
	var out taskPromptContext
	err := e.tx.InReadTx(ctx, func(readCtx context.Context) error {
		issue, err := e.repo.GetIssue(readCtx, task.IssueID)
		if err != nil {
			return fmt.Errorf("load issue %s for task preparation: %w", task.IssueID, err)
		}
		if issue.ArchivedAt != nil {
			return contract.ErrIssueArchived
		}
		issueFiles, err := e.repo.ListIssueFiles(readCtx, issue.ID)
		if err != nil {
			return fmt.Errorf("list issue files %s: %w", issue.ID, err)
		}
		issueLabels, err := e.repo.ListIssueLabels(readCtx, issue.ID)
		if err != nil {
			return fmt.Errorf("list issue labels %s: %w", issue.ID, err)
		}
		out.issue = issue
		out.issueFiles = issueFiles
		out.issueLabels = issueLabels
		return e.loadTriggerCommentsInReadTx(readCtx, task, &out)
	})
	if err != nil {
		return taskPromptContext{}, fmt.Errorf("load task prompt context: %w", err)
	}
	return out, nil
}

func (e *Engine) loadTriggerCommentsInReadTx(ctx context.Context, task *contract.IssueTask, out *taskPromptContext) error {
	for _, cid := range collectTaskCommentIDs(task) {
		c, err := e.repo.GetComment(ctx, cid)
		if err != nil {
			if errors.Is(err, contract.ErrIssueCommentNotFound) {
				continue
			}
			return fmt.Errorf("load trigger comment %s: %w", cid, err)
		}
		if c.DeletedAt != nil {
			continue
		}
		files, err := e.repo.ListCommentFiles(ctx, cid)
		if err != nil {
			return fmt.Errorf("list files for comment %s: %w", cid, err)
		}
		c.Files = files
		out.triggerComments = append(out.triggerComments, c)
		out.commentFiles = append(out.commentFiles, files...)
		out.commentPaths = append(out.commentPaths, c.Paths...)
	}
	return nil
}

func (e *Engine) loadOptionalProject(ctx context.Context, projectID string) *ProjectInfo {
	if projectID == "" || e.projects == nil {
		return nil
	}
	info, err := e.projects.GetProject(ctx, projectID)
	if err != nil {
		return nil
	}
	return &info
}

func assembleTaskPrompt(
	task *contract.IssueTask,
	ctxData *taskPromptContext,
	proj *ProjectInfo,
) (string, []contract.FileRef, []contract.PathRef) {
	if task.TriggerKind == contract.TriggerKindComment && len(ctxData.triggerComments) > 0 {
		return buildCommentPrompt(&ctxData.issue, ctxData.triggerComments),
			dedupeFiles(ctxData.commentFiles),
			dedupePaths(ctxData.commentPaths)
	}
	return buildInitialPrompt(&ctxData.issue, ctxData.issueLabels, ctxData.issueFiles, ctxData.issue.Paths, proj),
		dedupeFiles(ctxData.issueFiles),
		dedupePaths(ctxData.issue.Paths)
}

func (e *Engine) prepareWorkspaceOffTx(
	ctx context.Context,
	task *contract.IssueTask,
	issue *contract.Issue,
	proj *ProjectInfo,
) (preparedWorkspace, bool, error) {
	var targetDir string
	executionMode := "worktree"

	switch {
	case strings.TrimSpace(issue.Cwd) != "":
		targetDir = strings.TrimSpace(issue.Cwd)
		executionMode = "worktree"
	case proj != nil && len(proj.Resources) > 0:
		targetDir = strings.TrimSpace(proj.Resources[0].Path)
		if proj.Resources[0].ExecutionMode != "" {
			executionMode = proj.Resources[0].ExecutionMode
		}
	default:
		wsDir, err := e.worktrees.EnsureIssueWorkspace(issue.ID)
		if err != nil {
			return preparedWorkspace{}, false, fmt.Errorf("ensure default issue workspace: %w", err)
		}
		return preparedWorkspace{cwd: wsDir}, false, nil
	}

	if strings.TrimSpace(issue.Cwd) != "" {
		probe, err := e.worktrees.Probe(ctx, targetDir)
		if err != nil {
			return preparedWorkspace{}, false, fmt.Errorf("probe issue cwd %s: %w", targetDir, err)
		}
		if !probe.IsGitRepo || !probe.HasHead {
			executionMode = "in_place"
		}
	}

	if executionMode == "in_place" {
		canonical, err := e.worktrees.CanonicalPath(targetDir)
		if err != nil {
			return preparedWorkspace{}, false, fmt.Errorf("canonicalize in_place path %s: %w", targetDir, err)
		}
		if !e.locks.tryAcquire(canonical, task.ID, task.AgentID) {
			return preparedWorkspace{}, true, nil
		}
		return preparedWorkspace{
			cwd:          canonical,
			realPathLock: canonical,
		}, false, nil
	}

	branchName := fmt.Sprintf("baton/issue-%d", issue.Number)
	wt, err := e.worktrees.Ensure(ctx, targetDir, issue.ID, branchName)
	if err != nil {
		return preparedWorkspace{}, false, fmt.Errorf("ensure git worktree for issue %s: %w", issue.ID, err)
	}
	return preparedWorkspace{
		cwd:          wt.WorkDir,
		worktreePath: wt.WorktreeRoot,
		branchName:   wt.BranchName,
	}, false, nil
}

// Stage 3: WriteTx to verify the task is still preparing, create/reuse runtime session,
// invoke agentrun.Send, transition todo -> in_progress (recording StatusOwnedRevision),
// and schedule Followup + real-time push in AfterCommit.
func (e *Engine) launchInTx(ctx context.Context, task *contract.IssueTask, prep *preparedRun) error {
	if err := e.tx.InTx(ctx, func(txCtx context.Context) error {
		return e.executeLaunchInTx(txCtx, task, prep)
	}); err != nil {
		return fmt.Errorf("launch issue task %s transaction: %w", task.ID, err)
	}
	return nil
}

func (e *Engine) executeLaunchInTx(ctx context.Context, task *contract.IssueTask, prep *preparedRun) error {
	currentTask, err := e.repo.GetTask(ctx, task.ID)
	if err != nil {
		return fmt.Errorf("reload task %s: %w", task.ID, err)
	}
	if currentTask.Status != contract.TaskStatusPreparing {
		if prep.workspace.realPathLock != "" {
			e.tx.AfterCommit(ctx, func(context.Context) {
				e.releaseLockAndWake(task.ID, task.AgentID)
			})
		}
		return nil
	}

	issue, err := e.repo.GetIssue(ctx, task.IssueID)
	if err != nil {
		return fmt.Errorf("reload issue %s: %w", task.IssueID, err)
	}
	if issue.ArchivedAt != nil {
		return contract.ErrIssueArchived
	}

	sessionID, created, err := e.resolveOrCreateSessionInTx(ctx, &issue, &currentTask, prep)
	if err != nil {
		return err
	}
	mem := e.agents.PrepareMemoryTurn(ctx, sessionID, prep.agent.ID, prep.workspace.cwd, created)
	if mem.Commit != nil {
		e.tx.AfterCommit(ctx, mem.Commit)
	}
	launch := buildRuntimeLaunch(issue.ID, sessionID, &prep.agent, prep.skills, mem)
	sendRes, err := e.runtime.Send(ctx, sessionID, &RuntimeSendInput{
		Text:    prep.promptText,
		Context: mem.Reminder,
		Files:   prep.files,
		Paths:   prep.paths,
		Launch:  launch,
	})
	if err != nil {
		return fmt.Errorf("send runtime turn for issue %s: %w", issue.ID, err)
	}

	return e.commitLaunchedTaskInTx(ctx, &issue, &currentTask, sessionID, prep, &sendRes)
}

func (e *Engine) resolveOrCreateSessionInTx(
	ctx context.Context,
	issue *contract.Issue,
	currentTask *contract.IssueTask,
	prep *preparedRun,
) (string, bool, error) {
	if !currentTask.ForceFreshSession {
		prev, ok, err := e.repo.FindReusableSessionTask(ctx, issue.ID, currentTask.AgentID, prep.workspace.cwd)
		if err != nil {
			return "", false, fmt.Errorf("find reusable session for issue %s: %w", issue.ID, err)
		}
		if ok && prev.SessionID != "" {
			if _, getErr := e.runtime.Get(ctx, prev.SessionID); getErr == nil {
				return prev.SessionID, false, nil
			}
		}
	}
	rt, err := e.runtime.Create(ctx, issue.ID, prep.agent.ID, prep.agent.Provider, prep.workspace.cwd, &prep.agent)
	if err != nil {
		return "", false, fmt.Errorf("create runtime session for issue %s: %w", issue.ID, err)
	}
	return rt.ID, true, nil
}

func (e *Engine) commitLaunchedTaskInTx(
	ctx context.Context,
	issue *contract.Issue,
	currentTask *contract.IssueTask,
	sessionID string,
	prep *preparedRun,
	sendRes *RuntimeSendResult,
) error {
	now := e.clock.Now().UTC()
	prevStatus := issue.Status
	var statusOwnedRev int64
	if issue.Status == contract.StatusTodo {
		issue.Status = contract.StatusInProgress
		issue.StatusRevision++
		issue.Revision++
		statusOwnedRev = issue.StatusRevision
	}
	seq, err := e.repo.NextIssueListSeq(ctx)
	if err != nil {
		return fmt.Errorf("allocate issue list seq for running task: %w", err)
	}
	issue.ActiveTaskID = currentTask.ID
	issue.PendingInteractions = sendRes.Session.PendingInteractions
	if prep.workspace.worktreePath != "" {
		issue.WorktreePath = prep.workspace.worktreePath
		issue.BranchName = prep.workspace.branchName
	}
	issue.ListSeq = seq
	issue.LastActivityAt = now
	issue.UpdatedAt = now
	updatedIssue, err := e.repo.UpdateIssue(ctx, issue)
	if err != nil {
		return fmt.Errorf("update issue %s for running task: %w", issue.ID, err)
	}

	currentTask.SessionID = sessionID
	currentTask.TurnID = sendRes.TurnID
	currentTask.StartSeq = sendRes.StartSeq
	currentTask.Status = contract.TaskStatusRunning
	currentTask.StatusOwnedRevision = statusOwnedRev
	currentTask.Cwd = prep.workspace.cwd
	currentTask.WorktreePath = prep.workspace.worktreePath
	currentTask.BranchName = prep.workspace.branchName
	currentTask.PromptSnapshot = prep.promptText
	currentTask.StartedAt = &now
	runningTask, err := e.repo.MarkTaskRunning(ctx, currentTask)
	if err != nil {
		return fmt.Errorf("mark task %s running: %w", currentTask.ID, err)
	}

	if err := e.recordLaunchActivitiesInTx(ctx, &updatedIssue, &runningTask, prevStatus, sessionID, sendRes.TurnID, now); err != nil {
		return err
	}

	publishedIssue := updatedIssue
	publishedTask := runningTask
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

func (e *Engine) recordLaunchActivitiesInTx(
	ctx context.Context,
	updatedIssue *contract.Issue,
	runningTask *contract.IssueTask,
	prevStatus, sessionID, turnID string,
	now time.Time,
) error {
	if prevStatus != updatedIssue.Status {
		if err := e.recordActivityInTx(ctx, updatedIssue.ID, contract.ActorKindAgent, runningTask.AgentID, contract.ActionStatusChanged, map[string]any{
			"from":    prevStatus,
			"to":      updatedIssue.Status,
			"task_id": runningTask.ID,
		}, now); err != nil {
			return err
		}
	}
	return e.recordActivityInTx(ctx, updatedIssue.ID, contract.ActorKindAgent, runningTask.AgentID, contract.ActionTaskStarted, map[string]any{
		"task_id":    runningTask.ID,
		"session_id": sessionID,
		"turn_id":    turnID,
	}, now)
}

func (e *Engine) requeuePreparingTask(ctx context.Context, task *contract.IssueTask) {
	err := e.tx.InTx(ctx, func(txCtx context.Context) error {
		ok, err := e.repo.RequeuePreparingTask(txCtx, task.ID)
		if err != nil {
			return fmt.Errorf("requeue preparing task %s: %w", task.ID, err)
		}
		if !ok {
			return nil
		}
		requeued := *task
		requeued.Status = contract.TaskStatusQueued
		e.tx.AfterCommit(txCtx, func(postCtx context.Context) {
			e.publisher.PublishTaskUpdated(postCtx, &requeued)
		})
		return nil
	})
	if err != nil {
		e.logger.WarnContext(ctx, "requeue preparing task failed", "task_id", task.ID, "error", err)
	}
}

func (e *Engine) failPreparedTask(ctx context.Context, task *contract.IssueTask, cause error) {
	now := e.clock.Now().UTC()
	err := e.tx.InTx(ctx, func(txCtx context.Context) error {
		current, err := e.repo.GetTask(txCtx, task.ID)
		if err != nil {
			return fmt.Errorf("reload task %s to mark failed: %w", task.ID, err)
		}
		if current.Status != contract.TaskStatusQueued && current.Status != contract.TaskStatusPreparing {
			return nil
		}
		current.Status = contract.TaskStatusFailed
		current.ErrorCode = errorCodeFromErr(cause)
		current.ErrorMsg = cause.Error()
		current.EndedAt = &now
		finished, err := e.repo.FinishTask(txCtx, &current)
		if err != nil {
			return fmt.Errorf("finish failed task %s: %w", task.ID, err)
		}
		if err := e.recordActivityInTx(txCtx, current.IssueID, contract.ActorKindSystem, "", contract.ActionTaskFailed, map[string]any{
			"task_id": current.ID,
			"error":   cause.Error(),
		}, now); err != nil {
			return err
		}
		published := finished
		taskID := current.ID
		agentID := current.AgentID
		e.tx.AfterCommit(txCtx, func(postCtx context.Context) {
			e.publisher.PublishTaskUpdated(postCtx, &published)
			e.releaseLockAndWake(taskID, agentID)
		})
		return nil
	})
	if err != nil {
		e.logger.WarnContext(ctx, "mark prepared task failed error", "task_id", task.ID, "error", err)
	}
}

func collectTaskCommentIDs(task *contract.IssueTask) []string {
	out := make([]string, 0, 1+len(task.CoalescedCommentIDs))
	if task.TriggerCommentID != "" {
		out = append(out, task.TriggerCommentID)
	}
	for _, id := range task.CoalescedCommentIDs {
		out = appendUnique(out, id)
	}
	return out
}

func dedupeFiles(items []contract.FileRef) []contract.FileRef {
	if len(items) == 0 {
		return nil
	}
	seen := make(map[string]struct{}, len(items))
	out := make([]contract.FileRef, 0, len(items))
	for _, f := range items {
		if _, ok := seen[f.ID]; ok {
			continue
		}
		seen[f.ID] = struct{}{}
		out = append(out, f)
	}
	return out
}

func dedupePaths(items []contract.PathRef) []contract.PathRef {
	if len(items) == 0 {
		return nil
	}
	seen := make(map[string]struct{}, len(items))
	out := make([]contract.PathRef, 0, len(items))
	for _, p := range items {
		key := p.Kind + ":" + p.Path
		if _, ok := seen[key]; ok {
			continue
		}
		seen[key] = struct{}{}
		out = append(out, p)
	}
	return out
}
