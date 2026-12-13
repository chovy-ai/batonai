package antigravity

import (
	"encoding/json"
	"os"
	"path/filepath"
	"testing"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
)

func TestInheritedMCPKeepsNativeConfigSeparateFromACP(t *testing.T) {
	t.Parallel()
	dir := t.TempDir()
	if err := os.MkdirAll(filepath.Join(dir, "config"), 0o700); err != nil {
		t.Fatal(err)
	}
	config := `{"mcpServers":{"remote":{"serverUrl":"https://example.test","headers":{"Authorization":"fixture"},"timeoutSeconds":600},"off":{"command":"unused","disabled":true}}}`
	if err := os.WriteFile(filepath.Join(dir, "config", "mcp_config.json"), []byte(config), 0o600); err != nil {
		t.Fatal(err)
	}
	a := &Adapter{localHome: dir}
	entries, err := a.RuntimeMCPServers(t.Context())
	if err != nil {
		t.Fatal(err)
	}
	if len(entries) != 1 || entries[0].Server.URL != "https://example.test" {
		t.Fatalf("catalog: %+v", entries)
	}
	launch := &agentrun.Launch{MCPServers: []agentrun.MCPServer{entries[0].Server, {Name: "managed", Command: "tool"}}}
	root, err := os.OpenRoot(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		if err := root.Close(); err != nil {
			t.Error(err)
		}
	})
	if err := writeInheritedMCP(root, launch); err != nil {
		t.Fatal(err)
	}
	data, err := root.ReadFile("config/mcp_config.json")
	if err != nil {
		t.Fatal(err)
	}
	var got struct {
		Servers map[string]map[string]any `json:"mcpServers"`
	}
	if err := json.Unmarshal(data, &got); err != nil {
		t.Fatal(err)
	}
	if len(got.Servers) != 1 || got.Servers["remote"]["timeoutSeconds"] != float64(600) {
		t.Fatal("native options lost")
	}
	acp := acpMCPServers(launch.MCPServers)
	if len(acp) != 1 || acp[0]["name"] != "managed" {
		t.Fatal("inherited server duplicated over ACP")
	}
	if err := writeInheritedMCP(root, nil); err != nil {
		t.Fatal(err)
	}
	data, err = root.ReadFile("config/mcp_config.json")
	if err != nil {
		t.Fatal(err)
	}
	if string(data) != `{"mcpServers":{}}` {
		t.Fatal("removed inherited servers remain installed")
	}
}
