// Package runtime adapts infra/worktree, home.Paths, and infra/stream for modules/project.
package runtime

import (
	"context"
	"fmt"
	"os"
	"path/filepath"
	"strings"

	"github.com/chovy-ai/batonai/daemon/internal/infra/worktree"
	"github.com/chovy-ai/batonai/daemon/internal/modules/project/contract"
	bizproject "github.com/chovy-ai/batonai/daemon/internal/modules/project/internal/biz/project"
	"github.com/chovy-ai/batonai/daemon/internal/shared/home"
)

// Prober validates local directory paths and probes Git worktree readiness.
type Prober struct {
	worktrees  worktree.Service
	daemonRoot string
}

var _ bizproject.DirectoryProber = (*Prober)(nil)

// NewProber constructs a DirectoryProber enforcing daemon home boundary checks.
func NewProber(worktrees worktree.Service, paths home.Paths) *Prober {
	return &Prober{worktrees: worktrees, daemonRoot: paths.Root}
}

// ProbeDirectory canonicalizes rawPath, ensures it is an existing directory outside daemonRoot,
// and probes whether Git worktree isolation is supported.
func (p *Prober) ProbeDirectory(ctx context.Context, rawPath string) (contract.DirectoryProbe, error) {
	trimmed := strings.TrimSpace(rawPath)
	if trimmed == "" || !filepath.IsAbs(trimmed) {
		return contract.DirectoryProbe{}, contract.ErrInvalidProjectResourcePath
	}
	cleaned := filepath.Clean(trimmed)
	canonical, err := filepath.EvalSymlinks(cleaned)
	if err != nil {
		return contract.DirectoryProbe{}, contract.ErrInvalidProjectResourcePath
	}
	info, err := os.Stat(canonical)
	if err != nil || !info.IsDir() {
		return contract.DirectoryProbe{}, contract.ErrInvalidProjectResourcePath
	}
	if p.insideDaemonRoot(canonical) {
		return contract.DirectoryProbe{}, contract.ErrInvalidProjectResourcePath
	}
	probe, err := p.worktrees.Probe(ctx, canonical)
	if err != nil {
		return contract.DirectoryProbe{}, fmt.Errorf("probe directory %s: %w", canonical, err)
	}
	supportsWorktree := probe.IsGitRepo && probe.HasHead
	recommended := contract.ExecutionModeInPlace
	if supportsWorktree {
		recommended = contract.ExecutionModeWorktree
	}
	return contract.DirectoryProbe{
		Path:                     canonical,
		IsGitRepo:                probe.IsGitRepo,
		GitRoot:                  probe.GitRoot,
		HasHead:                  probe.HasHead,
		SupportsWorktree:         supportsWorktree,
		RecommendedExecutionMode: recommended,
	}, nil
}

func (p *Prober) insideDaemonRoot(canonical string) bool {
	if p.daemonRoot == "" {
		return false
	}
	root := filepath.Clean(p.daemonRoot)
	if resolved, err := filepath.EvalSymlinks(root); err == nil {
		root = resolved
	}
	rel, err := filepath.Rel(root, canonical)
	if err != nil {
		return false
	}
	return rel == "." || (rel != ".." && !strings.HasPrefix(rel, ".."+string(os.PathSeparator)))
}
