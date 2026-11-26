// Package worktreeimpl implements local Git worktree isolation using infra/process.
package worktreeimpl

import (
	"context"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"sync"

	"github.com/goforj/wire"

	"github.com/chovy-ai/batonai/daemon/internal/infra/process"
	"github.com/chovy-ai/batonai/daemon/internal/infra/store"
	"github.com/chovy-ai/batonai/daemon/internal/infra/worktree"
	"github.com/chovy-ai/batonai/daemon/internal/shared/home"
)

// Service manages local Git worktrees serialized per repository common directory.
type Service struct {
	processes     process.Manager
	worktreesRoot string

	mu        sync.Mutex
	repoLocks map[string]*sync.Mutex
}

var _ worktree.Service = (*Service)(nil)

// ProviderSet binds the worktree service.
var ProviderSet = wire.NewSet(New, wire.Bind(new(worktree.Service), new(*Service)))

// New constructs a worktree Service storing worktrees under paths.Worktrees().
func New(processes process.Manager, paths home.Paths) *Service {
	return &Service{
		processes:     processes,
		worktreesRoot: paths.Worktrees(),
		repoLocks:     make(map[string]*sync.Mutex),
	}
}

// Probe inspects whether dir belongs to a Git repository with a valid HEAD commit.
func (s *Service) Probe(ctx context.Context, dir string) (worktree.RepoProbe, error) {
	if store.InWriteTx(ctx) {
		return worktree.RepoProbe{}, store.ErrInWriteTx
	}
	canonicalDir, err := canonicalExistingDir(dir)
	if err != nil {
		return worktree.RepoProbe{}, fmt.Errorf("resolve directory %q: %w", dir, err)
	}
	return s.probeCanonical(ctx, canonicalDir)
}

// Ensure creates or reuses an isolated Git worktree for the specified repository and owner.
func (s *Service) Ensure(ctx context.Context, spec worktree.EnsureSpec) (worktree.Workspace, error) {
	if store.InWriteTx(ctx) {
		return worktree.Workspace{}, store.ErrInWriteTx
	}
	if !validOwnerID(spec.OwnerID) || !validBranchName(spec.BranchName) {
		return worktree.Workspace{}, worktree.ErrInvalidOwnerID
	}
	canonicalDir, err := canonicalExistingDir(spec.RepoPath)
	if err != nil {
		return worktree.Workspace{}, fmt.Errorf("resolve repository path %q: %w", spec.RepoPath, err)
	}
	probe, err := s.probeCanonical(ctx, canonicalDir)
	if err != nil {
		return worktree.Workspace{}, err
	}
	if !probe.IsGitRepo {
		return worktree.Workspace{}, worktree.ErrNotGitRepo
	}
	if !probe.HasHead {
		return worktree.Workspace{}, worktree.ErrNoHeadCommit
	}

	if err := os.MkdirAll(s.worktreesRoot, 0o700); err != nil {
		return worktree.Workspace{}, fmt.Errorf("prepare worktrees root: %w", err)
	}
	rootCanonical, err := evalSymlinksOrClean(s.worktreesRoot)
	if err != nil {
		return worktree.Workspace{}, fmt.Errorf("resolve worktrees root: %w", err)
	}
	targetPath := filepath.Join(rootCanonical, spec.OwnerID)
	if !isDirectChild(rootCanonical, targetPath) {
		return worktree.Workspace{}, worktree.ErrPathOutsideRepo
	}

	repoMu := s.lockFor(probe.CommonDir)
	repoMu.Lock()
	defer repoMu.Unlock()

	// Self-heal stale registrations from crashed processes.
	s.pruneBestEffort(ctx, probe.GitRoot)

	reused, err := s.tryReuse(ctx, targetPath, probe.CommonDir, spec.BranchName)
	if err != nil {
		return worktree.Workspace{}, err
	}
	if !reused {
		if err := s.createWorktree(ctx, probe.GitRoot, targetPath, spec.BranchName); err != nil {
			return worktree.Workspace{}, err
		}
	}

	workDir := targetPath
	if probe.RelPath != "" && probe.RelPath != "." {
		workDir = filepath.Join(targetPath, probe.RelPath)
	}
	return worktree.Workspace{
		GitRoot:      probe.GitRoot,
		WorktreeRoot: targetPath,
		WorkDir:      workDir,
		BranchName:   spec.BranchName,
		BaseCommit:   probe.HeadSHA,
		Reused:       reused,
	}, nil
}

