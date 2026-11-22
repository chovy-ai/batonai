package claude

import (
	"context"
	"errors"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"slices"
	"strconv"
	"strings"

	"github.com/chovy-ai/batonai/daemon/internal/platform/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/platform/agentrun/agentrunimpl/adapter"
	"github.com/chovy-ai/batonai/shared/errs"
)

const claudeHistoryPageSize = 50

var _ adapter.History = (*Adapter)(nil)

type claudeHistoryLog struct {
	relative string
	source   agentrun.NativeCandidate
}

// ListHistory reads Claude Code's local project session index without running a model.
func (a *Adapter) ListHistory(ctx context.Context, cursor string) (page agentrun.NativeHistoryPage, err error) {
	offset, err := claudeHistoryOffset(cursor)
	if err != nil {
		return page, err
	}
	root, err := openClaudeProjects()
	if errors.Is(err, fs.ErrNotExist) {
		return page, nil
	}
	if err != nil {
		return page, err
	}
	defer a.closeClaudeHistoryRoot(root)
	logs, err := listClaudeLogs(ctx, root)
	if err != nil {
		return page, err
	}
	slices.SortFunc(logs, func(a, b *claudeHistoryLog) int {
		if newest := b.source.UpdatedAt.Compare(a.source.UpdatedAt); newest != 0 {
			return newest
		}
		return strings.Compare(a.source.ID, b.source.ID)
	})
	if offset >= len(logs) {
		return page, nil
	}
	end := min(offset+claudeHistoryPageSize, len(logs))
	for i := offset; i < end; i++ {
		page.Sessions = append(page.Sessions, logs[i].source)
	}
	if end < len(logs) {
		page.NextCursor = strconv.Itoa(end)
	}
	return page, nil
}

func claudeHistoryOffset(cursor string) (int, error) {
	if cursor == "" {
		return 0, nil
	}
	offset, err := strconv.Atoi(cursor)
	if err != nil || offset < 0 {
		return 0, fmt.Errorf("invalid Claude history cursor: %w", errs.ErrInvalidArgument)
	}
	return offset, nil
}

// ForkHistory materializes an independent Claude session file while leaving the selected source intact.
func (a *Adapter) ForkHistory(ctx context.Context, id string) (agentrun.NativeHistory, error) {
	root, err := openClaudeProjects()
	if err != nil {
		return agentrun.NativeHistory{}, err
	}
	defer a.closeClaudeHistoryRoot(root)
	source, err := findClaudeLog(ctx, root, id)
	if err != nil {
		return agentrun.NativeHistory{}, err
	}
	rows, err := loadClaudeLog(ctx, root, source.relative)
	if err != nil {
		return agentrun.NativeHistory{}, err
	}
	nativeID, err := a.ids.New()
	if err != nil {
		return agentrun.NativeHistory{}, fmt.Errorf("assign imported Claude session ID: %w", err)
	}
	data, err := a.remapClaudeLog(ctx, rows, nativeID.String())
	if err != nil {
		return agentrun.NativeHistory{}, err
	}
	turns, err := a.claudeHistoryTurns(data, source.source.CreatedAt)
	if err != nil {
		return agentrun.NativeHistory{}, err
	}
	if len(turns) == 0 {
		return agentrun.NativeHistory{}, fmt.Errorf("import Claude history with no readable turns: %w", errs.ErrInvalidArgument)
	}
	target := filepath.Join(filepath.Dir(source.relative), nativeID.String()+".jsonl")
	if err := writeClaudeBranch(root, target, data); err != nil {
		return agentrun.NativeHistory{}, err
	}
	return agentrun.NativeHistory{Source: source.source, Reference: (claudeRef{Session: nativeID.String()}).encode(), Turns: turns}, nil
}

func openClaudeProjects() (*os.Root, error) {
	dir := os.Getenv("CLAUDE_CONFIG_DIR")
	if dir == "" {
		home, err := os.UserHomeDir()
		if err != nil {
			return nil, fmt.Errorf("locate Claude Code home: %w", err)
		}
		dir = filepath.Join(home, ".claude")
	}
	root, err := os.OpenRoot(filepath.Join(dir, "projects"))
	if err != nil {
		return nil, fmt.Errorf("open Claude history projects: %w", err)
	}
	return root, nil
}

func (a *Adapter) closeClaudeHistoryRoot(root *os.Root) {
	if err := root.Close(); err != nil {
		a.logger.Warn("close Claude history projects", "error", err)
	}
}
