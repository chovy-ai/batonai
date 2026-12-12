package memory

import (
	"context"
	"fmt"

	"github.com/chovy-ai/batonai/daemon/internal/modules/memory/internal/service/memorymcp"
)

// MCPConfig configures the `daemon mcp memory` subprocess.
type MCPConfig = memorymcp.Config

// RunMemoryMCP serves the `batonai_memory` stdio MCP server (`memory_mark` only).
func RunMemoryMCP(ctx context.Context, cfg MCPConfig) error {
	if err := memorymcp.Run(ctx, cfg); err != nil {
		return fmt.Errorf("run memory mcp: %w", err)
	}
	return nil
}