// Remove deletes a managed worktree checkout while preserving its branch and commits.
func (s *Service) Remove(ctx context.Context, repoPath, worktreePath string) error {
	if store.InWriteTx(ctx) {
		return store.ErrInWriteTx
	}
	if worktreePath == "" {
		return nil
	}
	rootCanonical, err := evalSymlinksOrClean(s.worktreesRoot)
	if err != nil {
		return fmt.Errorf("resolve worktrees root: %w", err)
	}
	targetCanonical, err := evalSymlinksOrClean(worktreePath)
	if err != nil {
		return fmt.Errorf("resolve worktree path: %w", err)
	}
	if !isDirectChild(rootCanonical, targetCanonical) {
		return worktree.ErrPathOutsideRepo
	}

	gitRoot, commonDir := s.resolveGitContextForRemove(ctx, repoPath, targetCanonical)
	if commonDir != "" {
		repoMu := s.lockFor(commonDir)
		repoMu.Lock()
		defer repoMu.Unlock()
	}

	if gitRoot != "" {
		return s.removeRegisteredWorktree(ctx, gitRoot, targetCanonical)
	}
	return removeDirIfExists(targetCanonical, "remove worktree directory")
}

// Inspect checks whether a managed worktree exists and reports its branch and dirty file count.
func (s *Service) Inspect(ctx context.Context, worktreePath string) (worktree.Status, error) {
	if store.InWriteTx(ctx) {
		return worktree.Status{}, store.ErrInWriteTx
	}
	if worktreePath == "" {
		return worktree.Status{Exists: false}, nil
	}
	info, err := os.Stat(worktreePath)
	if errors.Is(err, os.ErrNotExist) {
		return worktree.Status{Exists: false}, nil
	}
	if err != nil {
		return worktree.Status{}, fmt.Errorf("stat worktree path %q: %w", worktreePath, err)
	}
	if !info.IsDir() {
		return worktree.Status{Exists: false}, nil
	}
	branchRes, err := runGit(ctx, s.processes, worktreePath, "symbolic-ref", "--short", "HEAD")
	if err != nil {
		return worktree.Status{}, fmt.Errorf("read worktree branch: %w: %w", worktree.ErrGitFailed, err)
	}
	statusRes, err := runGit(ctx, s.processes, worktreePath, "status", "--porcelain")
	if err != nil {
		return worktree.Status{}, fmt.Errorf("read worktree status: %w: %w", worktree.ErrGitFailed, err)
	}
	if statusRes.exitCode != 0 {
		return worktree.Status{}, fmt.Errorf("git status failed: %s: %w", strings.TrimSpace(statusRes.stderr), worktree.ErrGitFailed)
	}
	branch := ""
	if branchRes.exitCode == 0 {
		branch = strings.TrimSpace(branchRes.stdout)
	}
	return worktree.Status{
		Exists:     true,
		BranchName: branch,
		DirtyFiles: len(splitNonEmptyLines(statusRes.stdout)),
	}, nil
}

