package execution_test

import (
	"context"
	"encoding/json"
	"errors"
	"log/slog"
	"testing"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/modules/issue/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/issue/internal/biz/execution"
	"github.com/chovy-ai/batonai/daemon/internal/shared/clock"
	"github.com/chovy-ai/batonai/daemon/internal/shared/idgen"
)

func TestExecutionDrainSettleAndStatusOwnership(t *testing.T) {
	t.Parallel()
	ctx := t.Context()
	f := newExecFixture()
	f.repo.issues["iss-1"] = contract.Issue{
		ID:             "iss-1",
		Number:         1,
		Title:          "Fix auth bug",
		Status:         contract.StatusTodo,
		AssigneeKind:   contract.AssigneeKindAgent,
		AssigneeID:     "agent-1",
		Revision:       1,
		StatusRevision: 1,
	}

	task, err := f.engine.RunIssue(ctx, "iss-1")
	if err != nil {
		t.Fatalf("RunIssue: %v", err)
	}
	if task.Status != contract.TaskStatusQueued {
		t.Fatalf("expected queued task, got %s", task.Status)
	}

	if err := f.engine.DrainAgent(ctx, "agent-1"); err != nil {
		t.Fatalf("DrainAgent: %v", err)
	}
	runningTask, err := f.repo.GetTask(ctx, task.ID)
	if err != nil {
		t.Fatalf("GetTask: %v", err)
	}
	if runningTask.Status != contract.TaskStatusRunning || runningTask.StatusOwnedRevision != 2 {
		t.Fatalf("unexpected running task: %+v", runningTask)
	}
	runningIssue := f.repo.issues["iss-1"]
	if runningIssue.Status != contract.StatusInProgress || runningIssue.StatusRevision != 2 || runningIssue.ActiveTaskID != task.ID {
		t.Fatalf("unexpected running issue: %+v", runningIssue)
	}

	// Simulate a non-status edit (title/priority) bumping Revision only (StatusRevision remains 2).
	runningIssue.Revision++
	f.repo.issues["iss-1"] = runningIssue

	// Emit turn.completed -> fallback comment posted + auto-settle in_progress -> in_review.
	payload, err := json.Marshal(map[string]any{
		"turn_id": runningTask.TurnID,
		"status":  contract.TurnStatusCompleted,
	})
	if err != nil {
		t.Fatalf("marshal payload: %v", err)
	}
	f.runtime.turnText[runningTask.TurnID] = "Fixed the auth token refresh race."
	rt := &execution.RuntimeSession{ID: runningTask.SessionID, OwnerID: "iss-1"}
	if err := f.engine.OnEvents(ctx, rt, []contract.SessionEvent{{
		Seq:     1,
		Type:    contract.EventTurnCompleted,
		TurnID:  runningTask.TurnID,
		Payload: payload,
	}}); err != nil {
		t.Fatalf("OnEvents: %v", err)
	}

	settledTask := f.repo.tasks[task.ID]
	if settledTask.Status != contract.TaskStatusCompleted {
		t.Fatalf("expected completed task, got %s", settledTask.Status)
	}
	settledIssue := f.repo.issues["iss-1"]
	if settledIssue.Status != contract.StatusInReview || settledIssue.ActiveTaskID != "" {
		t.Fatalf("expected auto-settled in_review issue, got %+v", settledIssue)
	}
	if len(f.comments.created) != 1 || f.comments.created[0].Content != "Fixed the auth token refresh race." {
		t.Fatalf("expected fallback agent comment, got %+v", f.comments.created)
	}
}

