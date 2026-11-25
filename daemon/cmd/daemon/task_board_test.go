//go:build dev

package main

import (
	"context"
	"errors"
	"io"
	"log/slog"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentmemory/agentmemoryimpl"
	"github.com/chovy-ai/batonai/daemon/internal/infra/asyncjobqueue/asyncjobqueueimpl"
	"github.com/chovy-ai/batonai/daemon/internal/infra/credential/credentialimpl"
	"github.com/chovy-ai/batonai/daemon/internal/infra/filestore"
	"github.com/chovy-ai/batonai/daemon/internal/infra/process"
	"github.com/chovy-ai/batonai/daemon/internal/infra/process/processimpl"
	"github.com/chovy-ai/batonai/daemon/internal/infra/worktree"
	"github.com/chovy-ai/batonai/daemon/internal/infra/worktree/worktreeimpl"
	modagent "github.com/chovy-ai/batonai/daemon/internal/modules/agent"
	agentcontract "github.com/chovy-ai/batonai/daemon/internal/modules/agent/contract"
	modissue "github.com/chovy-ai/batonai/daemon/internal/modules/issue"
	issuecontract "github.com/chovy-ai/batonai/daemon/internal/modules/issue/contract"
	modproject "github.com/chovy-ai/batonai/daemon/internal/modules/project"
	projectcontract "github.com/chovy-ai/batonai/daemon/internal/modules/project/contract"
	"github.com/chovy-ai/batonai/daemon/internal/shared/clock"
	"github.com/chovy-ai/batonai/daemon/internal/shared/home"
	"github.com/chovy-ai/batonai/daemon/internal/shared/idgen"
	"github.com/chovy-ai/batonai/daemon/internal/shared/lifecycle"
	"github.com/chovy-ai/batonai/daemon/internal/shared/proc"
	"github.com/chovy-ai/batonai/daemon/internal/shared/safego"
	"github.com/chovy-ai/batonai/daemon/internal/shared/trace"
	"github.com/chovy-ai/batonai/shared/errs"
)

const taskBoardScenario = `{
  "version":1,
  "runtime":{"available":true,"version":"fixture"},
  "start":{"native_ref":"tb-fixture"},
  "turns":[
    {"steps":[
      {"emit":"turn.started","turn_ref":"tb-turn-1"},
      {"emit":"item.completed","item":{"item_id":"tb-reply-1","kind":"assistant_text","text":"Implemented fix on worktree branch."}},
      {"emit":"turn.completed","status":"completed"}
    ]},
    {"steps":[
      {"emit":"turn.started","turn_ref":"tb-turn-2"},
      {"emit":"item.completed","item":{"item_id":"tb-reply-2","kind":"assistant_text","text":"Addressed follow-up comment."}},
      {"emit":"turn.completed","status":"completed"}
    ]}
  ]
}`

type taskBoardFixture struct {
	conv     *conversationFixture
	paths    home.Paths
	procs    process.Manager
	wt       worktree.Service
	jobs     *asyncjobqueueimpl.Service
	agentMod *modagent.Module
	projMod  *modproject.Module
	issueMod *modissue.Module
	agentID  string
}

type tbExitSink chan process.ExitStatus

func (s tbExitSink) OnExit(_ context.Context, _ string, res process.ExitStatus) error {
	s <- res
	return nil
}

func startTestTaskBoardInfra(
	ctx context.Context,
	t *testing.T,
	paths home.Paths,
	ids idgen.UUIDv7,
	logger *slog.Logger,
) (*credentialimpl.Service, *processimpl.Manager, *asyncjobqueueimpl.Service) {
	t.Helper()
	keys := credentialimpl.New(paths)
	if err := keys.Starting(ctx); err != nil {
		t.Fatal(err)
	}
	procs := processimpl.New(paths, ids, trace.New(), logger)
	if err := procs.Starting(ctx); err != nil {
		t.Fatal(err)
	}
	procCtx, cancelProc := context.WithCancel(ctx)
	safego.Go(func() {
		if runErr := procs.Running(procCtx); runErr != nil && !errors.Is(runErr, context.Canceled) {
			logger.Error("test process supervisor failed", "error", runErr)
		}
	}, func(any) {})
	t.Cleanup(func() {
		cancelProc()
		stopCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), 5*time.Second)
		defer cancel()
		if err := procs.Stopping(stopCtx, nil); err != nil {
			t.Errorf("stop process manager: %v", err)
		}
	})
	jobs := asyncjobqueueimpl.New(logger)
	if err := jobs.Starting(ctx); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		stopCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), 5*time.Second)
		defer cancel()
		if err := jobs.Stopping(stopCtx, nil); err != nil {
			t.Errorf("stop async job queue: %v", err)
		}
	})
	return keys, procs, jobs
}

