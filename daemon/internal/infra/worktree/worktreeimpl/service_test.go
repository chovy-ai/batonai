package worktreeimpl

import (
	"context"
	"errors"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"testing"

	"github.com/chovy-ai/batonai/daemon/internal/infra/process"
	"github.com/chovy-ai/batonai/daemon/internal/infra/store"
	"github.com/chovy-ai/batonai/daemon/internal/infra/worktree"
	"github.com/chovy-ai/batonai/daemon/internal/shared/home"
)

// directProcessManager executes commands via os.StartProcess so worktreeimpl can be tested
// against real temporary git repositories without spawning the full daemon supervisor binary.
type directProcessManager struct {
	mu    sync.Mutex
	procs map[string]*os.Process
	seq   int
}

func newDirectProcessManager() *directProcessManager {
	return &directProcessManager{procs: make(map[string]*os.Process)}
}

func closeAll(files ...*os.File) {
	for _, f := range files {
		if f != nil {
			if err := f.Close(); err != nil {
				continue
			}
		}
	}
}

func (m *directProcessManager) Start(ctx context.Context, spec *process.Spec, sink process.Sink) (process.Handle, error) {
	inR, inW, err := os.Pipe()
	if err != nil {
		return process.Handle{}, err
	}
	outR, outW, err := os.Pipe()
	if err != nil {
		closeAll(inR, inW)
		return process.Handle{}, err
	}
	errR, errW, err := os.Pipe()
	if err != nil {
		closeAll(inR, inW, outR, outW)
		return process.Handle{}, err
	}

	argv := append([]string{spec.Path}, spec.Args...)
	attr := &os.ProcAttr{
		Dir:   spec.Dir,
		Env:   spec.Env,
		Files: []*os.File{inR, outW, errW},
	}
	proc, err := os.StartProcess(spec.Path, argv, attr)
	closeAll(inR, outW, errW)
	if err != nil {
		closeAll(inW, outR, errR)
		return process.Handle{}, err
	}

	m.mu.Lock()
	m.seq++
	id := fmt.Sprintf("p-%d", m.seq)
	m.procs[id] = proc
	m.mu.Unlock()

	exitCtx := context.WithoutCancel(ctx)
	go func() {
		state, waitErr := proc.Wait()
		m.mu.Lock()
		delete(m.procs, id)
		m.mu.Unlock()
		code := 0
		if waitErr == nil && state != nil {
			code = state.ExitCode()
		}
		if sink != nil {
			if err := sink.OnExit(exitCtx, id, process.ExitStatus{Code: code}); err != nil {
				return
			}
		}
	}()

	return process.Handle{
		ID:     id,
		Stdin:  inW,
		Stdout: outR,
		Stderr: errR,
	}, nil
}

func (m *directProcessManager) Signal(_ context.Context, executionID string, sig process.Signal) error {
	m.mu.Lock()
	proc := m.procs[executionID]
	m.mu.Unlock()
	if proc == nil {
		return nil
	}
	return proc.Signal(sig)
}

var _ io.Closer = (*os.File)(nil)

type activeWriteTx struct{}

func (activeWriteTx) ActiveWriteTx() bool { return true }

func initGitRepo(t *testing.T, pm process.Manager, withCommit bool) string {
	t.Helper()
	repoDir := t.TempDir()
	mustGit(t, pm, repoDir, "init", "-b", "main")
	mustGit(t, pm, repoDir, "config", "user.email", "test@batonai.local")
	mustGit(t, pm, repoDir, "config", "user.name", "BatonAI Test")
	if withCommit {
		if err := os.WriteFile(filepath.Join(repoDir, "README.md"), []byte("hello\n"), 0o600); err != nil {
			t.Fatalf("write README: %v", err)
		}
		if err := os.MkdirAll(filepath.Join(repoDir, "packages", "app"), 0o750); err != nil {
			t.Fatalf("mkdir subdir: %v", err)
		}
		if err := os.WriteFile(filepath.Join(repoDir, "packages", "app", "index.txt"), []byte("v1\n"), 0o600); err != nil {
			t.Fatalf("write subdir file: %v", err)
		}
		mustGit(t, pm, repoDir, "add", ".")
		mustGit(t, pm, repoDir, "commit", "-m", "initial")
	}
	return repoDir
}

