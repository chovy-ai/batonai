// Package delegation assembles task coordination and its model tool transport.
package delegation

import (
	"context"
	"fmt"

	"github.com/chovy-ai/batonai/daemon/internal/modules/delegation/internal/service/delegationmcp"
)

// MCPConfig contains the signed runtime identity and pinned daemon endpoint.
type MCPConfig = delegationmcp.Config

// RunDelegationMCP serves the six delegation tools over stdio until cancellation or EOF.
func RunDelegationMCP(ctx context.Context, cfg MCPConfig) error {
	if err := delegationmcp.Run(ctx, cfg); err != nil {
		return fmt.Errorf("serve delegation tools: %w", err)
	}
	return nil
}