func startUnitIfStarter(ctx context.Context, t *testing.T, svc any) {
	t.Helper()
	if starter, ok := svc.(lifecycle.Starter); ok {
		if err := starter.Starting(ctx); err != nil {
			t.Fatal(err)
		}
	}
}

func newTaskBoardFixture(t *testing.T, scenario string) *taskBoardFixture {
	t.Helper()
	conv := newConversationFixture(t, scenario)
	paths := home.Paths{Root: t.TempDir()}
	for _, dir := range []string{paths.Data(), paths.Run()} {
		if err := os.MkdirAll(dir, 0o700); err != nil {
			t.Fatal(err)
		}
	}
	logger, clk, ids := slog.New(slog.DiscardHandler), clock.System{}, idgen.UUIDv7{}
	exe, err := os.Executable()
	if err != nil {
		t.Fatal(err)
	}
	keys, procs, jobs := startTestTaskBoardInfra(conv.ctx, t, paths, ids, logger)
	wt := worktreeimpl.New(procs, paths)

	agentMod := modagent.New(&modagent.Deps{
		Store: conv.storage, Clock: clk, IDs: ids, Files: conv.files, Runtime: conv.sessions,
		Memory: agentmemoryimpl.New(paths, clk, logger), Credentials: keys, Listener: fixtureEndpoint{},
		Paths: paths, Stream: conv.hub, Logger: logger, Executable: exe,
	})
	projMod := modproject.New(&modproject.Deps{
		Store: conv.storage, Clock: clk, IDs: ids, Worktrees: wt, Agents: agentMod.Definitions, Stream: conv.hub, Logger: logger,
	})
	issueMod := modissue.New(&modissue.Deps{
		Store: conv.storage, Clock: clk, IDs: ids, Files: conv.files, Runtime: conv.sessions,
		Credentials: keys, Listener: fixtureEndpoint{}, Worktrees: wt, Jobs: jobs, Paths: paths,
		Stream: conv.hub, Logger: logger, Executable: exe, Projects: projMod.Service,
		AgentDefs: agentMod.Definitions, AgentSkills: agentMod.Skills, AgentMemory: agentMod.Memory,
	})
	startUnitIfStarter(conv.ctx, t, issueMod.RecoverUnit.Service)
	startUnitIfStarter(conv.ctx, t, issueMod.DispatchUnit.Service)

	ag, err := agentMod.Definitions.CreateAgent(conv.ctx, &agentcontract.Input{
		Name: new("BoardWorker"), Provider: new("scripted"), Instructions: new("Solve task board issues"),
	})
	if err != nil {
		t.Fatal(err)
	}
	return &taskBoardFixture{
		conv: conv, paths: paths, procs: procs, wt: wt, jobs: jobs,
		agentMod: agentMod, projMod: projMod, issueMod: issueMod, agentID: ag.ID,
	}
}

func (f *taskBoardFixture) runGit(t *testing.T, dir string, args ...string) {
	t.Helper()
	gitBin, err := proc.LookPath("git")
	if err != nil {
		t.Fatalf("locate git: %v", err)
	}
	done := make(tbExitSink, 1)
	handle, err := f.procs.Start(f.conv.ctx, &process.Spec{
		Path:  gitBin,
		Args:  args,
		Dir:   dir,
		Stdio: true,
	}, done)
	if err != nil {
		t.Fatalf("start git %v: %v", args, err)
	}
	if handle.Stdin != nil {
		if err := handle.Stdin.Close(); err != nil {
			t.Fatalf("close git stdin: %v", err)
		}
	}
	var stderrBytes []byte
	if handle.Stdout != nil {
		if _, err := io.Copy(io.Discard, handle.Stdout); err != nil {
			t.Fatalf("drain git stdout: %v", err)
		}
	}
	if handle.Stderr != nil {
		stderrBytes, err = io.ReadAll(handle.Stderr)
		if err != nil {
			t.Fatalf("read git stderr: %v", err)
		}
	}
	exit := <-done
	if exit.Code != 0 {
		t.Fatalf("git %v failed: code=%d stderr=%s", args, exit.Code, string(stderrBytes))
	}
}