func TestExecutionInPlaceLockSerializationAndRecovery(t *testing.T) {
	t.Parallel()
	ctx := t.Context()
	f := newExecFixture()
	f.agents.cfg["agent-1"] = execution.AgentConfig{ID: "agent-1", Provider: "scripted", MaxConcurrentTasks: 2}
	f.projects.projects["proj-inplace"] = execution.ProjectInfo{
		ID:    "proj-inplace",
		Title: "Non-Git Docs",
		Resources: []execution.ProjectResourceInfo{{
			Path:          "/tmp/non-git-docs",
			ExecutionMode: "in_place",
		}},
	}
	f.repo.issues["iss-a"] = contract.Issue{
		ID: "iss-a", Number: 1, ProjectID: "proj-inplace", Status: contract.StatusTodo,
		AssigneeKind: contract.AssigneeKindAgent, AssigneeID: "agent-1", Revision: 1, StatusRevision: 1,
	}
	f.repo.issues["iss-b"] = contract.Issue{
		ID: "iss-b", Number: 2, ProjectID: "proj-inplace", Status: contract.StatusTodo,
		AssigneeKind: contract.AssigneeKindAgent, AssigneeID: "agent-1", Revision: 1, StatusRevision: 1,
	}

	taskA, err := f.engine.RunIssue(ctx, "iss-a")
	if err != nil {
		t.Fatalf("RunIssue A: %v", err)
	}
	taskB, err := f.engine.RunIssue(ctx, "iss-b")
	if err != nil {
		t.Fatalf("RunIssue B: %v", err)
	}

	// DrainAgent claims A (acquires /tmp/non-git-docs lock) and requeues B on contention.
	if err := f.engine.DrainAgent(ctx, "agent-1"); err != nil {
		t.Fatalf("DrainAgent: %v", err)
	}
	if f.repo.tasks[taskA.ID].Status != contract.TaskStatusRunning {
		t.Fatalf("expected task A running, got %s", f.repo.tasks[taskA.ID].Status)
	}
	if f.repo.tasks[taskB.ID].Status != contract.TaskStatusQueued {
		t.Fatalf("expected task B requeued due to in_place lock, got %s", f.repo.tasks[taskB.ID].Status)
	}

	// RecoverAll marks running task A failed and clears ActiveTaskID on iss-a.
	if err := f.engine.RecoverAll(ctx); err != nil {
		t.Fatalf("RecoverAll: %v", err)
	}
	if f.repo.tasks[taskA.ID].Status != contract.TaskStatusFailed || f.repo.tasks[taskA.ID].ErrorMsg != "daemon restarted" {
		t.Fatalf("expected task A failed by recovery, got %+v", f.repo.tasks[taskA.ID])
	}
	if f.repo.issues["iss-a"].ActiveTaskID != "" {
		t.Fatalf("expected ActiveTaskID cleared on recovery")
	}
}

func TestExecutionToolAuthAndSubIssueLimits(t *testing.T) {
	t.Parallel()
	ctx := t.Context()
	f := newExecFixture()
	f.repo.issues["iss-root"] = contract.Issue{ID: "iss-root", Number: 1, Status: contract.StatusInProgress}
	f.repo.tasks["task-run"] = contract.IssueTask{
		ID: "task-run", IssueID: "iss-root", AgentID: "agent-1", SessionID: "sess-1", Status: contract.TaskStatusRunning,
	}
	f.repo.order = append(f.repo.order, "task-run")
	f.board.issues["iss-root"] = f.repo.issues["iss-root"]

	badAuth := contract.ToolAuth{IssueID: "iss-root", SessionID: "sess-1", Token: "wrong"}
	if _, err := f.engine.ToolGetIssue(ctx, badAuth); !errors.Is(err, contract.ErrInvalidIssueToolToken) {
		t.Fatalf("expected ErrInvalidIssueToolToken, got %v", err)
	}

	goodAuth := contract.ToolAuth{IssueID: "iss-root", SessionID: "sess-1", Token: "valid"}
	f.board.depth["iss-root"] = 2
	if _, err := f.engine.ToolCreateSubIssue(ctx, goodAuth, contract.ToolCreateSubIssueInput{Title: "Too deep"}); !errors.Is(err, contract.ErrSubIssueLimitExceeded) {
		t.Fatalf("expected ErrSubIssueLimitExceeded at depth 2, got %v", err)
	}

	f.board.depth["iss-root"] = 0
	created, err := f.engine.ToolCreateSubIssue(ctx, goodAuth, contract.ToolCreateSubIssueInput{Title: "Valid sub-issue"})
	if err != nil {
		t.Fatalf("ToolCreateSubIssue: %v", err)
	}
	if created.Title != "Valid sub-issue" || created.ParentIssueID != "iss-root" {
		t.Fatalf("unexpected sub-issue: %+v", created)
	}
}

