package agentconversation

import (
	"context"
	"fmt"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/service/delegationmcp"
)

// DelegationMCPConfig identifies the daemon and conversation for the stdio delegation MCP subcommand.
type DelegationMCPConfig struct {
	Endpoint       string
	Fingerprint    string
	ConversationID string
	Token          string
}

// RunDelegationMCP serves the stdio delegation MCP bridge against a pinned daemon endpoint.
func RunDelegationMCP(ctx context.Context, cfg DelegationMCPConfig) error {
	if err := delegationmcp.Run(ctx, delegationmcp.Config{
		Endpoint:       cfg.Endpoint,
		Fingerprint:    cfg.Fingerprint,
		ConversationID: cfg.ConversationID,
		Token:          cfg.Token,
	}); err != nil {
		return fmt.Errorf("run delegation mcp: %w", err)
	}
	return nil
}
