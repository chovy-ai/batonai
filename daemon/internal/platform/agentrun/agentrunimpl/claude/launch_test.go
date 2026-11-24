package claude

import (
	"os"
	"path/filepath"
	"slices"
	"testing"

	"github.com/chovy-ai/batonai/daemon/internal/platform/agentrun"
)

func TestClaudeLaunchArgumentsAndLoginWhitelist(t *testing.T) {
	t.Parallel()
	local := t.TempDir()
	if err := os.WriteFile(filepath.Join(local, "settings.json"), []byte(`{
	  "env": {"ANTHROPIC_API_KEY":"fixture","CLAUDE_CODE_USE_BEDROCK":"1","HTTPS_PROXY":"proxy","UNRELATED":"excluded"},
	  "hooks":{"ignored":true}
	}`), 0o600); err != nil {
		t.Fatal(err)
	}
	login, err := claudeLoginEnv(local)
	if err != nil || len(login) != 3 || login["ANTHROPIC_API_KEY"] != "fixture" ||
		login["CLAUDE_CODE_USE_BEDROCK"] != "1" || login["HTTPS_PROXY"] != "proxy" {
		t.Fatalf("login keys = %d, error = %v", len(login), err)
	}
	spec := &agentrun.Spec{
		Home: t.TempDir(), Instructions: "instructions",
		MCPServers: []agentrun.MCPServer{{Name: "fixture", Command: "tool", Env: map[string]string{"BATONAI_SESSION_ID": "fixture"}}},
		Launch: &agentrun.Launch{
			AllowedTools: []string{"mcp__fixture__check", "Read"}, Args: []string{"--max-turns", "4"},
			DisableNativeSubagents: true,
		},
	}
	args, err := claudeArgs(spec, claudeRef{Session: "native-ref"}, true)
	if err != nil {
		t.Fatal(err)
	}
	for _, pair := range [][2]string{
		{"--allowedTools", "mcp__fixture__check,Read"},
		{"--disallowedTools", "Agent,Task"},
		{"--append-system-prompt", "instructions"},
		{"--system-prompt-snapshot", "off"},
		{"--resume", "native-ref"},
		{"--max-turns", "4"},
	} {
		index := slices.Index(args, pair[0])
		if index < 0 || index+1 == len(args) || args[index+1] != pair[1] {
			t.Fatalf("missing argument %q", pair[0])
		}
	}
	if !slices.Contains(args, "--strict-mcp-config") || !slices.Contains(args, "--mcp-config") {
		t.Fatal("managed MCP settings are missing")
	}
}

func TestClaudeLaunchOmitsUnsupportedSnapshotFlag(t *testing.T) {
	t.Parallel()
	args, err := claudeArgs(&agentrun.Spec{Instructions: "instructions"}, claudeRef{Session: "native-ref"}, false)
	if err != nil {
		t.Fatal(err)
	}
	if slices.Contains(args, "--system-prompt-snapshot") {
		t.Fatal("unsupported snapshot flag was passed to Claude")
	}
}
