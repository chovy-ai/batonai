package issue

import (
	"context"
	"fmt"

	"github.com/chovy-ai/batonai/daemon/internal/modules/issue/internal/service/issuemcp"
)

// MCPConfig identifies the daemon endpoint and active issue task credentials for `mcp issue`.
type MCPConfig struct {
	Endpoint    string
	Fingerprint string
	IssueID     string
	SessionID   string
	Token       string
}

// RunIssueMCP serves the stdio Issue MCP bridge against a pinned daemon endpoint.
func RunIssueMCP(ctx context.Context, cfg *MCPConfig) error {
	if err := issuemcp.Run(ctx, &issuemcp.Config{
		Endpoint:    cfg.Endpoint,
		Fingerprint: cfg.Fingerprint,
		IssueID:     cfg.IssueID,
		SessionID:   cfg.SessionID,
		Token:       cfg.Token,
	}); err != nil {
		return fmt.Errorf("run issue mcp: %w", err)
	}
	return nil
}
