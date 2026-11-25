package issuemcp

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

// Run serves a stdio MCP session backed by IssueToolService over a pinned daemon certificate.
func Run(ctx context.Context, config *Config) error {
	if config == nil || config.IssueID == "" || config.SessionID == "" || config.Token == "" {
		return errors.New("missing issue tool credentials")
	}
	httpClient, err := daemonclient.Pinned(ctx, config.Endpoint, config.Fingerprint)
	if err != nil {
		return fmt.Errorf("connect issue tools to the daemon: %w", err)
	}
	defer httpClient.CloseIdleConnections()

	tools := issueTools{
		client: daemonv1connect.NewIssueToolServiceClient(httpClient, config.Endpoint),
		config: *config,
	}
	server := mcp.NewServer(&mcp.Implementation{Name: "batonai_issue", Version: "1.0.0"}, nil)
	tools.register(server)
	if err := server.Run(ctx, &mcp.StdioTransport{}); err != nil {
		return fmt.Errorf("serve issue tools: %w", err)
	}
	return nil
}

type issueTools struct {
	client daemonv1connect.IssueToolServiceClient
	config Config
}

type updateStatusInput struct {
	Status string `json:"status" jsonschema:"Target status key (e.g. in_progress, in_review, blocked, done)"`
}

type addCommentInput struct {
	Content  string  `json:"content" jsonschema:"Markdown comment body reporting progress, questions, or final summary"`
	ParentID *string `json:"parent_id,omitempty" jsonschema:"Optional comment_id to reply to"`
}

type createSubIssueInput struct {
	Title       string  `json:"title" jsonschema:"Short sub-issue title (1-200 characters)"`
	Description string  `json:"description,omitempty" jsonschema:"Optional Markdown description"`
	Status      *string `json:"status,omitempty" jsonschema:"Optional initial status key (defaults to todo)"`
	Priority    *string `json:"priority,omitempty" jsonschema:"Optional priority: urgent, high, medium, low, none"`
}

func (t *issueTools) register(server *mcp.Server) {
	addTool(server, "get_issue", "Read full details and recent comments of the currently assigned issue.", t.getIssue)
	addTool(server, "list_issue_files", "List all attached files (with local disk paths) and referenced paths on the issue and its comments.", t.listIssueFiles)
	addTool(server, "update_issue_status", "Update the status of the currently assigned issue.", t.updateIssueStatus)
	addTool(server, "add_comment", "Post a progress update, question, or final summary comment on the current issue.", t.addComment)
	addTool(server, "list_sub_issues", "List direct child sub-issues of the current issue.", t.listSubIssues)
	addTool(server, "create_sub_issue", "Create a new child sub-issue under the current issue.", t.createSubIssue)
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
				return nil, nil, fmt.Errorf("encode issue tool output: %w", err)
			}
			return &mcp.CallToolResult{Content: []mcp.Content{&mcp.TextContent{Text: string(payload)}}}, nil, nil
		})
}

func (t *issueTools) auth() *v1.ToolAuth {
	return &v1.ToolAuth{
		IssueId:   t.config.IssueID,
		SessionId: t.config.SessionID,
		Token:     t.config.Token,
	}
}

func (t *issueTools) getIssue(ctx context.Context, _ struct{}) (proto.Message, error) {
	out, err := t.client.ToolGetIssue(ctx, connect.NewRequest(&v1.ToolGetIssueRequest{Auth: t.auth()}))
	return toolResult(out, err, (*v1.ToolGetIssueResponse).GetData)
}

func (t *issueTools) listIssueFiles(ctx context.Context, _ struct{}) (proto.Message, error) {
	out, err := t.client.ToolListIssueFiles(ctx, connect.NewRequest(&v1.ToolListIssueFilesRequest{Auth: t.auth()}))
	return toolResult(out, err, (*v1.ToolListIssueFilesResponse).GetData)
}

func (t *issueTools) updateIssueStatus(ctx context.Context, in updateStatusInput) (proto.Message, error) {
	out, err := t.client.ToolUpdateIssueStatus(ctx, connect.NewRequest(&v1.ToolUpdateIssueStatusRequest{
		Auth:   t.auth(),
		Status: in.Status,
	}))
	return toolResult(out, err, (*v1.ToolUpdateIssueStatusResponse).GetData)
}

func (t *issueTools) addComment(ctx context.Context, in addCommentInput) (proto.Message, error) {
	out, err := t.client.ToolAddComment(ctx, connect.NewRequest(&v1.ToolAddCommentRequest{
		Auth:     t.auth(),
		Content:  in.Content,
		ParentId: in.ParentID,
	}))
	return toolResult(out, err, (*v1.ToolAddCommentResponse).GetData)
}

func (t *issueTools) listSubIssues(ctx context.Context, _ struct{}) (proto.Message, error) {
	out, err := t.client.ToolListSubIssues(ctx, connect.NewRequest(&v1.ToolListSubIssuesRequest{Auth: t.auth()}))
	return toolResult(out, err, (*v1.ToolListSubIssuesResponse).GetData)
}

func (t *issueTools) createSubIssue(ctx context.Context, in createSubIssueInput) (proto.Message, error) {
	out, err := t.client.ToolCreateSubIssue(ctx, connect.NewRequest(&v1.ToolCreateSubIssueRequest{
		Auth:        t.auth(),
		Title:       in.Title,
		Description: in.Description,
		Status:      in.Status,
		Priority:    in.Priority,
	}))
	return toolResult(out, err, (*v1.ToolCreateSubIssueResponse).GetData)
}

func toolResult[Rsp any, Data proto.Message, RspPtr interface {
	*Rsp
	GetCode() int32
	GetMsg() string
}](res *connect.Response[Rsp], err error, data func(RspPtr) Data) (proto.Message, error) {
	if err != nil {
		return nil, fmt.Errorf("call daemon issue tools: %w", err)
	}
	message := RspPtr(res.Msg)
	if message.GetCode() != 0 {
		return nil, fmt.Errorf("daemon issue tool error %d: %s", message.GetCode(), message.GetMsg())
	}
	return data(message), nil
}