type execFixture struct {
	repo     *memTaskRepo
	agents   *fakeAgentProvider
	projects *fakeProjectProvider
	runtime  *fakeRuntime
	board    *fakeBoardPort
	comments *fakeCommentPort
	engine   *execution.Engine
}

func newExecFixture() *execFixture {
	repo := newMemTaskRepo()
	agents := &fakeAgentProvider{cfg: map[string]execution.AgentConfig{
		"agent-1": {ID: "agent-1", Name: "Worker", Provider: "scripted", MaxConcurrentTasks: 1},
	}}
	projects := &fakeProjectProvider{projects: make(map[string]execution.ProjectInfo)}
	rt := newFakeRuntime()
	bp := &fakeBoardPort{issues: make(map[string]contract.Issue), depth: make(map[string]int)}
	cp := &fakeCommentPort{}
	tx := &memExecTx{}
	eng := execution.New(
		repo, agents, projects, fakeWorktrees{}, rt, nil, fakeJobQueue{}, fakeExecPub{},
		tx, clock.System{}, idgen.UUIDv7{}, slog.New(slog.DiscardHandler),
	)
	eng.SetPorts(bp, cp)
	return &execFixture{repo: repo, agents: agents, projects: projects, runtime: rt, board: bp, comments: cp, engine: eng}
}

type readTxKey struct{}

type memExecTx struct{ after []func(context.Context) }

func (t *memExecTx) InTx(ctx context.Context, fn func(context.Context) error) error {
	if err := fn(ctx); err != nil {
		t.after = nil
		return err
	}
	hooks := t.after
	t.after = nil
	for _, h := range hooks {
		h(ctx)
	}
	return nil
}

func (t *memExecTx) InReadTx(ctx context.Context, fn func(context.Context) error) error {
	if ctx.Value(readTxKey{}) == nil {
		ctx = context.WithValue(ctx, readTxKey{}, &struct{}{})
	}
	return fn(ctx)
}

func (t *memExecTx) AfterCommit(_ context.Context, fn func(context.Context)) {
	t.after = append(t.after, fn)
}

type fakeJobQueue struct{}

func (fakeJobQueue) Enqueue(_ string, _ func(context.Context) error) {}

type fakeExecPub struct{}

func (fakeExecPub) PublishIssueUpdated(_ context.Context, _ int64, _ *contract.Issue)        {}
func (fakeExecPub) PublishActivityCreated(_ context.Context, _ *contract.IssueActivity)      {}
func (fakeExecPub) PublishTaskUpdated(_ context.Context, _ *contract.IssueTask)              {}
func (fakeExecPub) PublishTaskEvents(_ context.Context, _ string, _ []contract.SessionEvent) {}

type fakeAgentProvider struct {
	cfg map[string]execution.AgentConfig
}

func (a *fakeAgentProvider) GetAgent(_ context.Context, agentID string) (execution.AgentConfig, error) {
	c, ok := a.cfg[agentID]
	if !ok {
		return execution.AgentConfig{}, contract.ErrIssueAssigneeUnavailable
	}
	return c, nil
}

func (a *fakeAgentProvider) SkillsForLaunch(_ context.Context, _ string) ([]execution.AgentSkill, error) {
	return nil, nil
}

func (a *fakeAgentProvider) PrepareMemoryTurn(_ context.Context, _, _, _ string, _ bool) execution.MemoryTurn {
	return execution.MemoryTurn{}
}

func (a *fakeAgentProvider) DeleteMemorySession(_ context.Context, _ string) {}

type fakeProjectProvider struct {
	projects map[string]execution.ProjectInfo
}

func (p *fakeProjectProvider) GetProject(_ context.Context, projectID string) (execution.ProjectInfo, error) {
	info, ok := p.projects[projectID]
	if !ok {
		return execution.ProjectInfo{}, errors.New("project not found")
	}
	return info, nil
}

type fakeWorktrees struct{}

func (fakeWorktrees) Probe(_ context.Context, _ string) (execution.RepoProbe, error) {
	return execution.RepoProbe{IsGitRepo: false}, nil
}

