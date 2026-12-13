package delegation

import (
	"context"
	"fmt"

	"github.com/chovy-ai/batonai/daemon/internal/modules/delegation/internal/service/delegationmcp"
)

// MCPConfig identifies the daemon and session for the stdio delegation MCP subcommand.
type MCPConfig struct {
	Endpoint    string
	Fingerprint string
	SessionID   string
	Token       string
}

// RunMCP serves the stdio delegation MCP bridge against a pinned daemon endpoint.
func RunMCP(ctx context.Context, cfg MCPConfig) error {
	if err := delegationmcp.Run(ctx, delegationmcp.Config{
		Endpoint:    cfg.Endpoint,
		Fingerprint: cfg.Fingerprint,
		SessionID:   cfg.SessionID,
		Token:       cfg.Token,
	}); err != nil {
		return fmt.Errorf("run delegation mcp: %w", err)
	}
	return nil
}
