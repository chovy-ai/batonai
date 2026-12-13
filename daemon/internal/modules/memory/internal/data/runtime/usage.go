package runtime

import (
	"context"
	"encoding/json"
	"path/filepath"
	"strings"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	bizstore "github.com/chovy-ai/batonai/daemon/internal/modules/memory/internal/biz/store"
)

// ObserveUsage returns a post-commit listener for agentrun.ObserveCommitted that records
// file reads against mounted memory directories into .memory/usage.json (§7.4).
func ObserveUsage(mgr *bizstore.Manager) func(context.Context, *agentrun.Session, []agentrun.SessionEvent) {
	return func(ctx context.Context, sess *agentrun.Session, events []agentrun.SessionEvent) {
		if mgr == nil || sess == nil || sess.Owner.Kind == DreamingOwnerKind {
			return
		}
		var paths []string
		for i := range events {
			ev := &events[i]
			if ev.Type != string(agentrun.EventItemCompleted) || len(ev.Payload) == 0 {
				continue
			}
			var item agentrun.Item
			if err := json.Unmarshal(ev.Payload, &item); err != nil {
				continue
			}
			paths = append(paths, extractReadPaths(&item)...)
		}
		if len(paths) > 0 {
			mgr.RecordReadPaths(ctx, sess.ID, paths)
		}
	}
}

func extractReadPaths(item *agentrun.Item) []string {
	if item.Kind != agentrun.ItemToolCall || len(item.Input) == 0 {
		return nil
	}
	tool := strings.ToLower(item.Tool)
	if !isReadTool(tool) {
		return nil
	}
	var fields map[string]any
	if err := json.Unmarshal(item.Input, &fields); err != nil {
		return nil
	}
	var out []string
	for _, key := range []string{"file_path", "path", "AbsolutePath", "TargetFile", "filename", "file"} {
		if val, ok := fields[key].(string); ok {
			val = strings.TrimSpace(val)
			if filepath.IsAbs(val) {
				out = append(out, filepath.Clean(val))
			}
		}
	}
	return out
}

func isReadTool(tool string) bool {
	switch tool {
	case "read", "read_file", "view_file", "grep", "grep_search", "glob", "find_by_name", "list_dir":
		return true
	default:
		return strings.Contains(tool, "read") || strings.Contains(tool, "view") || strings.Contains(tool, "grep")
	}
}