func (fakeWorktrees) Ensure(_ context.Context, repoPath, ownerID, branchName string) (execution.WorktreeWorkspace, error) {
	return execution.WorktreeWorkspace{
		GitRoot: repoPath, WorktreeRoot: "/tmp/wt/" + ownerID, WorkDir: "/tmp/wt/" + ownerID, BranchName: branchName,
	}, nil
}
func (fakeWorktrees) Remove(_ context.Context, _, _ string) error { return nil }
func (fakeWorktrees) Inspect(_ context.Context, _ string) (contract.WorktreeStatus, error) {
	return contract.WorktreeStatus{}, nil
}

func (fakeWorktrees) EnsureIssueWorkspace(issueID string) (string, error) {
	return "/tmp/ws/" + issueID, nil
}
func (fakeWorktrees) CanonicalPath(path string) (string, error) { return path, nil }

type fakeRuntime struct {
	turns         contract.TurnPage
	turnsContext  context.Context
	cursorContext context.Context
	afterSeq      int64

	sessions map[string]execution.RuntimeSession
	turnText map[string]string
	seq      int64
}

func newFakeRuntime() *fakeRuntime {
	return &fakeRuntime{
		sessions: make(map[string]execution.RuntimeSession),
		turnText: make(map[string]string),
	}
}

func (r *fakeRuntime) Create(_ context.Context, issueID, _, provider, cwd string, _ *execution.AgentConfig) (execution.RuntimeSession, error) {
	id := "sess-" + issueID
	rt := execution.RuntimeSession{ID: id, OwnerID: issueID, Provider: provider, Cwd: cwd}
	r.sessions[id] = rt
	return rt, nil
}

func (r *fakeRuntime) Get(ctx context.Context, sessionID string) (execution.RuntimeSession, error) {
	r.cursorContext = ctx
	rt, ok := r.sessions[sessionID]
	if !ok {
		return execution.RuntimeSession{}, errors.New("session not found")
	}
	return rt, nil
}

func (r *fakeRuntime) Send(_ context.Context, sessionID string, _ *execution.RuntimeSendInput) (execution.RuntimeSendResult, error) {
	r.seq++
	turnID := "turn-" + sessionID
	rt := r.sessions[sessionID]
	rt.ActiveTurnID = turnID
	r.sessions[sessionID] = rt
	return execution.RuntimeSendResult{Session: rt, TurnID: turnID, StartSeq: r.seq}, nil
}

func (r *fakeRuntime) Steer(_ context.Context, _, _, _ string, _ []contract.FileRef, _ []contract.PathRef) error {
	return nil
}
func (r *fakeRuntime) IsSteerRaceErr(_ error) bool { return false }
func (r *fakeRuntime) Interrupt(_ context.Context, _, _ string) (execution.Followup, error) {
	return func(context.Context) error { return nil }, nil
}

func (r *fakeRuntime) Delete(_ context.Context, _ string) (execution.Followup, error) {
	return func(context.Context) error { return nil }, nil
}

func (r *fakeRuntime) Answer(_ context.Context, _, _, _, _ string) (execution.RuntimeAnswerResult, error) {
	return execution.RuntimeAnswerResult{}, nil
}

func (r *fakeRuntime) ListTurns(ctx context.Context, _ string, _ int64, _ int32) (contract.TurnPage, error) {
	r.turnsContext = ctx
	return r.turns, nil
}

func (r *fakeRuntime) ListEvents(_ context.Context, _ string, afterSeq int64, _ int32) (contract.EventPage, error) {
	r.afterSeq = afterSeq
	return contract.EventPage{}, nil
}

func (r *fakeRuntime) ReadTurn(_ context.Context, _, turnID string) (contract.TurnContent, error) {
	text := r.turnText[turnID]
	if text == "" {
		return contract.TurnContent{}, nil
	}
	return contract.TurnContent{
		Messages: []contract.TurnMessage{{Role: "assistant", Text: text}},
	}, nil
}

func (r *fakeRuntime) ReadChange(_ context.Context, _ string, _ int64, _ int32) (contract.FileEdit, error) {
	return contract.FileEdit{}, nil
}

func (r *fakeRuntime) ListRecoverable(_ context.Context) ([]execution.RuntimeSession, error) {
	return nil, nil
}

func (r *fakeRuntime) Recover(_ context.Context, _ string) ([]contract.SessionEvent, error) {
	return nil, nil
}

