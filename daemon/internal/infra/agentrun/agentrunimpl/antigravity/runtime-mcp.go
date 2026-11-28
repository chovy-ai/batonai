package antigravity

import (
	"context"
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun/agentrunimpl/adapter"
)

// RuntimeMCPServers reads the CLI global catalog, excluding workspace and plugin entries.
func (a *Adapter) RuntimeMCPServers(ctx context.Context) ([]agentrun.RuntimeMCPServer, error) {
	dir, err := adapter.LocalDir(a.localHome, ".gemini")
	if err != nil {
		return nil, fmt.Errorf("resolve antigravity MCP configuration: %w", err)
	}
	servers, err := adapter.ReadRuntimeMCPServers(ctx, filepath.Join(dir, "config"), "mcp_config.json")
	if err != nil {
		return nil, fmt.Errorf("read antigravity MCP catalog: %w", err)
	}
	return servers, nil
}

// writeInheritedMCP keeps native auth, tool filters and timeouts in the managed home.
// Managed entries travel over ACP; same-name native entries were removed by the manager.
func writeInheritedMCP(root *os.Root, launch *agentrun.Launch) error {
	entries := make(map[string]any)
	if launch != nil {
		for _, server := range launch.MCPServers {
			if server.NativeConfig != nil {
				entries[server.Name] = server.NativeConfig
			}
		}
	}
	data, err := json.Marshal(map[string]any{"mcpServers": entries})
	if err != nil {
		return fmt.Errorf("encode inherited antigravity MCP: %w", err)
	}
	if err := root.MkdirAll("config", 0o700); err != nil {
		return fmt.Errorf("create antigravity MCP directory: %w", err)
	}
	if err := adapter.WriteHomeFile(root, "config/mcp_config.json", data); err != nil {
		return fmt.Errorf("write inherited antigravity MCP: %w", err)
	}
	return nil
}