func (f *taskBoardFixture) initTempGitRepo(t *testing.T) string {
	t.Helper()
	dir := filepath.Join(t.TempDir(), "repo")
	if err := os.MkdirAll(dir, 0o750); err != nil {
		t.Fatal(err)
	}
	f.runGit(t, dir, "init", "-b", "main")
	f.runGit(t, dir, "config", "user.email", "test@batonai.local")
	f.runGit(t, dir, "config", "user.name", "BatonAI Test")
	if err := os.WriteFile(filepath.Join(dir, "README.md"), []byte("hello\n"), 0o600); err != nil {
		t.Fatal(err)
	}
	f.runGit(t, dir, "add", "README.md")
	f.runGit(t, dir, "commit", "-m", "initial commit")
	return dir
}

func waitUntil(t *testing.T, timeout time.Duration, desc string, cond func() bool) {
	t.Helper()
	if cond() {
		return
	}
	timer := time.NewTimer(timeout)
	defer timer.Stop()
	ticker := time.NewTicker(25 * time.Millisecond)
	defer ticker.Stop()
	for {
		select {
		case <-timer.C:
			t.Fatalf("timed out waiting for %s", desc)
		case <-ticker.C:
			if cond() {
				return
			}
		}
	}
}

func assertWorktreeIssueSettled(t *testing.T, f *taskBoardFixture, issueID string) (issuecontract.Issue, string) {
	t.Helper()
	ctx := f.conv.ctx
	waitUntil(t, 10*time.Second, "issue auto-settled to in_review", func() bool {
		cur, getErr := f.issueMod.Issues.GetIssue(ctx, issueID)
		return getErr == nil && cur.Status == issuecontract.StatusInReview && cur.ActiveTaskID == ""
	})
	settled, err := f.issueMod.Issues.GetIssue(ctx, issueID)
	if err != nil {
		t.Fatalf("GetIssue after settle: %v", err)
	}
	if settled.WorktreePath == "" || settled.BranchName != "baton/issue-1" {
		t.Fatalf("expected real worktree metadata, got path=%q branch=%q", settled.WorktreePath, settled.BranchName)
	}
	wtStatus, err := f.issueMod.Tasks.InspectIssueWorktree(ctx, issueID)
	if err != nil || !wtStatus.Exists || wtStatus.BranchName != "baton/issue-1" {
		t.Fatalf("InspectIssueWorktree: %+v, err=%v", wtStatus, err)
	}
	comments, err := f.issueMod.Comments.ListComments(ctx, issueID)
	if err != nil {
		t.Fatalf("ListComments: %v", err)
	}
	if len(comments) != 1 || comments[0].AuthorKind != issuecontract.ActorKindAgent ||
		!strings.Contains(comments[0].Content, "Implemented fix on worktree branch.") {
		t.Fatalf("expected fallback agent comment, got %+v", comments)
	}
	tasks1, err := f.issueMod.Tasks.ListIssueTasks(ctx, issueID)
	if err != nil || len(tasks1) != 1 || tasks1[0].Status != issuecontract.TaskStatusCompleted {
		t.Fatalf("expected 1 completed task, got %+v, err=%v", tasks1, err)
	}
	return settled, tasks1[0].SessionID
}

func assertProjectDeleteDetachesIssue(t *testing.T, f *taskBoardFixture, projID, issueID string) {
	t.Helper()
	ctx := f.conv.ctx
	projLbl, err := f.issueMod.Issues.CreateLabel(ctx, issuecontract.CreateLabelInput{
		ProjectID: &projID,
		Name:      "CoreOnly",
	})
	if err != nil {
		t.Fatalf("CreateLabel: %v", err)
	}
	if err := f.projMod.Service.DeleteProject(ctx, projID); err != nil {
		t.Fatalf("DeleteProject: %v", err)
	}
	detached, err := f.issueMod.Issues.GetIssue(ctx, issueID)
	if err != nil || detached.ProjectID != "" {
		t.Fatalf("expected issue detached after DeleteProject, got %+v, err=%v", detached, err)
	}
	remainingLabels, err := f.issueMod.Issues.ListLabels(ctx, nil)
	if err != nil {
		t.Fatalf("ListLabels: %v", err)
	}
	for i := range remainingLabels {
		if remainingLabels[i].ID == projLbl.ID {
			t.Fatalf("expected project-scoped label %s deleted on DeleteProject", projLbl.ID)
		}
	}
}

