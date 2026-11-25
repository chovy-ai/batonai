package agent

import (
	"context"
	"fmt"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agent/internal/service/memorymcp"
)

// MemoryMCPConfig identifies the daemon and session for the stdio memory MCP subcommand.
type MemoryMCPConfig struct {
	Endpoint    string
	Fingerprint string
	SessionID   string
	Token       string
}

// RunMemoryMCP serves the stdio memory MCP bridge against a pinned daemon endpoint.
func RunMemoryMCP(ctx context.Context, cfg MemoryMCPConfig) error {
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