func mustGit(t *testing.T, pm process.Manager, dir string, args ...string) string {
	t.Helper()
	res, err := runGit(t.Context(), pm, dir, args...)
	if err != nil {
		t.Fatalf("git %v error: %v", args, err)
	}
	if res.exitCode != 0 {
		t.Fatalf("git %v failed (exit %d): %s", args, res.exitCode, res.stderr)
	}
	return strings.TrimSpace(res.stdout)
}

func TestServiceRejectsWriteTx(t *testing.T) {
	t.Parallel()
	pm := newDirectProcessManager()
	svc := New(pm, home.Paths{Root: t.TempDir()})
	txCtx := store.WithWriteTxMarker(t.Context(), activeWriteTx{})

	if _, err := svc.Probe(txCtx, t.TempDir()); !errors.Is(err, store.ErrInWriteTx) {
		t.Fatalf("Probe in write tx: got %v, want %v", err, store.ErrInWriteTx)
	}
	if _, err := svc.Ensure(txCtx, worktree.EnsureSpec{RepoPath: t.TempDir(), OwnerID: "i1", BranchName: "baton/issue-1"}); !errors.Is(err, store.ErrInWriteTx) {
		t.Fatalf("Ensure in write tx: got %v, want %v", err, store.ErrInWriteTx)
	}
	if err := svc.Remove(txCtx, t.TempDir(), filepath.Join(t.TempDir(), "x")); !errors.Is(err, store.ErrInWriteTx) {
		t.Fatalf("Remove in write tx: got %v, want %v", err, store.ErrInWriteTx)
	}
	if _, err := svc.Inspect(txCtx, t.TempDir()); !errors.Is(err, store.ErrInWriteTx) {
		t.Fatalf("Inspect in write tx: got %v, want %v", err, store.ErrInWriteTx)
	}
}

func TestServiceFailClosedNonGitAndEmptyRepo(t *testing.T) {
	t.Parallel()
	pm := newDirectProcessManager()
	svc := New(pm, home.Paths{Root: t.TempDir()})

	nonGit := t.TempDir()
	probe, err := svc.Probe(t.Context(), nonGit)
	if err != nil {
		t.Fatalf("Probe non-git: %v", err)
	}
	if probe.IsGitRepo {
		t.Fatalf("expected non-git dir to report IsGitRepo=false")
	}
	if _, err := svc.Ensure(t.Context(), worktree.EnsureSpec{
		RepoPath: nonGit, OwnerID: "issue-1", BranchName: "baton/issue-1",
	}); !errors.Is(err, worktree.ErrNotGitRepo) {
		t.Fatalf("Ensure non-git: got %v, want %v", err, worktree.ErrNotGitRepo)
	}

	emptyRepo := initGitRepo(t, pm, false)
	probe, err = svc.Probe(t.Context(), emptyRepo)
	if err != nil {
		t.Fatalf("Probe empty git repo: %v", err)
	}
	if !probe.IsGitRepo || probe.HasHead {
		t.Fatalf("expected IsGitRepo=true HasHead=false, got %+v", probe)
	}
	if _, err := svc.Ensure(t.Context(), worktree.EnsureSpec{
		RepoPath: emptyRepo, OwnerID: "issue-2", BranchName: "baton/issue-2",
	}); !errors.Is(err, worktree.ErrNoHeadCommit) {
		t.Fatalf("Ensure empty repo: got %v, want %v", err, worktree.ErrNoHeadCommit)
	}
}

