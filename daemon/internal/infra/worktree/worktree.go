// Package worktree provides isolated local Git worktree management for task execution.
package worktree

import (
	"context"

	"github.com/chovy-ai/batonai/shared/errs"
)

var (
	// ErrNotGitRepo reports that the target directory is not inside a Git repository.
	ErrNotGitRepo = errs.New(209001, "worktree_not_git_repo", "directory is not a git repository")
	// ErrNoHeadCommit reports that the Git repository has no valid HEAD commit to branch from.
	ErrNoHeadCommit = errs.New(209002, "worktree_no_head_commit", "git repository has no HEAD commit")
	// ErrGitFailed reports an unexpected git command failure while managing a worktree.
	ErrGitFailed = errs.New(209003, "worktree_git_failed", "git worktree command failed")
	// ErrPathOutsideRepo reports a path outside the managed worktree root or repository.
	ErrPathOutsideRepo = errs.New(209004, "worktree_path_outside_repo", "worktree path is outside the allowed root")
	// ErrInvalidOwnerID reports a malformed worktree owner identifier or branch name.
	ErrInvalidOwnerID = errs.New(209005, "worktree_invalid_owner_id", "invalid worktree owner identifier or branch name")
)

// Remote describes one configured Git remote of a local repository.
type Remote struct {
	Name     string
	FetchURL string
	PushURL  string
}

// RepoProbe describes the Git status of a local directory.
type RepoProbe struct {
	IsGitRepo     bool
	GitRoot       string // symlink-resolved repository top-level directory
	CommonDir     string // symlink-resolved git-common-dir (per-repo lock key)
	RelPath       string // offset of queried dir inside GitRoot ("." when at root)
	HasHead       bool
	HeadSHA       string
	CurrentBranch string   // current checked-out branch name (empty when detached or unborn)
	Remotes       []Remote // configured git remotes sorted by name
}

// EnsureSpec identifies a worktree to create or reuse.
type EnsureSpec struct {
	RepoPath   string // configured local directory (repository root or subdirectory)
	OwnerID    string // issue_id (determines <worktrees>/<owner_id>)
	BranchName string // e.g. "baton/issue-42"
}

// Workspace describes a prepared worktree workspace.
type Workspace struct {
	GitRoot      string
	WorktreeRoot string // <worktrees>/<owner_id>
	WorkDir      string // WorktreeRoot + RelPath (actual agent cwd)
	BranchName   string
	BaseCommit   string
	Reused       bool
}

// Status reports the current on-disk state of a managed worktree.
type Status struct {
	Exists     bool
	BranchName string
	DirtyFiles int
}

// Service probes repositories and manages isolated local Git worktrees.
// All methods reject invocation inside an active SQLite write transaction.
//
//go:generate go tool mockgen -destination=worktreetest/mock.go -package=worktreetest github.com/chovy-ai/batonai/daemon/internal/infra/worktree Service
type Service interface {
	Probe(ctx context.Context, dir string) (RepoProbe, error)
	Ensure(ctx context.Context, spec EnsureSpec) (Workspace, error)
	Remove(ctx context.Context, repoPath, worktreePath string) error
	Inspect(ctx context.Context, worktreePath string) (Status, error)
}