func (s *Service) probeCanonical(ctx context.Context, canonicalDir string) (worktree.RepoProbe, error) {
	res, err := runGit(ctx, s.processes, canonicalDir, "rev-parse", "--show-toplevel", "--git-common-dir")
	if err != nil {
		return worktree.RepoProbe{}, fmt.Errorf("probe git repository: %w: %w", worktree.ErrGitFailed, err)
	}
	if res.exitCode != 0 {
		return worktree.RepoProbe{IsGitRepo: false}, nil
	}
	lines := splitNonEmptyLines(res.stdout)
	if len(lines) < 2 {
		return worktree.RepoProbe{IsGitRepo: false}, nil
	}
	topLevel := lines[0]
	commonDir := lines[1]
	if !filepath.IsAbs(commonDir) {
		commonDir = filepath.Join(canonicalDir, commonDir)
	}
	gitRoot, err := evalSymlinksOrClean(topLevel)
	if err != nil {
		return worktree.RepoProbe{}, fmt.Errorf("resolve git root: %w", err)
	}
	commonDir, err = evalSymlinksOrClean(commonDir)
	if err != nil {
		return worktree.RepoProbe{}, fmt.Errorf("resolve git common dir: %w", err)
	}
	rel, err := filepath.Rel(gitRoot, canonicalDir)
	if err != nil {
		return worktree.RepoProbe{}, fmt.Errorf("compute relative path inside git root: %w", err)
	}
	if rel == ".." || strings.HasPrefix(rel, ".."+string(os.PathSeparator)) {
		return worktree.RepoProbe{}, fmt.Errorf("directory %q outside git root %q: %w", canonicalDir, gitRoot, worktree.ErrPathOutsideRepo)
	}

	probe := worktree.RepoProbe{
		IsGitRepo: true,
		GitRoot:   gitRoot,
		CommonDir: commonDir,
		RelPath:   rel,
	}
	headRes, err := runGit(ctx, s.processes, gitRoot, "rev-parse", "--verify", "HEAD")
	if err != nil {
		return worktree.RepoProbe{}, fmt.Errorf("verify git HEAD: %w: %w", worktree.ErrGitFailed, err)
	}
	if headRes.exitCode == 0 {
		probe.HasHead = true
		probe.HeadSHA = strings.TrimSpace(headRes.stdout)
	}
	branch, err := s.probeCurrentBranch(ctx, gitRoot)
	if err != nil {
		return worktree.RepoProbe{}, err
	}
	probe.CurrentBranch = branch
	remotes, err := s.probeRemotes(ctx, gitRoot)
	if err != nil {
		return worktree.RepoProbe{}, err
	}
	probe.Remotes = remotes
	return probe, nil
}

func (s *Service) probeCurrentBranch(ctx context.Context, gitRoot string) (string, error) {
	res, err := runGit(ctx, s.processes, gitRoot, "symbolic-ref", "--short", "HEAD")
	if err != nil {
		return "", fmt.Errorf("read current branch: %w: %w", worktree.ErrGitFailed, err)
	}
	if res.exitCode != 0 {
		return "", nil
	}
	return strings.TrimSpace(res.stdout), nil
}

func (s *Service) probeRemotes(ctx context.Context, gitRoot string) ([]worktree.Remote, error) {
	res, err := runGit(ctx, s.processes, gitRoot, "remote", "-v")
	if err != nil {
		return nil, fmt.Errorf("read git remotes: %w: %w", worktree.ErrGitFailed, err)
	}
	if res.exitCode != 0 {
		return nil, nil
	}
	return parseGitRemotes(res.stdout), nil
}

func parseGitRemotes(stdout string) []worktree.Remote {
	byName := make(map[string]*worktree.Remote)
	for _, line := range splitNonEmptyLines(stdout) {
		name, rest, ok := strings.Cut(line, "\t")
		if !ok {
			continue
		}
		name = strings.TrimSpace(name)
		if name == "" {
			continue
		}
		urlPart, role, ok := parseRemoteTarget(strings.TrimSpace(rest))
		if !ok {
			continue
		}
		entry, exists := byName[name]
		if !exists {
			entry = &worktree.Remote{Name: name}
			byName[name] = entry
		}
		switch role {
		case "fetch":
			entry.FetchURL = urlPart
		case "push":
			entry.PushURL = urlPart
		}
	}
	if len(byName) == 0 {
		return nil
	}
	names := make([]string, 0, len(byName))
	for name := range byName {
		names = append(names, name)
	}
	slices.Sort(names)
	out := make([]worktree.Remote, 0, len(names))
	for _, name := range names {
		out = append(out, *byName[name])
	}
	return out
}

