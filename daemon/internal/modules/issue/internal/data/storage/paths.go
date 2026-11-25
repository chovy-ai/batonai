package storage

import (
	"context"
	"os"
	"path/filepath"
	"strings"

	"github.com/chovy-ai/batonai/daemon/internal/modules/issue/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/issue/internal/biz/board"
	"github.com/chovy-ai/batonai/daemon/internal/modules/issue/internal/biz/comment"
	"github.com/chovy-ai/batonai/daemon/internal/shared/home"
)

// PathValidator canonicalizes and validates optional issue cwd and local PathRef entries.
type PathValidator struct {
	daemonRoot string
}

var (
	_ board.PathValidator   = (*PathValidator)(nil)
	_ comment.PathValidator = (*PathValidator)(nil)
)

// NewPathValidator constructs a PathValidator enforcing daemon home isolation.
func NewPathValidator(paths home.Paths) *PathValidator {
	return &PathValidator{daemonRoot: paths.Root}
}

// ValidateCwd canonicalizes rawPath and verifies it is an existing directory outside daemonRoot.
func (v *PathValidator) ValidateCwd(_ context.Context, rawPath string) (string, error) {
	trimmed := strings.TrimSpace(rawPath)
	if trimmed == "" {
		return "", nil
	}
	if !filepath.IsAbs(trimmed) {
		return "", contract.ErrInvalidIssueFile
	}
	canonical, err := filepath.EvalSymlinks(filepath.Clean(trimmed))
	if err != nil {
		return "", contract.ErrInvalidIssueFile
	}
	info, err := os.Stat(canonical)
	if err != nil || !info.IsDir() {
		return "", contract.ErrInvalidIssueFile
	}
	if v.insideDaemonRoot(canonical) {
		return "", contract.ErrInvalidIssueFile
	}
	return canonical, nil
}

// ValidatePaths canonicalizes PathRef entries and verifies each exists outside daemonRoot.
func (v *PathValidator) ValidatePaths(paths []contract.PathRef) ([]contract.PathRef, error) {
	if len(paths) == 0 {
		return nil, nil
	}
	out := make([]contract.PathRef, 0, len(paths))
	seen := make(map[string]struct{}, len(paths))
	for _, ref := range paths {
		normalized, err := v.validateOnePath(ref)
		if err != nil {
			return nil, err
		}
		if _, dup := seen[normalized.Path]; dup {
			continue
		}
		seen[normalized.Path] = struct{}{}
		out = append(out, normalized)
	}
	return out, nil
}

func (v *PathValidator) validateOnePath(ref contract.PathRef) (contract.PathRef, error) {
	trimmed := strings.TrimSpace(ref.Path)
	if trimmed == "" || !filepath.IsAbs(trimmed) {
		return contract.PathRef{}, contract.ErrInvalidIssueFile
	}
	canonical, err := filepath.EvalSymlinks(filepath.Clean(trimmed))
	if err != nil {
		return contract.PathRef{}, contract.ErrInvalidIssueFile
	}
	info, err := os.Stat(canonical)
	if err != nil {
		return contract.PathRef{}, contract.ErrInvalidIssueFile
	}
	if v.insideDaemonRoot(canonical) {
		return contract.PathRef{}, contract.ErrInvalidIssueFile
	}
	kind, ok := normalizePathKind(ref.Kind, info.IsDir())
	if !ok {
		return contract.PathRef{}, contract.ErrInvalidIssueFile
	}
	return contract.PathRef{Path: canonical, Kind: kind}, nil
}

func normalizePathKind(raw string, isDir bool) (string, bool) {
	kind := strings.TrimSpace(raw)
	if kind == "" {
		if isDir {
			return "directory", true
		}
		return "file", true
	}
	if kind != "file" && kind != "directory" {
		return "", false
	}
	return kind, true
}

func (v *PathValidator) insideDaemonRoot(canonical string) bool {
	if v.daemonRoot == "" {
		return false
	}
	root := filepath.Clean(v.daemonRoot)
	if resolved, err := filepath.EvalSymlinks(root); err == nil {
		root = resolved
	}
	rel, err := filepath.Rel(root, canonical)
	if err != nil {
		return false
	}
	return rel == "." || (rel != ".." && !strings.HasPrefix(rel, ".."+string(os.PathSeparator)))
}
