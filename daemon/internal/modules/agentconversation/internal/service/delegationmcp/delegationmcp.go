// Package delegationmcp adapts stdio MCP tool calls to the daemon's DelegationToolService (9.3.27).
// It serves one conversation: every request carries that conversation's ID and HMAC token, and the
// daemon decides what the conversation may do. Business failures return as MCP tool errors
// (isError), so the provider records the call as failed.
package delegationmcp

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

// Config identifies the daemon and the conversation the tools act for.
type Config struct {
	Endpoint, Fingerprint, ConversationID, Token string
}

// Run serves a stdio session using a pinned daemon certificate until ctx ends or stdin closes.
func Run(ctx context.Context, config Config) error {
	if config.ConversationID == "" || config.Token == "" {
		return errors.New("missing delegation conversation credentials")
	}
	httpClient, err := daemonclient.Pinned(ctx, config.Endpoint, config.Fingerprint)
	if err != nil {
		return fmt.Errorf("connect delegation tools to the daemon: %w", err)
	}
	defer httpClient.CloseIdleConnections()
	tools := delegationTools{
		client: daemonv1connect.NewDelegationToolServiceClient(httpClient, config.Endpoint),
		caller: &v1.DelegationCaller{ConversationId: config.ConversationID, Token: config.Token},
	}
	server := mcp.NewServer(&mcp.Implementation{Name: "batonai_delegation", Version: "1.0.0"}, nil)
	tools.register(server)
	if err := server.Run(ctx, &mcp.StdioTransport{}); err != nil {
		return fmt.Errorf("serve delegation tools: %w", err)
	}
	return nil
}

type delegationTools struct {
	client daemonv1connect.DelegationToolServiceClient
	caller *v1.DelegationCaller
}

type createInput struct {
	Provider        string `json:"provider" jsonschema:"claude, codex, or antigravity, from delegation_targets"`
	Task            string `json:"task" jsonschema:"Complete, self-contained instructions for the child agent"`
	Title           string `json:"title,omitempty" jsonschema:"Short label shown to the user; defaults to the task's first line"`
	Model           string `json:"model,omitempty" jsonschema:"Model id from delegation_targets; empty for the provider default"`
	ReasoningEffort string `json:"reasoning_effort,omitempty" jsonschema:"Reasoning effort id of the model; empty for its default"`
}

type childInput struct {
	ConversationID string `json:"conversation_id" jsonschema:"The conversation_id returned by delegation_create"`
}

func (t *delegationTools) register(server *mcp.Server) {
	addTool(server, "delegation_targets", "List the providers and models you can delegate to.", t.targets)
	addTool(server, "delegation_create",
		"Start a BatonAI subagent in an openable child conversation in the same working directory. Returns at once; finish your turn and you will be woken with the result.",
		t.create)
	addTool(server, "delegation_read", "Read a delegated conversation's status and, once it ended, its final answer.", t.read)
	addTool(server, "delegation_cancel", "Stop a delegated conversation's task. You are not woken for your own cancel.", t.cancel)
}

func addTool[Input any](server *mcp.Server, name, description string, call func(context.Context, *Input) (proto.Message, error)) {
	mcp.AddTool(server, &mcp.Tool{Name: name, Description: description},
		func(ctx context.Context, _ *mcp.CallToolRequest, input Input) (*mcp.CallToolResult, any, error) {
			data, err := call(ctx, &input)
			if err != nil {
				return nil, nil, err
			}
			payload, err := (protojson.MarshalOptions{UseProtoNames: true, EmitUnpopulated: true}).Marshal(data)
			if err != nil {
				return nil, nil, fmt.Errorf("encode delegation tool output: %w", err)
			}
			return &mcp.CallToolResult{Content: []mcp.Content{&mcp.TextContent{Text: string(payload)}}}, nil, nil
		})
}

func (t *delegationTools) targets(ctx context.Context, _ *struct{}) (proto.Message, error) {
	out, err := t.client.ListTargets(ctx, connect.NewRequest(&v1.ListTargetsRequest{Caller: t.caller}))
	return toolResult(out, err, (*v1.ListTargetsResponse).GetData)
}

func (t *delegationTools) create(ctx context.Context, in *createInput) (proto.Message, error) {
	out, err := t.client.CreateDelegation(ctx, connect.NewRequest(&v1.CreateDelegationRequest{
		Caller: t.caller, Provider: in.Provider, Task: in.Task, Title: in.Title, Model: in.Model, ReasoningEffort: in.ReasoningEffort,
	}))
	return toolResult(out, err, (*v1.CreateDelegationResponse).GetData)
}

func (t *delegationTools) read(ctx context.Context, in *childInput) (proto.Message, error) {
	out, err := t.client.ReadDelegation(ctx, connect.NewRequest(&v1.ReadDelegationRequest{Caller: t.caller, ConversationId: in.ConversationID}))
	return toolResult(out, err, (*v1.ReadDelegationResponse).GetData)
}

func (t *delegationTools) cancel(ctx context.Context, in *childInput) (proto.Message, error) {
	out, err := t.client.CancelDelegation(ctx, connect.NewRequest(&v1.CancelDelegationRequest{Caller: t.caller, ConversationId: in.ConversationID}))
	return toolResult(out, err, (*v1.CancelDelegationResponse).GetData)
}

func toolResult[Rsp any, Data proto.Message, RspPtr interface {
	*Rsp
	GetCode() int32
	GetMsg() string
}](res *connect.Response[Rsp], err error, data func(RspPtr) Data) (proto.Message, error) {
	if err != nil {
		return nil, fmt.Errorf("call daemon delegation tools: %w", err)
	}
	message := RspPtr(res.Msg)
	if message.GetCode() != 0 {
		return nil, fmt.Errorf("daemon delegation error %d: %s", message.GetCode(), message.GetMsg())
	}
	return data(message), nil
}
