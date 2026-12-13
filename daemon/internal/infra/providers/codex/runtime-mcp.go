package codex

import (
	"context"
	"fmt"
	"os"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun/adapterkit"
)

// RuntimeMCPServers reads global MCP entries while preserving provider-specific options.
func (a *Adapter) RuntimeMCPServers(ctx context.Context) ([]agentrun.RuntimeMCPServer, error) {
	source := a.localHome
	if source == "" {
		source = os.Getenv("CODEX_HOME")
	}
	dir, err := adapterkit.LocalDir(source, ".codex")
	if err != nil {
		return nil, fmt.Errorf("resolve codex MCP configuration: %w", err)
	}
	servers, err := adapterkit.ReadRuntimeMCPServers(ctx, dir, codexConfigFile)
	if err != nil {
		return nil, fmt.Errorf("read codex MCP catalog: %w", err)
	}
	return servers, nil
}