func parseRemoteTarget(rest string) (urlPart, role string, ok bool) {
	if prefix, found := strings.CutSuffix(rest, " (fetch)"); found {
		return strings.TrimSpace(prefix), "fetch", true
	}
	if prefix, found := strings.CutSuffix(rest, " (push)"); found {
		return strings.TrimSpace(prefix), "push", true
	}
	return "", "", false
}

func (s *Service) tryReuse(ctx context.Context, targetPath, expectedCommonDir, expectedBranch string) (bool, error) {
	info, err := os.Stat(targetPath)
	if errors.Is(err, os.ErrNotExist) {
		return false, nil
	}
	if err != nil {
		return false, fmt.Errorf("inspect existing worktree %q: %w", targetPath, err)
	}
	if !info.IsDir() {
		return false, fmt.Errorf("worktree target %q is not a directory: %w", targetPath, worktree.ErrGitFailed)
	}
	probe, err := s.probeCanonical(ctx, targetPath)
	if err != nil || !probe.IsGitRepo || probe.CommonDir != expectedCommonDir {
		return false, fmt.Errorf("existing path %q does not belong to target repository: %w", targetPath, worktree.ErrGitFailed)
	}
	branchRes, err := runGit(ctx, s.processes, targetPath, "symbolic-ref", "--short", "HEAD")
	if err != nil || branchRes.exitCode != 0 {
		return false, fmt.Errorf("inspect existing worktree branch: %w", worktree.ErrGitFailed)
	}
	if strings.TrimSpace(branchRes.stdout) != expectedBranch {
		return false, fmt.Errorf("existing worktree is on branch %q, want %q: %w", strings.TrimSpace(branchRes.stdout), expectedBranch, worktree.ErrGitFailed)
	}
	return true, nil
}

func (s *Service) createWorktree(ctx context.Context, gitRoot, targetPath, branchName string) error {
	refRes, err := runGit(ctx, s.processes, gitRoot, "show-ref", "--verify", "--quiet", "refs/heads/"+branchName)
	if err != nil {
		return fmt.Errorf("check branch ref %q: %w: %w", branchName, worktree.ErrGitFailed, err)
	}
	var addRes gitResult
	if refRes.exitCode == 0 {
		addRes, err = runGit(ctx, s.processes, gitRoot, "worktree", "add", "--", targetPath, branchName)
	} else {
		addRes, err = runGit(ctx, s.processes, gitRoot, "worktree", "add", "-b", branchName, "--", targetPath, "HEAD")
	}
	if err != nil {
		return fmt.Errorf("add git worktree: %w: %w", worktree.ErrGitFailed, err)
	}
	if addRes.exitCode != 0 {
		return fmt.Errorf("git worktree add failed: %s: %w", strings.TrimSpace(addRes.stderr), worktree.ErrGitFailed)
	}
	return nil
}

func (s *Service) resolveGitContextForRemove(ctx context.Context, repoPath, targetCanonical string) (gitRoot, commonDir string) {
	if repoPath != "" {
		if probe, ok := s.probeExistingDir(ctx, repoPath); ok {
			return probe.GitRoot, probe.CommonDir
		}
	}
	if probe, ok := s.probeExistingDir(ctx, targetCanonical); ok {
		return probe.CommonDir, probe.CommonDir
	}
	return "", ""
}

func (s *Service) probeExistingDir(ctx context.Context, dir string) (worktree.RepoProbe, bool) {
	canon, err := canonicalExistingDir(dir)
	if err != nil {
		return worktree.RepoProbe{}, false
	}
	probe, err := s.probeCanonical(ctx, canon)
	if err != nil || !probe.IsGitRepo {
		return worktree.RepoProbe{}, false
	}
	return probe, true
}

func (s *Service) removeRegisteredWorktree(ctx context.Context, gitRoot, targetCanonical string) error {
	res, err := runGit(ctx, s.processes, gitRoot, "worktree", "remove", "--force", "--", targetCanonical)
	if err != nil {
		return fmt.Errorf("remove git worktree: %w: %w", worktree.ErrGitFailed, err)
	}
	if res.exitCode != 0 {
		if rmErr := removeDirIfExists(targetCanonical, "remove orphaned worktree directory"); rmErr != nil {
			return rmErr
		}
	}
	s.pruneBestEffort(ctx, gitRoot)
	return nil
}

