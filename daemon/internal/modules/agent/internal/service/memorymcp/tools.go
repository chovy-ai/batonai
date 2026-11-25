package memorymcp

import (
	"context"
	"errors"
	"fmt"

	"connectrpc.com/connect"
	"github.com/modelcontextprotocol/go-sdk/mcp"
	"google.golang.org/protobuf/encoding/protojson"
	"google.golang.org/protobuf/proto"

	"github.com/chovy-ai/batonai/daemon/internal/shared/rpc/daemonclient"
	v1 "github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1"
	"github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1/daemonv1connect"
)

// Run serves a stdio session using a pinned daemon certificate.
func Run(ctx context.Context, config Config) error {
	if config.SessionID == "" || config.Token == "" {
		return errors.New("missing memory session credentials")
	}
	httpClient, err := daemonclient.Pinned(ctx, config.Endpoint, config.Fingerprint)
	if err != nil {
		return fmt.Errorf("connect memory tools to the daemon: %w", err)
	}
	defer httpClient.CloseIdleConnections()
	tools := memoryTools{client: daemonv1connect.NewMemoryToolServiceClient(httpClient, config.Endpoint), config: config}
	server := mcp.NewServer(&mcp.Implementation{Name: "batonai_memory", Version: "1.0.0"}, nil)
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

type pathInput struct {
	Path string `json:"path" jsonschema:"Entry path such as feedback/slug or project/general/slug"`
}

type searchInput struct {
	Query string `json:"query" jsonschema:"Words to find in titles, descriptions and bodies"`
}

type writeInput struct {
	Path        string `json:"path" jsonschema:"Entry path such as feedback/slug or project/general/slug"`
	Title       string `json:"title" jsonschema:"One line, 1–100 characters"`
	Description string `json:"description" jsonschema:"One line, 1–200 characters"`
	Body        string `json:"body" jsonschema:"Non-empty Markdown, at most 8KB"`
	Update      bool   `json:"update,omitempty" jsonschema:"Set true to replace an existing entry"`
}

func (t *memoryTools) register(server *mcp.Server) {
	addTool(server, "memory_list", "List the agent's memory entries.", t.list)
	addTool(server, "memory_read", "Read a memory entry and its Markdown body.", t.read)
	addTool(server, "memory_search", "Search memory titles, descriptions and bodies.", t.search)
	addTool(server, "memory_write", "Save or update a persistent memory entry.", t.write)
	addTool(server, "memory_delete", "Move a persistent memory entry to trash.", t.delete)
}

func addTool[Input any](server *mcp.Server, name, description string, call func(context.Context, Input) (proto.Message, error)) {
	mcp.AddTool(server, &mcp.Tool{Name: name, Description: description},
		func(ctx context.Context, _ *mcp.CallToolRequest, input Input) (*mcp.CallToolResult, any, error) {
			data, err := call(ctx, input)
			if err != nil {
				return nil, nil, err
			}
			payload, err := (protojson.MarshalOptions{UseProtoNames: true, EmitUnpopulated: true}).Marshal(data)
			if err != nil {
				return nil, nil, fmt.Errorf("encode memory tool output: %w", err)
			}
			return &mcp.CallToolResult{Content: []mcp.Content{&mcp.TextContent{Text: string(payload)}}}, nil, nil
		})
}

func (t *memoryTools) list(ctx context.Context, _ struct{}) (proto.Message, error) {
	out, err := t.client.List(ctx, connect.NewRequest(&v1.ListRequest{
		AgentSessionId: t.config.SessionID, Token: t.config.Token,
	}))
	return toolResult(out, err, (*v1.ListResponse).GetData)
}

func (t *memoryTools) read(ctx context.Context, in pathInput) (proto.Message, error) {
	out, err := t.client.Read(ctx, connect.NewRequest(&v1.ReadRequest{
		AgentSessionId: t.config.SessionID, Token: t.config.Token, Path: in.Path,
	}))
	return toolResult(out, err, (*v1.ReadResponse).GetData)
}

func (t *memoryTools) search(ctx context.Context, in searchInput) (proto.Message, error) {
	out, err := t.client.Search(ctx, connect.NewRequest(&v1.SearchRequest{
		AgentSessionId: t.config.SessionID, Token: t.config.Token, Query: in.Query,
	}))
	return toolResult(out, err, (*v1.SearchResponse).GetData)
}

func (t *memoryTools) write(ctx context.Context, in writeInput) (proto.Message, error) {
	out, err := t.client.Write(ctx, connect.NewRequest(&v1.WriteRequest{
		AgentSessionId: t.config.SessionID, Token: t.config.Token,
		Entry: &v1.MemoryToolWrite{Path: in.Path, Title: in.Title, Description: in.Description, Body: in.Body, Update: in.Update},
	}))
	return toolResult(out, err, (*v1.WriteResponse).GetData)
}

func (t *memoryTools) delete(ctx context.Context, in pathInput) (proto.Message, error) {
	out, err := t.client.Delete(ctx, connect.NewRequest(&v1.DeleteRequest{
		AgentSessionId: t.config.SessionID, Token: t.config.Token, Path: in.Path,
	}))
	return toolResult(out, err, (*v1.DeleteResponse).GetData)
}

func toolResult[Rsp any, Data proto.Message, RspPtr interface {
	*Rsp
	GetCode() int32
	GetMsg() string
}](res *connect.Response[Rsp], err error, data func(RspPtr) Data) (proto.Message, error) {
	if err != nil {
		return nil, fmt.Errorf("call daemon memory tools: %w", err)
	}
	message := RspPtr(res.Msg)
	if message.GetCode() != 0 {
		return nil, fmt.Errorf("daemon memory error %d: %s", message.GetCode(), message.GetMsg())
	}
	return data(message), nil
}
