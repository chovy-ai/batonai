package antigravity

import (
	"slices"
	"testing"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
)

func TestACPAdditionalDirs(t *testing.T) {
	t.Parallel()
	dirs := acpAdditionalDirs(&agentrun.Launch{
		WritableDirs: []string{"/tmp/mem/agent", "/tmp/mem/user"},
		ReadOnlyDirs: []string{"/tmp/export", "/tmp/mem/agent"},
	})
	want := []string{"/tmp/mem/agent", "/tmp/mem/user", "/tmp/export"}
	if !slices.Equal(dirs, want) {
		t.Fatalf("acpAdditionalDirs = %v, want %v", dirs, want)
	}
}