func TestDevBuildTaskBoardAutoExecutionWorktreeCommentResumeAndCleanup(t *testing.T) {
	t.Parallel()
	f := newTaskBoardFixture(t, taskBoardScenario)
	ctx := f.conv.ctx
	repoDir := f.initTempGitRepo(t)

	// 1. Create project and bind real Git directory resource.
	proj, err := f.projMod.Service.CreateProject(ctx, &projectcontract.CreateInput{Title: "Core Engine"})
	if err != nil {
		t.Fatalf("CreateProject: %v", err)
	}
	res, err := f.projMod.Service.AddResource(ctx, proj.ID, projectcontract.ResourceInput{
		Path:          repoDir,
		Label:         "main-repo",
		ExecutionMode: new(projectcontract.ExecutionModeWorktree),
	})
	if err != nil || res.ExecutionMode != projectcontract.ExecutionModeWorktree {
		t.Fatalf("AddResource: %+v, err=%v", res, err)
	}

	// 2. Upload a file to filestore and attach it to a new todo issue assigned to the scripted agent.
	storedFile, err := f.conv.files.Put(ctx, filestore.PutInput{
		Body:     strings.NewReader("stack trace line 1\n"),
		Name:     "crash.log",
		MimeType: "text/plain",
		MaxBytes: 1024,
	})
	if err != nil {
		t.Fatalf("put file: %v", err)
	}
	agentKind := issuecontract.AssigneeKindAgent
	iss, err := f.issueMod.Issues.CreateIssue(ctx, &issuecontract.CreateIssueInput{
		ProjectID:    &proj.ID,
		Title:        "Fix crash on startup",
		Description:  "See attached crash log",
		AssigneeKind: &agentKind,
		AssigneeID:   &f.agentID,
		FileIDs:      []string{storedFile.ID},
	})
	if err != nil {
		t.Fatalf("CreateIssue: %v", err)
	}

	// 3. Wait for auto-trigger -> worktree creation -> todo->in_progress -> scripted turn completion -> in_review.
	settled, firstSessionID := assertWorktreeIssueSettled(t, f, iss.ID)

	// 4. User posts a follow-up comment -> resumes the same runtime session and completes turn 2.
	if _, err := f.issueMod.Comments.CreateComment(ctx, &issuecontract.CreateCommentInput{
		IssueID:    iss.ID,
		AuthorKind: issuecontract.ActorKindUser,
		Content:    "Please also update unit tests.",
	}); err != nil {
		t.Fatalf("CreateComment: %v", err)
	}
	waitUntil(t, 10*time.Second, "second comment-triggered task completed", func() bool {
		items, listErr := f.issueMod.Tasks.ListIssueTasks(ctx, iss.ID)
		return listErr == nil && len(items) == 2 && items[0].Status == issuecontract.TaskStatusCompleted
	})
	tasks2, err := f.issueMod.Tasks.ListIssueTasks(ctx, iss.ID)
	if err != nil || tasks2[0].SessionID != firstSessionID {
		t.Fatalf("expected comment follow-up to reuse session %s, got %+v, err=%v", firstSessionID, tasks2, err)
	}

	// 5. Project deletion atomically detaches issue and removes project-scoped labels.
	assertProjectDeleteDetachesIssue(t, f, proj.ID, iss.ID)

	// 6. DeleteIssue cleans up worktree on disk (async job) and removes issue row.
	wtPath := settled.WorktreePath
	if err := f.issueMod.Issues.DeleteIssue(ctx, iss.ID); err != nil {
		t.Fatalf("DeleteIssue: %v", err)
	}
	if _, err := f.issueMod.Issues.GetIssue(ctx, iss.ID); !errors.Is(err, issuecontract.ErrIssueNotFound) {
		t.Fatalf("expected ErrIssueNotFound after delete, got %v", err)
	}
	waitUntil(t, 5*time.Second, "worktree directory removed after issue delete", func() bool {
		_, statErr := os.Stat(wtPath)
		return os.IsNotExist(statErr)
	})
}

