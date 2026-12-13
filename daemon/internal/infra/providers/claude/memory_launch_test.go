package claude

import (
	"slices"
	"testing"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
)

func TestClaudeArgsMemoryAndDreamingFlags(t *testing.T) {
	t.Parallel()
	spec := &agentrun.Spec{
		Provider:       agentrun.ProviderClaude,
		PermissionMode: agentrun.PermissionModeAuto,
		Launch: &agentrun.Launch{
			WritableDirs:           []string{"/tmp/mem/user", "/tmp/mem/repo"},
			ReadOnlyDirs:           []string{"/tmp/export", "/tmp/mem/user"},
			DisableNativeMemory:    true,
			DisableNativeSubagents: true,
			DisableNetwork:         true,
			IsolateMCP:             true,
		},
	}
	args, err := claudeArgs(spec, claudeRef{Session: "s1", Pending: true}, false)
	if err != nil {
		t.Fatalf("claudeArgs: %v", err)
	}
	if !slices.Contains(args, "--strict-mcp-config") {
		t.Fatalf("expected --strict-mcp-config in %v", args)
	}
	if idx := slices.Index(args, "--settings"); idx < 0 || idx+1 >= len(args) || args[idx+1] != `{"autoMemoryEnabled":false}` {
		t.Fatalf("expected --settings autoMemoryEnabled:false in %v", args)
	}
	if idx := slices.Index(args, "--disallowedTools"); idx < 0 || idx+1 >= len(args) || args[idx+1] != "Agent,Task,WebFetch,WebSearch" {
		t.Fatalf("expected combined --disallowedTools in %v", args)
	}
	var addDirs []string
	for i := 0; i < len(args)-1; i++ {
		if args[i] == "--add-dir" {
			addDirs = append(addDirs, args[i+1])
		}
	}
	want := []string{"/tmp/mem/user", "/tmp/mem/repo", "/tmp/export"}
	if !slices.Equal(addDirs, want) {
		t.Fatalf("addDirs = %v, want %v", addDirs, want)
	}
}
