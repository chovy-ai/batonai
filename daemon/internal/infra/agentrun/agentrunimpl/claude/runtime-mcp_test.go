package claude

import (
	"encoding/json"
	"os"
	"path/filepath"
	"testing"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
)

func TestUserMCPOptionsReachClaudeLaunch(t *testing.T) {
	t.Parallel()
	dir := t.TempDir()
	config := `{"mcpServers":{"remote":{"type":"sse","url":"https://example.test/mcp","headers":{"Authorization":"fixture-secret"}}},"projects":{"/repo":{"mcpServers":{"private":{"command":"ignored"}}}}}`
	if err := os.WriteFile(filepath.Join(dir, ".claude.json"), []byte(config), 0o600); err != nil {
		t.Fatal(err)
	}
	a := &Adapter{localHome: dir}
	values, err := a.RuntimeMCPServers(t.Context())
	if err != nil {
		t.Fatal(err)
	}
	if len(values) != 1 {
		t.Fatalf("unexpected catalog: %+v", values)
	}
	encoded, err := claudeMCPConfig([]agentrun.MCPServer{values[0].Server})
	if err != nil {
		t.Fatal(err)
	}
	var got struct {
		Servers map[string]struct {
			Type    string
			Headers map[string]string
		} `json:"mcpServers"`
	}
	if err := json.Unmarshal([]byte(encoded), &got); err != nil {
		t.Fatal(err)
	}
	if got.Servers["remote"].Type != "sse" || got.Servers["remote"].Headers["Authorization"] != "fixture-secret" {
		t.Fatal("native transport or auth lost")
	}
}
