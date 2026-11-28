package claude

import (
	"context"
	"fmt"
	"os"
	"path/filepath"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun/agentrunimpl/adapter"
)

// RuntimeMCPServers reads the top-level user catalog, never project-scoped entries.
func (a *Adapter) RuntimeMCPServers(ctx context.Context) ([]agentrun.RuntimeMCPServer, error) {
	source := a.localHome
	if source == "" {
		source = os.Getenv("CLAUDE_CONFIG_DIR")
	}
	dir, err := adapter.LocalDir(source, ".claude")
	if err != nil {
		return nil, fmt.Errorf("resolve claude MCP configuration: %w", err)
	}
	if source == "" {
		dir = filepath.Dir(dir)
	}
	servers, err := adapter.ReadRuntimeMCPServers(ctx, dir, ".claude.json")
	if err != nil {
		return nil, fmt.Errorf("read claude MCP catalog: %w", err)
	}
	return servers, nil
}