func (s *Service) pruneBestEffort(ctx context.Context, gitRoot string) {
	if _, err := runGit(ctx, s.processes, gitRoot, "worktree", "prune"); err != nil {
		return
	}
}

func removeDirIfExists(targetPath, label string) error {
	if _, err := os.Stat(targetPath); errors.Is(err, os.ErrNotExist) {
		return nil
	}
	if err := os.RemoveAll(targetPath); err != nil {
		return fmt.Errorf("%s: %w: %w", label, worktree.ErrGitFailed, err)
	}
	return nil
}

func (s *Service) lockFor(commonDir string) *sync.Mutex {
	s.mu.Lock()
	defer s.mu.Unlock()
	mu, ok := s.repoLocks[commonDir]
	if !ok {
		mu = &sync.Mutex{}
		s.repoLocks[commonDir] = mu
	}
	return mu
}

func canonicalExistingDir(dir string) (string, error) {
	if dir == "" || !filepath.IsAbs(dir) {
		return "", fmt.Errorf("path %q must be an absolute directory", dir)
	}
	resolved, err := filepath.EvalSymlinks(dir)
	if err != nil {
		return "", fmt.Errorf("eval symlinks for %q: %w", dir, err)
	}
	info, err := os.Stat(resolved)
	if err != nil {
		return "", fmt.Errorf("stat %q: %w", resolved, err)
	}
	if !info.IsDir() {
		return "", fmt.Errorf("path %q is not a directory", resolved)
	}
	return filepath.Clean(resolved), nil
}

func evalSymlinksOrClean(path string) (string, error) {
	abs, err := filepath.Abs(path)
	if err != nil {
		return "", fmt.Errorf("abs path %q: %w", path, err)
	}
	if resolved, err := filepath.EvalSymlinks(abs); err == nil {
		return filepath.Clean(resolved), nil
	}
	parent := filepath.Dir(abs)
	if resolvedParent, err := filepath.EvalSymlinks(parent); err == nil {
		return filepath.Clean(filepath.Join(resolvedParent, filepath.Base(abs))), nil
	}
	return filepath.Clean(abs), nil
}

func isDirectChild(parent, child string) bool {
	if parent == "" || child == "" || parent == child {
		return false
	}
	rel, err := filepath.Rel(parent, child)
	if err != nil || rel == "." || rel == ".." {
		return false
	}
	return !strings.ContainsRune(rel, os.PathSeparator) && !strings.ContainsRune(rel, '/')
}

func validOwnerID(id string) bool {
	if id == "" || len(id) > 128 {
		return false
	}
	for i := 0; i < len(id); i++ {
		c := id[i]
		if (c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') || (c >= '0' && c <= '9') || c == '_' || c == '-' {
			continue
		}
		return false
	}
	return true
}

func validBranchName(name string) bool {
	if name == "" || len(name) > 200 {
		return false
	}
	if strings.HasPrefix(name, "-") || strings.HasPrefix(name, "/") || strings.HasSuffix(name, "/") || strings.HasSuffix(name, ".") || strings.HasSuffix(name, ".lock") {
		return false
	}
	if strings.Contains(name, "..") || strings.Contains(name, "@{") || strings.Contains(name, "//") {
		return false
	}
	for i := 0; i < len(name); i++ {
		c := name[i]
		if c <= 0x20 || c == 0x7f || c == '~' || c == '^' || c == ':' || c == '?' || c == '*' || c == '[' || c == '\\' {
			return false
		}
	}
	return true
}

func splitNonEmptyLines(raw string) []string {
	var out []string
	for line := range strings.SplitSeq(strings.ReplaceAll(raw, "\r\n", "\n"), "\n") {
		if trimmed := strings.TrimSpace(line); trimmed != "" {
			out = append(out, trimmed)
		}
	}
	return out
}
