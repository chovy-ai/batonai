package memory

import (
	"context"
	"fmt"

	"github.com/chovy-ai/batonai/daemon/internal/modules/memory/internal/service/memorymcp"
)

// MCPConfig identifies the daemon and session for the stdio memory MCP subcommand.
type MCPConfig struct {
	Endpoint    string
	Fingerprint string
	SessionID   string
	Token       string
}

// RunMCP serves the stdio memory MCP bridge against a pinned daemon endpoint.
func RunMCP(ctx context.Context, cfg MCPConfig) error {
	if err := memorymcp.Run(ctx, memorymcp.Config{
		Endpoint:    cfg.Endpoint,
		Fingerprint: cfg.Fingerprint,
		SessionID:   cfg.SessionID,
		Token:       cfg.Token,
	}); err != nil {
		return fmt.Errorf("run memory mcp: %w", err)
	}
	return nil
}