func (r *fakeRuntime) VerifyToolToken(_, _, token string) bool { return token == "valid" }

func (r *fakeRuntime) DaemonRestartedCode() int32 { return 203001 }

type fakeBoardPort struct {
	issues map[string]contract.Issue
	depth  map[string]int
	subs   map[string][]contract.Issue
}

func (b *fakeBoardPort) GetIssue(_ context.Context, issueID string) (contract.Issue, error) {
	item, ok := b.issues[issueID]
	if !ok {
		return contract.Issue{}, contract.ErrIssueNotFound
	}
	return item, nil
}

func (b *fakeBoardPort) UpdateIssue(_ context.Context, issueID string, _ *contract.UpdateIssuePatch) (contract.Issue, error) {
	return b.issues[issueID], nil
}

func (b *fakeBoardPort) ListSubIssues(_ context.Context, parentIssueID string) ([]contract.Issue, error) {
	return b.subs[parentIssueID], nil
}

func (b *fakeBoardPort) AncestryDepth(_ context.Context, issueID string) (int, error) {
	return b.depth[issueID], nil
}

func (b *fakeBoardPort) CreateIssue(_ context.Context, input *contract.CreateIssueInput) (contract.Issue, error) {
	parentID := ""
	if input.ParentIssueID != nil {
		parentID = *input.ParentIssueID
	}
	created := contract.Issue{ID: "sub-1", ParentIssueID: parentID, Title: input.Title}
	if b.subs == nil {
		b.subs = make(map[string][]contract.Issue)
	}
	b.subs[parentID] = append(b.subs[parentID], created)
	return created, nil
}

type fakeCommentPort struct {
	created []contract.IssueComment
}

func (c *fakeCommentPort) ListRecentComments(_ context.Context, _ string, _ int) ([]contract.IssueComment, error) {
	return c.created, nil
}

func (c *fakeCommentPort) CreateComment(_ context.Context, input *contract.CreateCommentInput) (contract.IssueComment, error) {
	item := contract.IssueComment{ID: "c-new", IssueID: input.IssueID, Content: input.Content}
	c.created = append(c.created, item)
	return item, nil
}

func (c *fakeCommentPort) CreateSystemOrAgentCommentInTx(_ context.Context, input *contract.CreateCommentInput) (contract.IssueComment, error) {
	item := contract.IssueComment{ID: "c-fallback", IssueID: input.IssueID, Content: input.Content}
	c.created = append(c.created, item)
	return item, nil
}

type memTaskRepo struct {
	issues   map[string]contract.Issue
	tasks    map[string]contract.IssueTask
	order    []string
	comments map[string]contract.IssueComment
	seq      int64
}

func newMemTaskRepo() *memTaskRepo {
	return &memTaskRepo{
		issues:   make(map[string]contract.Issue),
		tasks:    make(map[string]contract.IssueTask),
		comments: make(map[string]contract.IssueComment),
	}
}

func (r *memTaskRepo) GetIssue(_ context.Context, issueID string) (contract.Issue, error) {
	item, ok := r.issues[issueID]
	if !ok {
		return contract.Issue{}, contract.ErrIssueNotFound
	}
	return item, nil
}

func (r *memTaskRepo) GetStatus(_ context.Context, key string) (contract.IssueStatus, error) {
	return contract.IssueStatus{Key: key, Category: contract.CategoryStarted}, nil
}

func (r *memTaskRepo) NextIssueListSeq(_ context.Context) (int64, error) {
	r.seq++
	return r.seq, nil
}

func (r *memTaskRepo) UpdateIssue(_ context.Context, item *contract.Issue) (contract.Issue, error) {
	r.issues[item.ID] = *item
	return *item, nil
}

func (r *memTaskRepo) ListIssueFiles(_ context.Context, _ string) ([]contract.FileRef, error) {
	return nil, nil
}

func (r *memTaskRepo) ListIssueLabels(_ context.Context, _ string) ([]contract.IssueLabel, error) {
	return nil, nil
}

func (r *memTaskRepo) GetComment(_ context.Context, commentID string) (contract.IssueComment, error) {
	c, ok := r.comments[commentID]
	if !ok {
		return contract.IssueComment{}, contract.ErrIssueCommentNotFound
	}
	return c, nil
}