func TestServiceEnsureReuseSubdirInspectAndRemovePreservesBranch(t *testing.T) {
	t.Parallel()
	pm := newDirectProcessManager()
	homePaths := home.Paths{Root: t.TempDir()}
	svc := New(pm, homePaths)
	repoDir := initGitRepo(t, pm, true)
	subDir := filepath.Join(repoDir, "packages", "app")

	// Create worktree from subdirectory.
	ws, err := svc.Ensure(t.Context(), worktree.EnsureSpec{
		RepoPath: subDir, OwnerID: "issue-42", BranchName: "baton/issue-42",
	})
	if err != nil {
		t.Fatalf("Ensure: %v", err)
	}
	if ws.Reused {
		t.Fatalf("expected Reused=false on initial create")
	}
	if filepath.Base(ws.WorktreeRoot) != "issue-42" {
		t.Fatalf("unexpected WorktreeRoot: %s", ws.WorktreeRoot)
	}
	wantWorkDir := filepath.Join(ws.WorktreeRoot, "packages", "app")
	if ws.WorkDir != wantWorkDir {
		t.Fatalf("WorkDir = %q, want %q", ws.WorkDir, wantWorkDir)
	}

	// Dirty a file and inspect.
	if err := os.WriteFile(filepath.Join(ws.WorkDir, "change.txt"), []byte("dirty\n"), 0o600); err != nil {
		t.Fatalf("write dirty file: %v", err)
	}
	status, err := svc.Inspect(t.Context(), ws.WorktreeRoot)
	if err != nil {
		t.Fatalf("Inspect: %v", err)
	}
	if !status.Exists || status.BranchName != "baton/issue-42" || status.DirtyFiles != 1 {
		t.Fatalf("unexpected status: %+v", status)
	}

	// Second Ensure reuses existing worktree.
	ws2, err := svc.Ensure(t.Context(), worktree.EnsureSpec{
		RepoPath: subDir, OwnerID: "issue-42", BranchName: "baton/issue-42",
	})
	if err != nil {
		t.Fatalf("Ensure reuse: %v", err)
	}
	if !ws2.Reused || ws2.WorkDir != ws.WorkDir {
		t.Fatalf("expected Reused=true, got %+v", ws2)
	}

	// Remove deletes directory but keeps local branch.
	if err := svc.Remove(t.Context(), repoDir, ws.WorktreeRoot); err != nil {
		t.Fatalf("Remove: %v", err)
	}
	if _, err := os.Stat(ws.WorktreeRoot); !errors.Is(err, os.ErrNotExist) {
		t.Fatalf("expected worktree dir removed, stat err = %v", err)
	}
	refCheck := mustGit(t, pm, repoDir, "branch", "--list", "baton/issue-42")
	if !strings.Contains(refCheck, "baton/issue-42") {
		t.Fatalf("expected branch baton/issue-42 preserved, got %q", refCheck)
	}

	// Re-Ensure attaches to the preserved branch seamlessly.
	ws3, err := svc.Ensure(t.Context(), worktree.EnsureSpec{
		RepoPath: subDir, OwnerID: "issue-42", BranchName: "baton/issue-42",
	})
	if err != nil {
		t.Fatalf("Ensure after remove: %v", err)
	}
	if ws3.Reused {
		t.Fatalf("expected Reused=false after remove")
	}
}

