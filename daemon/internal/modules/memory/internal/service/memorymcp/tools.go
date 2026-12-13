package memorymcp

import (
	"context"
	"errors"
	"fmt"

	"connectrpc.com/connect"
	"github.com/modelcontextprotocol/go-sdk/mcp"
	"google.golang.org/protobuf/encoding/protojson"

	"github.com/chovy-ai/batonai/daemon/internal/modules/memory/contract"
	"github.com/chovy-ai/batonai/daemon/internal/shared/rpc/daemonclient"
	v1 "github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1"
	"github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1/daemonv1connect"
)

// Run serves the `batonai_memory` stdio MCP server exposing only `memory_mark` (M10, M29).
func Run(ctx context.Context, config Config) error {
	if config.SessionID == "" {
		return errors.New("missing memory session ID")
	}
	httpClient, err := daemonclient.Pinned(ctx, config.Endpoint, config.Fingerprint)
	if err != nil {
		return fmt.Errorf("connect memory tools to the daemon: %w", err)
	}
	defer httpClient.CloseIdleConnections()

	tools := memoryTools{
		client: daemonv1connect.NewMemoryToolServiceClient(httpClient, config.Endpoint),
		config: config,
	}
	server := mcp.NewServer(&mcp.Implementation{Name: contract.MCPServerName, Version: "2.0.0"}, nil)
	tools.register(server)
	if err := server.Run(ctx, &mcp.StdioTransport{}); err != nil {
		return fmt.Errorf("serve memory tools: %w", err)
	}
	return nil
}

type memoryTools struct {
	client daemonv1connect.MemoryToolServiceClient
	config Config
}

type markInput struct {
	OwnerKind string `json:"owner_kind" jsonschema:"Target mounted memory store: agent, repository, or user"`
	Reason    string `json:"reason" jsonschema:"Why this behavior or fact may be worth reviewing during nightly dreaming"`
}

func (t *memoryTools) register(server *mcp.Server) {
	mcp.AddTool(server, &mcp.Tool{
		Name:        contract.MCPToolMark,
		Description: "Mark an uncertain signal or behavior for nightly dreaming review in a mounted memory store.",
	}, func(ctx context.Context, _ *mcp.CallToolRequest, input markInput) (*mcp.CallToolResult, any, error) {
		res, err := t.client.MarkMemory(ctx, connect.NewRequest(&v1.MarkMemoryRequest{
			SessionId: t.config.SessionID,
			OwnerKind: input.OwnerKind,
			Reason:    input.Reason,
		}))
		if err != nil {
			return nil, nil, fmt.Errorf("call daemon memory_mark: %w", err)
		}
		if res.Msg.GetCode() != 0 {
			return nil, nil, fmt.Errorf("daemon memory error %d: %s", res.Msg.GetCode(), res.Msg.GetMsg())
		}
		payload, err := (protojson.MarshalOptions{UseProtoNames: true, EmitUnpopulated: true}).Marshal(res.Msg.GetData())
		if err != nil {
			return nil, nil, fmt.Errorf("encode memory_mark output: %w", err)
		}
		return &mcp.CallToolResult{
			Content: []mcp.Content{&mcp.TextContent{Text: string(payload)}},
		}, nil, nil
	})
}