func (r *memTaskRepo) ListCommentFiles(_ context.Context, _ string) ([]contract.FileRef, error) {
	return nil, nil
}

func (r *memTaskRepo) ListCommentFilesByIssue(_ context.Context, _ string) (map[string][]contract.FileRef, error) {
	return map[string][]contract.FileRef{}, nil
}

func (r *memTaskRepo) ListCommentsByIssue(_ context.Context, _ string) ([]contract.IssueComment, error) {
	return nil, nil
}

func (r *memTaskRepo) CountCommentsBySourceTask(_ context.Context, _ string) (int, error) {
	return 0, nil
}

func (r *memTaskRepo) CreateActivity(_ context.Context, item *contract.IssueActivity) (contract.IssueActivity, error) {
	return *item, nil
}

func (r *memTaskRepo) CreateTask(_ context.Context, item *contract.IssueTask) (contract.IssueTask, error) {
	r.tasks[item.ID] = *item
	r.order = append(r.order, item.ID)
	return *item, nil
}

func (r *memTaskRepo) GetTask(_ context.Context, taskID string) (contract.IssueTask, error) {
	t, ok := r.tasks[taskID]
	if !ok {
		return contract.IssueTask{}, contract.ErrIssueTaskNotFound
	}
	return t, nil
}

func (r *memTaskRepo) ListTasksByIssue(_ context.Context, issueID string) ([]contract.IssueTask, error) {
	var out []contract.IssueTask
	for _, id := range r.order {
		if t := r.tasks[id]; t.IssueID == issueID {
			out = append(out, t)
		}
	}
	return out, nil
}

func (r *memTaskRepo) GetQueuedTaskForIssueAgent(_ context.Context, issueID, agentID string) (contract.IssueTask, bool, error) {
	for _, id := range r.order {
		t := r.tasks[id]
		if t.IssueID == issueID && t.AgentID == agentID && t.Status == contract.TaskStatusQueued {
			return t, true, nil
		}
	}
	return contract.IssueTask{}, false, nil
}

func (r *memTaskRepo) GetActiveTaskForIssue(_ context.Context, issueID string) (contract.IssueTask, bool, error) {
	for _, id := range r.order {
		t := r.tasks[id]
		if t.IssueID == issueID && (t.Status == contract.TaskStatusPreparing || t.Status == contract.TaskStatusRunning) {
			return t, true, nil
		}
	}
	return contract.IssueTask{}, false, nil
}

func (r *memTaskRepo) GetRunningTaskForTool(_ context.Context, issueID, sessionID string) (contract.IssueTask, bool, error) {
	for _, id := range r.order {
		t := r.tasks[id]
		if t.IssueID == issueID && t.SessionID == sessionID && t.Status == contract.TaskStatusRunning {
			return t, true, nil
		}
	}
	return contract.IssueTask{}, false, nil
}

func (r *memTaskRepo) GetTaskByTurnID(_ context.Context, turnID string) (contract.IssueTask, bool, error) {
	for _, id := range r.order {
		t := r.tasks[id]
		if t.TurnID == turnID {
			return t, true, nil
		}
	}
	return contract.IssueTask{}, false, nil
}

func (r *memTaskRepo) ListQueuedTasksByAgent(_ context.Context, agentID string) ([]contract.IssueTask, error) {
	var out []contract.IssueTask
	for _, id := range r.order {
		t := r.tasks[id]
		if t.AgentID == agentID && t.Status == contract.TaskStatusQueued {
			out = append(out, t)
		}
	}
	return out, nil
}

func (r *memTaskRepo) CountActiveTasksByAgent(_ context.Context, agentID string) (int, error) {
	n := 0
	for _, id := range r.order {
		t := r.tasks[id]
		if t.AgentID == agentID && (t.Status == contract.TaskStatusPreparing || t.Status == contract.TaskStatusRunning) {
			n++
		}
	}
	return n, nil
}

func (r *memTaskRepo) ListDistinctQueuedAgentIDs(_ context.Context) ([]string, error) {
	return nil, nil
}

