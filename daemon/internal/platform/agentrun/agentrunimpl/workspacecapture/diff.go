package workspacecapture

import (
	"fmt"
	"os"
	"path"
	"slices"
	"strings"

	"github.com/chovy-ai/batonai/daemon/internal/platform/agentrun"
)

// Changes compares snapshots of the same directory and excludes changes already reported by the provider.
func Changes(before, after Snapshot, reported map[string]bool) ([]agentrun.FileEdit, bool) {
	if before.root == nil || after.root == nil || !os.SameFile(before.root, after.root) {
		return nil, false
	}
	names := make([]string, 0, len(before.files)+len(after.files))
	for name := range before.files {
		names = append(names, name)
	}
	for name := range after.files {
		if _, exists := before.files[name]; !exists {
			names = append(names, name)
		}
	}
	slices.Sort(names)
	complete := before.complete && after.complete && before.contentComplete && after.contentComplete
	edits := make([]agentrun.FileEdit, 0)
	const maxChanges = 40
	for _, name := range names {
		if reported[name] {
			continue
		}
		if edit, ok := compareFile(name, before, after); ok {
			if len(edits) == maxChanges {
				return edits, false
			}
			edits = append(edits, edit)
		}
	}
	return edits, complete
}

func compareFile(name string, before, after Snapshot) (agentrun.FileEdit, bool) {
	old, existed := before.files[name]
	next, exists := after.files[name]
	edit := agentrun.FileEdit{Path: name, Evidence: "workspace"}
	switch {
	case existed && exists && old.known && next.known && old.digest != next.digest:
		edit.Kind = agentrun.FileUpdate
	case !existed && exists && before.complete && !before.wasIgnored(name):
		edit.Kind, old.text = agentrun.FileAdd, true
	case existed && !exists && after.complete && !after.wasIgnored(name):
		edit.Kind, next.text = agentrun.FileDelete, true
	default:
		return edit, false
	}
	if old.text && next.text {
		edit.Diff = textPatch(old.body, next.body)
	}
	return edit, true
}

func (snapshot Snapshot) wasIgnored(name string) bool {
	for name != "." {
		if snapshot.ignored[name] {
			return true
		}
		name = path.Dir(name)
	}
	return false
}

func textLines(value string) []string {
	if value == "" {
		return nil
	}
	lines := strings.SplitAfter(value, "\n")
	if lines[len(lines)-1] == "" {
		lines = lines[:len(lines)-1]
	}
	return lines
}

func textPatch(old, next string) string {
	before, after := textLines(old), textLines(next)
	start := 0
	for start < len(before) && start < len(after) && before[start] == after[start] {
		start++
	}
	i, j := len(before), len(after)
	for i > start && j > start && before[i-1] == after[j-1] {
		i--
		j--
	}
	const maxPatchBytes = 16 << 10
	var patch strings.Builder
	fmt.Fprintf(&patch, "@@ -%d,%d +%d,%d @@\n", start+1, i-start, start+1, j-start)
	write := func(lines []string, prefix string) {
		for _, line := range lines {
			if patch.Len()+len(line)+2 > maxPatchBytes {
				patch.WriteString("…\n")
				return
			}
			patch.WriteString(prefix)
			patch.WriteString(line)
			if !strings.HasSuffix(line, "\n") {
				patch.WriteByte('\n')
			}
		}
	}
	write(before[start:i], "-")
	write(after[start:j], "+")
	return patch.String()
}
