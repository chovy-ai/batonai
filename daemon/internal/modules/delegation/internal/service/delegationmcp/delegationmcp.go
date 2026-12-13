// Package delegationmcp adapts stdio MCP tool calls to the daemon's signed delegation RPCs.
package delegationmcp

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"

	"connectrpc.com/connect"
	"github.com/modelcontextprotocol/go-sdk/mcp"
	"google.golang.org/protobuf/encoding/protojson"
	"google.golang.org/protobuf/proto"

	"github.com/chovy-ai/batonai/daemon/internal/modules/delegation/contract"
	"github.com/chovy-ai/batonai/daemon/internal/shared/rpc/daemonclient"
	v1 "github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1"
	"github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1/daemonv1connect"
)

// Config identifies the pinned daemon endpoint and calling session credentials.
type Config struct {
	Endpoint    string
	Fingerprint string
	SessionID   string
	Token       string
}

// Run serves a stdio delegation MCP bridge against the pinned daemon endpoint.
func Run(ctx context.Context, cfg Config) error {
	if cfg.SessionID == "" || cfg.Token == "" {
		return errors.New("missing delegation session credentials")
	}
	httpClient, err := daemonclient.Pinned(ctx, cfg.Endpoint, cfg.Fingerprint)
	if err != nil {
		return fmt.Errorf("connect delegation tools to daemon: %w", err)
	}
	defer httpClient.CloseIdleConnections()
	tools := delegationTools{
		client: daemonv1connect.NewDelegationToolServiceClient(httpClient, cfg.Endpoint),
		caller: &v1.DelegationCaller{SessionId: cfg.SessionID, Token: cfg.Token},
	}
	server := mcp.NewServer(&mcp.Implementation{Name: contract.ServerName, Version: "1.0.0"}, nil)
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

type targetInput struct {
	Kind string `json:"kind" jsonschema:"Target kind: agent or provider"`
	ID   string `json:"id" jsonschema:"Target agent ID or provider ID"`
}

type pathInput struct {
	Path string `json:"path"`
	Kind string `json:"kind,omitempty"`
}

type createInput struct {
	Target          targetInput `json:"target"`
	Title           string      `json:"title"`
	Task            string      `json:"task"`
	Cwd             string      `json:"cwd,omitempty" jsonschema:"Optional absolute path to an existing working directory"`
	Model           string      `json:"model,omitempty" jsonschema:"Provider targets only"`
	ReasoningEffort string      `json:"reasoning_effort,omitempty" jsonschema:"Provider targets only"`
	Paths           []pathInput `json:"paths,omitempty"`
}

type sendInput struct {
	TaskID string      `json:"task_id"`
	Text   string      `json:"text"`
	Paths  []pathInput `json:"paths,omitempty"`
}

type readInput struct {
	TaskID string `json:"task_id"`
	View   string `json:"view,omitempty" jsonschema:"result, steps, or step"`
	Round  int32  `json:"round,omitempty"`
	StepID string `json:"step_id,omitempty"`
	After  string `json:"after,omitempty"`
}

type childInput struct {
	TaskID string `json:"task_id"`
}

type answerInput struct {
	TaskID        string              `json:"task_id"`
	InteractionID string              `json:"interaction_id"`
	Answers       map[string][]string `json:"answers,omitempty" jsonschema:"Question IDs mapped to selected labels or free-text answers"`
	Handover      bool                `json:"handover,omitempty"`
	Note          string              `json:"note,omitempty"`
}

func (t *delegationTools) register(server *mcp.Server) {
	addTool(server, "delegation_targets", "List available provider and agent targets and recent directories.", t.targets)
	addTool(server, "delegation_create", "Create a child task. Returns immediately; finish your turn to receive its result.", t.create)
	addTool(server, "delegation_send", "Assign another round to an existing child task.", t.send)
	addTool(server, "delegation_read", "Read a task result, ordered steps, or one step's bounded detail.", t.read)
	addTool(server, "delegation_cancel", "Cancel the latest assigned round without a completion wake.", t.cancel)
	addTool(server, "delegation_answer", "Answer a child's question or hand it over. Cannot grant permissions.", t.answer)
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

func paths(in []pathInput) []*v1.PathRef {
	out := make([]*v1.PathRef, 0, len(in))
	for i := range in {
		out = append(out, &v1.PathRef{Path: in[i].Path, Kind: in[i].Kind})
	}
	return out
}

func (t *delegationTools) targets(ctx context.Context, _ *struct{}) (proto.Message, error) {
	out, err := t.client.ListTargets(ctx, connect.NewRequest(&v1.ListTargetsRequest{Caller: t.caller}))
	return toolResult(out, err, (*v1.ListTargetsResponse).GetData)
}

func (t *delegationTools) create(ctx context.Context, in *createInput) (proto.Message, error) {
	out, err := t.client.CreateDelegation(ctx, connect.NewRequest(&v1.CreateDelegationRequest{
		Caller:          t.caller,
		Target:          &v1.DelegationTarget{Kind: in.Target.Kind, Id: in.Target.ID},
		Task:            in.Task,
		Title:           in.Title,
		Cwd:             in.Cwd,
		Model:           in.Model,
		ReasoningEffort: in.ReasoningEffort,
		Paths:           paths(in.Paths),
	}))
	return toolResult(out, err, (*v1.CreateDelegationResponse).GetData)
}

func (t *delegationTools) send(ctx context.Context, in *sendInput) (proto.Message, error) {
	out, err := t.client.SendDelegation(ctx, connect.NewRequest(&v1.SendDelegationRequest{
		Caller: t.caller,
		TaskId: in.TaskID,
		Text:   in.Text,
		Paths:  paths(in.Paths),
	}))
	return toolResult(out, err, (*v1.SendDelegationResponse).GetData)
}

func (t *delegationTools) read(ctx context.Context, in *readInput) (proto.Message, error) {
	out, err := t.client.ReadDelegation(ctx, connect.NewRequest(&v1.ReadDelegationRequest{
		Caller: t.caller,
		TaskId: in.TaskID,
		View:   in.View,
		Round:  in.Round,
		StepId: in.StepID,
		After:  in.After,
	}))
	return toolResult(out, err, (*v1.ReadDelegationResponse).GetData)
}

func (t *delegationTools) cancel(ctx context.Context, in *childInput) (proto.Message, error) {
	out, err := t.client.CancelDelegation(ctx, connect.NewRequest(&v1.CancelDelegationRequest{
		Caller: t.caller,
		TaskId: in.TaskID,
	}))
	return toolResult(out, err, (*v1.CancelDelegationResponse).GetData)
}

func (t *delegationTools) answer(ctx context.Context, in *answerInput) (proto.Message, error) {
	raw, err := json.Marshal(struct {
		Answers map[string][]string `json:"answers"`
	}{in.Answers})
	if err != nil {
		return nil, fmt.Errorf("encode child question response: %w", err)
	}
	out, err := t.client.AnswerDelegation(ctx, connect.NewRequest(&v1.AnswerDelegationRequest{
		Caller:        t.caller,
		TaskId:        in.TaskID,
		InteractionId: in.InteractionID,
		Answers:       string(raw),
		Handover:      in.Handover,
		Note:          in.Note,
	}))
	return toolResult(out, err, (*v1.AnswerDelegationResponse).GetData)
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