func (r *memTaskRepo) ListUnfinishedTasks(_ context.Context) ([]contract.IssueTask, error) {
	var out []contract.IssueTask
	for _, id := range r.order {
		t := r.tasks[id]
		if t.Status == contract.TaskStatusPreparing || t.Status == contract.TaskStatusRunning {
			out = append(out, t)
		}
	}
	return out, nil
}

func (r *memTaskRepo) ListActiveTasksByIssue(ctx context.Context, issueID string) ([]contract.IssueTask, error) {
	return r.ListTasksByIssue(ctx, issueID)
}

func (r *memTaskRepo) FindReusableSessionTask(_ context.Context, _, _, _ string) (contract.IssueTask, bool, error) {
	return contract.IssueTask{}, false, nil
}

func (r *memTaskRepo) ListDistinctSessionIDsByIssue(_ context.Context, _ string) ([]string, error) {
	return nil, nil
}

func (r *memTaskRepo) FindLatestSessionTaskByIssue(_ context.Context, _ string) (contract.IssueTask, bool, error) {
	return contract.IssueTask{}, false, nil
}

func (r *memTaskRepo) ClaimQueuedTask(_ context.Context, taskID string) (bool, error) {
	t, ok := r.tasks[taskID]
	if !ok || t.Status != contract.TaskStatusQueued {
		return false, nil
	}
	t.Status = contract.TaskStatusPreparing
	r.tasks[taskID] = t
	return true, nil
}

func (r *memTaskRepo) RequeuePreparingTask(_ context.Context, taskID string) (bool, error) {
	t, ok := r.tasks[taskID]
	if !ok || t.Status != contract.TaskStatusPreparing {
		return false, nil
	}
	t.Status = contract.TaskStatusQueued
	r.tasks[taskID] = t
	return true, nil
}

func (r *memTaskRepo) UpdateTaskCoalescedComments(_ context.Context, taskID string, ids []string) (contract.IssueTask, error) {
	t := r.tasks[taskID]
	t.CoalescedCommentIDs = ids
	r.tasks[taskID] = t
	return t, nil
}

func (r *memTaskRepo) MarkTaskRunning(_ context.Context, item *contract.IssueTask) (contract.IssueTask, error) {
	r.tasks[item.ID] = *item
	return *item, nil
}

func (r *memTaskRepo) FinishTask(_ context.Context, item *contract.IssueTask) (contract.IssueTask, error) {
	r.tasks[item.ID] = *item
	return *item, nil
}

func (r *memTaskRepo) CancelQueuedOrPreparingTasksByIssue(_ context.Context, _ string, _ time.Time) error {
	return nil
}

func TestTaskHistorySnapshotAndReusedSessionRange(t *testing.T) {
	t.Parallel()
	f := newExecFixture()
	f.repo.tasks["old"] = contract.IssueTask{ID: "old", SessionID: "shared", StartSeq: 4, Status: contract.TaskStatusCompleted}
	f.repo.tasks["new"] = contract.IssueTask{ID: "new", SessionID: "shared", StartSeq: 10, Status: contract.TaskStatusRunning}
	f.runtime.sessions["shared"] = execution.RuntimeSession{ID: "shared", LastSeq: 15}
	f.runtime.turns = contract.TurnPage{Turns: []contract.TurnContent{{}}, HasOlderTurns: true}
	for _, id := range []string{"old", "new"} {
		page, err := f.engine.ListTaskTurns(t.Context(), id, 0, 10)
		if err != nil {
			t.Fatal(err)
		}
		if len(page.Turns) != 1 || !page.HasOlderTurns || page.LastSeq != 15 {
			t.Fatalf("unexpected snapshot: %+v", page)
		}
		if f.runtime.turnsContext.Value(readTxKey{}) == nil || f.runtime.turnsContext != f.runtime.cursorContext {
			t.Fatal("turns and cursor must share a read transaction")
		}
	}
	for _, tc := range []struct {
		id          string
		after, want int64
	}{{"old", 0, 3}, {"new", 0, 9}, {"old", 12, 12}} {
		if _, err := f.engine.ListTaskEvents(t.Context(), tc.id, tc.after, 500); err != nil {
			t.Fatal(err)
		}
		if f.runtime.afterSeq != tc.want {
			t.Fatalf("event lower bound = %d, want %d", f.runtime.afterSeq, tc.want)
		}
	}
}