func TestDevBuildTaskBoardFailClosedNonGitAndBacklogMove(t *testing.T) {
	t.Parallel()
	f := newTaskBoardFixture(t, taskBoardScenario)
	ctx := f.conv.ctx
	nonGitDir := t.TempDir()

	// 1. Project AddResource rejects worktree mode on non-Git directory up front (208009).
	proj, err := f.projMod.Service.CreateProject(ctx, &projectcontract.CreateInput{Title: "Non-Git Project"})
	if err != nil {
		t.Fatalf("CreateProject: %v", err)
	}
	probe, err := f.projMod.Service.ProbeDirectory(ctx, nonGitDir)
	if err != nil || probe.IsGitRepo {
		t.Fatalf("expected non-git probe, got %+v, err=%v", probe, err)
	}
	if _, err := f.projMod.Service.AddResource(ctx, proj.ID, projectcontract.ResourceInput{
		Path:          nonGitDir,
		ExecutionMode: new(projectcontract.ExecutionModeWorktree),
	}); !errors.Is(err, projectcontract.ErrWorktreeRequiresGit) {
		t.Fatalf("expected ErrWorktreeRequiresGit, got %v", err)
	}

	// 2. If a git repo loses its .git directory before task launch, execution fails closed with 209001.
	vanishingRepo := f.initTempGitRepo(t)
	if _, err := f.projMod.Service.AddResource(ctx, proj.ID, projectcontract.ResourceInput{
		Path:          vanishingRepo,
		ExecutionMode: new(projectcontract.ExecutionModeWorktree),
	}); err != nil {
		t.Fatalf("AddResource valid git repo: %v", err)
	}
	if err := os.RemoveAll(filepath.Join(vanishingRepo, ".git")); err != nil {
		t.Fatalf("remove .git: %v", err)
	}

	agentKind := issuecontract.AssigneeKindAgent
	failClosedIss, err := f.issueMod.Issues.CreateIssue(ctx, &issuecontract.CreateIssueInput{
		ProjectID:    &proj.ID,
		Title:        "Must fail closed when git metadata vanishes",
		AssigneeKind: &agentKind,
		AssigneeID:   &f.agentID,
	})
	if err != nil {
		t.Fatalf("CreateIssue: %v", err)
	}
	waitUntil(t, 10*time.Second, "task failed closed with 209001", func() bool {
		items, listErr := f.issueMod.Tasks.ListIssueTasks(ctx, failClosedIss.ID)
		return listErr == nil && len(items) == 1 && items[0].Status == issuecontract.TaskStatusFailed
	})
	failedTasks, err := f.issueMod.Tasks.ListIssueTasks(ctx, failClosedIss.ID)
	if err != nil {
		t.Fatalf("ListIssueTasks: %v", err)
	}
	wantCode, ok := errs.Find(worktree.ErrNotGitRepo)
	if !ok || failedTasks[0].ErrorCode == nil || *failedTasks[0].ErrorCode != int32(wantCode.Code()) {
		t.Fatalf("expected error code %d, got %+v", wantCode.Code(), failedTasks[0])
	}

	// 3. Explicit in_place project on non-Git dir: backlog does NOT auto-trigger; moving backlog->todo succeeds.
	inPlaceProj, err := f.projMod.Service.CreateProject(ctx, &projectcontract.CreateInput{Title: "In-Place Project"})
	if err != nil {
		t.Fatalf("CreateProject in_place: %v", err)
	}
	if _, err := f.projMod.Service.AddResource(ctx, inPlaceProj.ID, projectcontract.ResourceInput{
		Path:          nonGitDir,
		ExecutionMode: new(projectcontract.ExecutionModeInPlace),
	}); err != nil {
		t.Fatalf("AddResource in_place: %v", err)
	}
	backlogStatus := issuecontract.StatusBacklog
	parked, err := f.issueMod.Issues.CreateIssue(ctx, &issuecontract.CreateIssueInput{
		ProjectID:    &inPlaceProj.ID,
		Title:        "Parked in backlog",
		Status:       &backlogStatus,
		AssigneeKind: &agentKind,
		AssigneeID:   &f.agentID,
	})
	if err != nil {
		t.Fatalf("CreateIssue backlog: %v", err)
	}
	if items, err := f.issueMod.Tasks.ListIssueTasks(ctx, parked.ID); err != nil || len(items) != 0 {
		t.Fatalf("expected 0 tasks while in backlog, got %+v, err=%v", items, err)
	}

	if _, err := f.issueMod.Issues.MoveIssue(ctx, parked.ID, issuecontract.StatusTodo, 1000, nil); err != nil {
		t.Fatalf("MoveIssue backlog->todo: %v", err)
	}
	waitUntil(t, 10*time.Second, "in_place task completed and settled", func() bool {
		cur, getErr := f.issueMod.Issues.GetIssue(ctx, parked.ID)
		return getErr == nil && cur.Status == issuecontract.StatusInReview && cur.ActiveTaskID == ""
	})
}
