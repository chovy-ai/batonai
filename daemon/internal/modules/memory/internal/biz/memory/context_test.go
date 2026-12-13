package memory

import (
	"errors"
	"fmt"
	"strings"
	"testing"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/modules/memory/contract"
)

func TestMemoryWriteRules(t *testing.T) {
	t.Parallel()
	good := contract.MemoryWrite{Path: "project/general/known", Title: strings.Repeat("界", 100), Description: strings.Repeat("d", 200), Body: strings.Repeat("x", memoryLimit)}
	value, err := memoryWrite("session", &good)
	if err != nil || value.Entry.Path != "project/general/known.md" || value.Entry.Source != "session" {
		t.Fatalf("write = %q, %q, %v", value.Entry.Path, value.Entry.Source, err)
	}
	for _, tc := range []struct {
		field func(*contract.MemoryWrite)
		want  error
	}{
		{func(in *contract.MemoryWrite) { in.Path = "project/elsewhere/known" }, contract.ErrInvalidMemoryPath},
		{func(in *contract.MemoryWrite) { in.Path = "feedback/../known" }, contract.ErrInvalidMemoryPath},
		{func(in *contract.MemoryWrite) { in.Path = "reference/Uppercase" }, contract.ErrInvalidMemoryPath},
		{func(in *contract.MemoryWrite) { in.Title += "x" }, contract.ErrInvalidMemory},
		{func(in *contract.MemoryWrite) { in.Description += "x" }, contract.ErrInvalidMemory},
		{func(in *contract.MemoryWrite) { in.Description = "a\nb" }, contract.ErrInvalidMemory},
		{func(in *contract.MemoryWrite) { in.Body = " \n\t" }, contract.ErrInvalidMemory},
		{func(in *contract.MemoryWrite) { in.Body = strings.Repeat("界", memoryLimit/3+1) }, contract.ErrMemoryTooLarge},
	} {
		in := good
		tc.field(&in)
		if _, err := memoryWrite("user", &in); !errors.Is(err, tc.want) {
			t.Errorf("validation error = %v, want %v", err, tc.want)
		}
	}
}

func TestFrozenSnapshotDropsOldestAndDiffsContentVersions(t *testing.T) {
	t.Parallel()
	now := time.Unix(1760000000, 0).UTC()
	var entries []contract.MemoryEntry
	for i := range 60 {
		entries = append(entries, contract.MemoryEntry{
			Path: fmt.Sprintf("reference/entry-%02d.md", i), Title: "Fixture", Description: strings.Repeat("x", 190),
			UpdatedAt: now.Add(time.Duration(i) * time.Millisecond),
		})
	}
	snap := newSnapshot(entries)
	if len(snap.Index) > memoryLimit || strings.Contains(snap.Index, "entry-00.md") || !strings.Contains(snap.Index, "entry-59.md") {
		t.Fatalf("snapshot did not retain the newest entries, length %d", len(snap.Index))
	}
	full, _ := contract.FormatMemoryIndex(entries, 0)
	if !strings.HasPrefix(full, snap.Index) || !strings.Contains(full, "entry-00.md") {
		t.Fatal("the bounded snapshot is not a prefix of the complete index")
	}
	previous := map[string]memoryLine{"reference/remain.md": {Title: "Remaining", UpdatedAt: now}, "feedback/old.md": {Title: "Old"}}
	current := map[string]memoryLine{
		"reference/remain.md":    {Title: "Remaining", UpdatedAt: now.Add(time.Millisecond)},
		"project/general/new.md": {Title: "New", UpdatedAt: now},
	}
	reminder := memoryReminder(previous, current)
	for _, want := range []string{"<system-reminder>", "+ project/general/new.md", "~ reference/remain.md", "- feedback/old.md"} {
		if !strings.Contains(reminder, want) {
			t.Errorf("missing %q from %s", want, reminder)
		}
	}
	if memoryReminder(current, current) != "" {
		t.Fatal("unchanged state generated a reminder")
	}
}