func TestServiceSecurityValidationAndConcurrency(t *testing.T) {
	t.Parallel()
	pm := newDirectProcessManager()
	homePaths := home.Paths{Root: t.TempDir()}
	svc := New(pm, homePaths)
	repoDir := initGitRepo(t, pm, true)

	// Invalid owner IDs and branch names must be rejected.
	for _, spec := range []worktree.EnsureSpec{
		{RepoPath: repoDir, OwnerID: "../escape", BranchName: "baton/issue-1"},
		{RepoPath: repoDir, OwnerID: "a/b", BranchName: "baton/issue-1"},
		{RepoPath: repoDir, OwnerID: "issue-1", BranchName: "-bad-flag"},
		{RepoPath: repoDir, OwnerID: "issue-1", BranchName: "bad..branch"},
	} {
		if _, err := svc.Ensure(t.Context(), spec); !errors.Is(err, worktree.ErrInvalidOwnerID) {
			t.Fatalf("Ensure(%+v): got %v, want %v", spec, err, worktree.ErrInvalidOwnerID)
		}
	}

	// Remove rejects paths outside <home>/worktrees/.
	if err := svc.Remove(t.Context(), repoDir, repoDir); !errors.Is(err, worktree.ErrPathOutsideRepo) {
		t.Fatalf("Remove outside root: got %v, want %v", err, worktree.ErrPathOutsideRepo)
	}

	// Concurrent Ensure calls on the same repo must all succeed via per-common-dir mutex.
	const workers = 5
	var wg sync.WaitGroup
	errsCh := make(chan error, workers)
	for i := range workers {
		wg.Add(1)
		go func(n int) {
			defer wg.Done()
			_, err := svc.Ensure(t.Context(), worktree.EnsureSpec{
				RepoPath:   repoDir,
				OwnerID:    fmt.Sprintf("concurrent-%d", n),
				BranchName: fmt.Sprintf("baton/issue-%d", n+100),
			})
			if err != nil {
				errsCh <- err
			}
		}(i)
	}
	wg.Wait()
	close(errsCh)
	for err := range errsCh {
		t.Fatalf("concurrent Ensure failed: %v", err)
	}
}

func TestServiceProbeBranchAndRemotes(t *testing.T) {
	t.Parallel()
	pm := newDirectProcessManager()
	homePaths := home.Paths{Root: t.TempDir()}
	svc := New(pm, homePaths)
	repoDir := initGitRepo(t, pm, true)

	mustGit(t, pm, repoDir, "checkout", "-b", "feat/github-test")
	mustGit(t, pm, repoDir, "remote", "add", "origin", "git@github.com:octo/fork.git")
	mustGit(t, pm, repoDir, "remote", "add", "upstream", "https://github.com/org/main-repo.git")
	mustGit(t, pm, repoDir, "remote", "set-url", "--push", "origin", "git@github.com:octo/fork-push.git")

	probe, err := svc.Probe(t.Context(), repoDir)
	if err != nil {
		t.Fatalf("Probe: %v", err)
	}
	if probe.CurrentBranch != "feat/github-test" {
		t.Fatalf("CurrentBranch = %q, want %q", probe.CurrentBranch, "feat/github-test")
	}
	if len(probe.Remotes) != 2 {
		t.Fatalf("len(Remotes) = %d, want 2: %+v", len(probe.Remotes), probe.Remotes)
	}
	if probe.Remotes[0].Name != "origin" ||
		probe.Remotes[0].FetchURL != "git@github.com:octo/fork.git" ||
		probe.Remotes[0].PushURL != "git@github.com:octo/fork-push.git" {
		t.Fatalf("unexpected origin remote: %+v", probe.Remotes[0])
	}
	if probe.Remotes[1].Name != "upstream" ||
		probe.Remotes[1].FetchURL != "https://github.com/org/main-repo.git" ||
		probe.Remotes[1].PushURL != "https://github.com/org/main-repo.git" {
		t.Fatalf("unexpected upstream remote: %+v", probe.Remotes[1])
	}

	// Detached HEAD reports empty CurrentBranch.
	mustGit(t, pm, repoDir, "checkout", "--detach", "HEAD")
	detached, err := svc.Probe(t.Context(), repoDir)
	if err != nil {
		t.Fatalf("Probe detached: %v", err)
	}
	if detached.CurrentBranch != "" {
		t.Fatalf("detached CurrentBranch = %q, want empty", detached.CurrentBranch)
	}
}
