// Package runtime adapts infra/agentrun, infra/worktree, credentials, listener, and stream hub for modules/issue.
package runtime

import (
	"context"
	"fmt"
	"os"
	"path/filepath"

	"github.com/chovy-ai/batonai/daemon/internal/infra/worktree"
	"github.com/chovy-ai/batonai/daemon/internal/modules/issue/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/issue/internal/biz/execution"
	"github.com/chovy-ai/batonai/daemon/internal/shared/home"
)

// WorktreeAdapter bridges infra/worktree and home.Paths to execution.WorktreeManager.
type WorktreeAdapter struct {
	worktrees worktree.Service
	paths     home.Paths
}

var _ execution.WorktreeManager = (*WorktreeAdapter)(nil)

// NewWorktreeAdapter constructs a WorktreeAdapter.
func NewWorktreeAdapter(worktrees worktree.Service, paths home.Paths) *WorktreeAdapter {
	return &WorktreeAdapter{worktrees: worktrees, paths: paths}
}

// Probe inspects whether dir is inside a Git repository with a valid HEAD commit.
func (w *WorktreeAdapter) Probe(ctx context.Context, dir string) (execution.RepoProbe, error) {
	if w.worktrees == nil {
		return execution.RepoProbe{}, nil
	}
	probe, err := w.worktrees.Probe(ctx, dir)
	if err != nil {
		return execution.RepoProbe{}, fmt.Errorf("probe repository %s: %w", dir, err)
	}
	return execution.RepoProbe{
		IsGitRepo: probe.IsGitRepo,
		GitRoot:   probe.GitRoot,
		HasHead:   probe.HasHead,
	}, nil
}

// Ensure creates or reuses a per-issue Git worktree on branchName.
func (w *WorktreeAdapter) Ensure(ctx context.Context, repoPath, ownerID, branchName string) (execution.WorktreeWorkspace, error) {
	if w.worktrees == nil {
		return execution.WorktreeWorkspace{}, worktree.ErrGitFailed
	}
	ws, err := w.worktrees.Ensure(ctx, worktree.EnsureSpec{
		RepoPath:   repoPath,
		OwnerID:    ownerID,
		BranchName: branchName,
	})
	if err != nil {
		return execution.WorktreeWorkspace{}, fmt.Errorf("ensure issue worktree %s: %w", ownerID, err)
	}
	return execution.WorktreeWorkspace{
		GitRoot:      ws.GitRoot,
		WorktreeRoot: ws.WorktreeRoot,
		WorkDir:      ws.WorkDir,
		BranchName:   ws.BranchName,
		Reused:       ws.Reused,
	}, nil
}

// Remove deletes a managed worktree directory while preserving its Git branch.
func (w *WorktreeAdapter) Remove(ctx context.Context, repoPath, worktreePath string) error {
	if w.worktrees == nil {
		return nil
	}
	if err := w.worktrees.Remove(ctx, repoPath, worktreePath); err != nil {
		return fmt.Errorf("remove issue worktree %s: %w", worktreePath, err)
	}
	return nil
}

// Inspect returns the live on-disk status of an issue's managed worktree.
func (w *WorktreeAdapter) Inspect(ctx context.Context, worktreePath string) (contract.WorktreeStatus, error) {
	if w.worktrees == nil {
		return contract.WorktreeStatus{Exists: false, WorktreePath: worktreePath}, nil
	}
	st, err := w.worktrees.Inspect(ctx, worktreePath)
	if err != nil {
		return contract.WorktreeStatus{}, fmt.Errorf("inspect issue worktree %s: %w", worktreePath, err)
	}
	return contract.WorktreeStatus{
		Exists:       st.Exists,
		WorktreePath: worktreePath,
		BranchName:   st.BranchName,
		DirtyFiles:   st.DirtyFiles,
	}, nil
}

// EnsureIssueWorkspace creates and returns the private isolated workspace directory for issues without a repo.
func (w *WorktreeAdapter) EnsureIssueWorkspace(issueID string) (string, error) {
	dir := filepath.Join(w.paths.IssueWorkspaces(), issueID)
	if err := os.MkdirAll(dir, 0o700); err != nil {
		return "", fmt.Errorf("prepare issue workspace %s: %w", issueID, err)
	}
	return dir, nil
}

// CanonicalPath resolves symlinks and cleans path to use as the in_place concurrency lock key.
func (w *WorktreeAdapter) CanonicalPath(path string) (string, error) {
	cleaned := filepath.Clean(path)
	resolved, err := filepath.EvalSymlinks(cleaned)
	if err != nil {
		return "", fmt.Errorf("canonicalize path %s: %w", path, err)
	}
	return resolved, nil
}
