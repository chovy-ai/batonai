package service

import (
	"context"
	"net/http"

	"connectrpc.com/connect"

	"github.com/chovy-ai/batonai/daemon/internal/modules/issue/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/issue/internal/biz/execution"
	"github.com/chovy-ai/batonai/daemon/internal/shared/rpc/reply"
	v1 "github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1"
	"github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1/daemonv1connect"
)

// IssueToolService serves Connect RPCs for the scoped Issue MCP bridge mounted on ToolRoutes.
type IssueToolService struct {
	engine *execution.Engine
}

var _ daemonv1connect.IssueToolServiceHandler = (*IssueToolService)(nil)

// NewIssueToolService constructs an IssueToolService backed by the execution Engine.
func NewIssueToolService(engine *execution.Engine) *IssueToolService {
	return &IssueToolService{engine: engine}
}

// Route mounts IssueToolService on the tool-authenticated Connect mux.
func (s *IssueToolService) Route(opts ...connect.HandlerOption) (string, http.Handler) {
	return daemonv1connect.NewIssueToolServiceHandler(s, opts...)
}

// ToolGetIssue returns the current issue and recent non-deleted comments for an active task.
func (s *IssueToolService) ToolGetIssue(ctx context.Context, req *connect.Request[v1.ToolGetIssueRequest]) (*connect.Response[v1.ToolGetIssueResponse], error) {
	view, err := s.engine.ToolGetIssue(ctx, toolAuthFromProto(req.Msg.GetAuth()))
	return reply.Of(ctx, &v1.ToolGetIssueResponse{Data: &v1.ToolGetIssueData{
		Issue:          issueView(&view.Issue),
		RecentComments: mapSlice(view.RecentComments, commentView),
	}}, err), nil
}

// ToolListIssueFiles returns all non-deleted issue/comment files and local paths.
func (s *IssueToolService) ToolListIssueFiles(ctx context.Context, req *connect.Request[v1.ToolListIssueFilesRequest]) (*connect.Response[v1.ToolListIssueFilesResponse], error) {
	res, err := s.engine.ToolListIssueFiles(ctx, toolAuthFromProto(req.Msg.GetAuth()))
	return reply.Of(ctx, &v1.ToolListIssueFilesResponse{Data: &v1.ToolListIssueFilesData{
		Files: mapSlice(res.Files, toolFileEntryView),
		Paths: mapSlice(res.Paths, pathRefView),
	}}, err), nil
}

// ToolUpdateIssueStatus updates the current issue's status without cancelling the calling task.
func (s *IssueToolService) ToolUpdateIssueStatus(ctx context.Context, req *connect.Request[v1.ToolUpdateIssueStatusRequest]) (*connect.Response[v1.ToolUpdateIssueStatusResponse], error) {
	msg := req.Msg
	item, err := s.engine.ToolUpdateIssueStatus(ctx, toolAuthFromProto(msg.GetAuth()), msg.GetStatus())
	return reply.Of(ctx, &v1.ToolUpdateIssueStatusResponse{Data: &v1.ToolUpdateIssueStatusData{
		Issue: issueView(&item),
	}}, err), nil
}

// ToolAddComment posts an agent-authored comment linked to the running task.
func (s *IssueToolService) ToolAddComment(ctx context.Context, req *connect.Request[v1.ToolAddCommentRequest]) (*connect.Response[v1.ToolAddCommentResponse], error) {
	msg := req.Msg
	item, err := s.engine.ToolAddComment(ctx, toolAuthFromProto(msg.GetAuth()), msg.GetContent(), msg.ParentId)
	return reply.Of(ctx, &v1.ToolAddCommentResponse{Data: &v1.ToolAddCommentData{
		Comment: commentView(&item),
	}}, err), nil
}

// ToolListSubIssues returns active child issues of the current issue.
func (s *IssueToolService) ToolListSubIssues(ctx context.Context, req *connect.Request[v1.ToolListSubIssuesRequest]) (*connect.Response[v1.ToolListSubIssuesResponse], error) {
	items, err := s.engine.ToolListSubIssues(ctx, toolAuthFromProto(req.Msg.GetAuth()))
	return reply.Of(ctx, &v1.ToolListSubIssuesResponse{Data: &v1.ToolListSubIssuesData{
		Issues: mapSlice(items, issueView),
	}}, err), nil
}

// ToolCreateSubIssue creates a child issue under the current issue within nesting/count limits.
func (s *IssueToolService) ToolCreateSubIssue(ctx context.Context, req *connect.Request[v1.ToolCreateSubIssueRequest]) (*connect.Response[v1.ToolCreateSubIssueResponse], error) {
	msg := req.Msg
	input := contract.ToolCreateSubIssueInput{
		Title:       msg.GetTitle(),
		Description: msg.GetDescription(),
		Status:      msg.Status,
	}
	if msg.Priority != nil {
		pr := contract.Priority(msg.GetPriority())
		input.Priority = &pr
	}
	item, err := s.engine.ToolCreateSubIssue(ctx, toolAuthFromProto(msg.GetAuth()), input)
	return reply.Of(ctx, &v1.ToolCreateSubIssueResponse{Data: &v1.ToolCreateSubIssueData{
		Issue: issueView(&item),
	}}, err), nil
}
