package runtimeimpl_test

import (
	"os"
	"path/filepath"
	"testing"

	"github.com/chovy-ai/batonai/sandboxes/internal/runtime/runtimeimpl"
)

func TestEnsureDiskIDIsWrittenOnceAndReadOnly(t *testing.T) {
	t.Parallel()
	home := t.TempDir()
	first, err := runtimeimpl.EnsureDiskID(home)
	if err != nil || first == "" {
		t.Fatalf("first EnsureDiskID = %q, %v", first, err)
	}
	again, err := runtimeimpl.EnsureDiskID(home)
	if err != nil || again != first {
		t.Fatalf("second EnsureDiskID = %q, %v; want %q", again, err, first)
	}
	info, err := os.Stat(filepath.Join(home, "sandbox", "disk_id"))
	if err != nil {
		t.Fatalf("stat disk_id: %v", err)
	}
	if info.Mode().Perm()&0o222 != 0 {
		t.Fatalf("disk_id mode = %v, want read-only", info.Mode().Perm())
	}
	other, err := runtimeimpl.EnsureDiskID(t.TempDir())
	if err != nil || other == first {
		t.Fatalf("new disk EnsureDiskID = %q, %v; want a different id", other, err)
	}
}
