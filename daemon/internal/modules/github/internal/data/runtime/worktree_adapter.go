package runtime

import (
	"context"
	"fmt"
	"os"
	"path/filepath"
	"strings"

	"github.com/chovy-ai/batonai/daemon/internal/infra/worktree"
	"github.com/chovy-ai/batonai/daemon/internal/modules/github/contract"
	bizrepo "github.com/chovy-ai/batonai/daemon/internal/modules/github/internal/biz/repo"
	"github.com/chovy-ai/batonai/daemon/internal/shared/home"
)

// WorktreeAdapter probes local directories via infra/worktree while blocking paths inside daemon home.
type WorktreeAdapter struct {
	worktrees  worktree.Service
	daemonRoot string
}

var _ bizrepo.LocalRepoProber = (*WorktreeAdapter)(nil)

// NewWorktreeAdapter constructs a WorktreeAdapter.
func NewWorktreeAdapter(worktrees worktree.Service, paths home.Paths) *WorktreeAdapter {
	return &WorktreeAdapter{worktrees: worktrees, daemonRoot: paths.Root}
}

// ProbeLocalRepo validates rawPath and inspects its Git root, current branch, and remotes.
func (w *WorktreeAdapter) ProbeLocalRepo(ctx context.Context, rawPath string) (bizrepo.LocalProbe, error) {
	trimmed := strings.TrimSpace(rawPath)
	if trimmed == "" || !filepath.IsAbs(trimmed) {
		return bizrepo.LocalProbe{}, fmt.Errorf("%w: path must be an absolute directory path", contract.ErrInvalidInput)
	}
	canonical, err := filepath.EvalSymlinks(filepath.Clean(trimmed))
	if err != nil {
		return bizrepo.LocalProbe{}, fmt.Errorf("%w: directory not accessible", contract.ErrInvalidInput)
	}
	info, err := os.Stat(canonical)
	if err != nil || !info.IsDir() {
		return bizrepo.LocalProbe{}, fmt.Errorf("%w: path must be an existing directory", contract.ErrInvalidInput)
	}
	if w.insideDaemonRoot(canonical) {
		return bizrepo.LocalProbe{}, fmt.Errorf("%w: path cannot be inside daemon state directory", contract.ErrInvalidInput)
	}
	probe, err := w.worktrees.Probe(ctx, canonical)
	if err != nil {
		return bizrepo.LocalProbe{}, fmt.Errorf("worktree probe %s: %w", canonical, err)
	}
	remotes := make([]bizrepo.LocalRemote, 0, len(probe.Remotes))
	for _, r := range probe.Remotes {
		remotes = append(remotes, bizrepo.LocalRemote{
			Name:     r.Name,
			FetchURL: r.FetchURL,
			PushURL:  r.PushURL,
		})
	}
	return bizrepo.LocalProbe{
		Path:          canonical,
		IsGitRepo:     probe.IsGitRepo,
		GitRoot:       probe.GitRoot,
		CurrentBranch: probe.CurrentBranch,
		Remotes:       remotes,
	}, nil
}

func (w *WorktreeAdapter) insideDaemonRoot(canonical string) bool {
	if w.daemonRoot == "" {
		return false
	}
	root := filepath.Clean(w.daemonRoot)
	if resolved, err := filepath.EvalSymlinks(root); err == nil {
		root = resolved
	}
	rel, err := filepath.Rel(root, canonical)
	if err != nil {
		return false
	}
	return rel == "." || (rel != ".." && !strings.HasPrefix(rel, ".."+string(os.PathSeparator)))
}
