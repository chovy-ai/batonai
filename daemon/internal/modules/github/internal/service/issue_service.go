package service

import (
	"context"
	"net/http"

	"connectrpc.com/connect"

	"github.com/chovy-ai/batonai/daemon/internal/modules/github/contract"
	"github.com/chovy-ai/batonai/daemon/internal/shared/rpc/reply"
	v1 "github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1"
	"github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1/daemonv1connect"
)

// IssueService serves Connect RPCs for GitHub issues.
type IssueService struct {
	issues contract.IssueService
}

var _ daemonv1connect.GitHubIssueServiceHandler = (*IssueService)(nil)

// NewIssueService constructs a GitHubIssueService Connect handler.
func NewIssueService(issues contract.IssueService) *IssueService {
	return &IssueService{issues: issues}
}

// Route mounts GitHubIssueService on the Connect mux.
func (s *IssueService) Route(opts ...connect.HandlerOption) (string, http.Handler) {
	return daemonv1connect.NewGitHubIssueServiceHandler(s, opts...)
}

// ListGitHubIssues lists issues for a GitHub repository.
func (s *IssueService) ListGitHubIssues(ctx context.Context, req *connect.Request[v1.ListGitHubIssuesRequest]) (*connect.Response[v1.ListGitHubIssuesResponse], error) {
	msg := req.Msg
	page, err := s.issues.ListIssues(ctx, repoRefFromProto(msg.GetRepo()), accountSelectorFromLogin(msg.GetAccountLogin()), &contract.ListIssueFilter{
		Status:    msg.GetStatus(),
		Labels:    msg.GetLabels(),
		Assignee:  msg.GetAssignee(),
		Creator:   msg.GetCreator(),
		Milestone: msg.GetMilestone(),
		Sort:      msg.GetSort(),
		Direction: msg.GetDirection(),
		Page:      pageInputFromProto(msg.GetPage()),
	})
	items := make([]*v1.GitHubIssue, 0, len(page.Issues))
	for i := range page.Issues {
		items = append(items, issueToProto(&page.Issues[i]))
	}
	return reply.Of(ctx, &v1.ListGitHubIssuesResponse{
		Data: &v1.ListGitHubIssuesData{
			Issues:   items,
			PageInfo: pageInfoToProto(page.PageInfo),
		},
	}, err), nil
}

// GetGitHubIssue fetches a single GitHub issue.
func (s *IssueService) GetGitHubIssue(ctx context.Context, req *connect.Request[v1.GetGitHubIssueRequest]) (*connect.Response[v1.GetGitHubIssueResponse], error) {
	msg := req.Msg
	issue, err := s.issues.GetIssue(ctx, repoRefFromProto(msg.GetRepo()), accountSelectorFromLogin(msg.GetAccountLogin()), int(msg.GetNumber()))
	return reply.Of(ctx, &v1.GetGitHubIssueResponse{
		Data: &v1.GetGitHubIssueData{Issue: issueToProto(&issue)},
	}, err), nil
}

// ListGitHubIssueComments lists comments on a GitHub issue.
func (s *IssueService) ListGitHubIssueComments(ctx context.Context, req *connect.Request[v1.ListGitHubIssueCommentsRequest]) (*connect.Response[v1.ListGitHubIssueCommentsResponse], error) {
	msg := req.Msg
	page, err := s.issues.ListIssueComments(ctx, repoRefFromProto(msg.GetRepo()), accountSelectorFromLogin(msg.GetAccountLogin()), int(msg.GetNumber()), pageInputFromProto(msg.GetPage()))
	return reply.Of(ctx, &v1.ListGitHubIssueCommentsResponse{
		Data: &v1.ListGitHubIssueCommentsData{
			Comments: commentsToProto(page.Comments),
			PageInfo: pageInfoToProto(page.PageInfo),
		},
	}, err), nil
}

// CreateGitHubIssue creates a GitHub issue.
func (s *IssueService) CreateGitHubIssue(ctx context.Context, req *connect.Request[v1.CreateGitHubIssueRequest]) (*connect.Response[v1.CreateGitHubIssueResponse], error) {
	msg := req.Msg
	input := contract.CreateIssueInput{
		Title:     msg.GetTitle(),
		Body:      msg.GetBody(),
		Labels:    msg.GetLabels(),
		Assignees: msg.GetAssignees(),
	}
	if msg.Milestone != nil {
		m := int(msg.GetMilestone())
		input.Milestone = &m
	}
	issue, err := s.issues.CreateIssue(ctx, repoRefFromProto(msg.GetRepo()), accountSelectorFromLogin(msg.GetAccountLogin()), &input)
	return reply.Of(ctx, &v1.CreateGitHubIssueResponse{
		Data: &v1.CreateGitHubIssueData{Issue: issueToProto(&issue)},
	}, err), nil
}

// UpdateGitHubIssue updates a GitHub issue.
func (s *IssueService) UpdateGitHubIssue(ctx context.Context, req *connect.Request[v1.UpdateGitHubIssueRequest]) (*connect.Response[v1.UpdateGitHubIssueResponse], error) {
	msg := req.Msg
	patch := contract.UpdateIssuePatch{
		Title:          msg.Title,
		Body:           msg.Body,
		Labels:         stringListPtr(msg.GetLabels()),
		Assignees:      stringListPtr(msg.GetAssignees()),
		ClearMilestone: msg.GetClearMilestone(),
	}
	if msg.Status != nil {
		st := contract.IssueStatus(msg.GetStatus())
		patch.Status = &st
	}
	if msg.StatusReason != nil {
		reason := contract.IssueStatusReason(msg.GetStatusReason())
		patch.StatusReason = &reason
	}
	if msg.Milestone != nil {
		m := int(msg.GetMilestone())
		patch.Milestone = &m
	}
	issue, err := s.issues.UpdateIssue(ctx, repoRefFromProto(msg.GetRepo()), accountSelectorFromLogin(msg.GetAccountLogin()), int(msg.GetNumber()), patch)
	return reply.Of(ctx, &v1.UpdateGitHubIssueResponse{
		Data: &v1.UpdateGitHubIssueData{Issue: issueToProto(&issue)},
	}, err), nil
}

// SetGitHubIssueLabels replaces labels on a GitHub issue.
func (s *IssueService) SetGitHubIssueLabels(ctx context.Context, req *connect.Request[v1.SetGitHubIssueLabelsRequest]) (*connect.Response[v1.SetGitHubIssueLabelsResponse], error) {
	msg := req.Msg
	labels, err := s.issues.SetIssueLabels(ctx, repoRefFromProto(msg.GetRepo()), accountSelectorFromLogin(msg.GetAccountLogin()), int(msg.GetNumber()), msg.GetLabels())
	return reply.Of(ctx, &v1.SetGitHubIssueLabelsResponse{
		Data: &v1.SetGitHubIssueLabelsData{Labels: labelsToProto(labels)},
	}, err), nil
}

// SetGitHubIssueAssignees replaces assignees on a GitHub issue.
func (s *IssueService) SetGitHubIssueAssignees(ctx context.Context, req *connect.Request[v1.SetGitHubIssueAssigneesRequest]) (*connect.Response[v1.SetGitHubIssueAssigneesResponse], error) {
	msg := req.Msg
	assignees, err := s.issues.SetIssueAssignees(ctx, repoRefFromProto(msg.GetRepo()), accountSelectorFromLogin(msg.GetAccountLogin()), int(msg.GetNumber()), msg.GetAssignees())
	return reply.Of(ctx, &v1.SetGitHubIssueAssigneesResponse{
		Data: &v1.SetGitHubIssueAssigneesData{Assignees: usersToProto(assignees)},
	}, err), nil
}

// CreateGitHubIssueComment creates a comment on a GitHub issue.
func (s *IssueService) CreateGitHubIssueComment(ctx context.Context, req *connect.Request[v1.CreateGitHubIssueCommentRequest]) (*connect.Response[v1.CreateGitHubIssueCommentResponse], error) {
	msg := req.Msg
	comment, err := s.issues.CreateIssueComment(ctx, repoRefFromProto(msg.GetRepo()), accountSelectorFromLogin(msg.GetAccountLogin()), int(msg.GetNumber()), msg.GetBody())
	return reply.Of(ctx, &v1.CreateGitHubIssueCommentResponse{
		Data: &v1.CreateGitHubIssueCommentData{Comment: commentToProto(&comment)},
	}, err), nil
}

// UpdateGitHubIssueComment edits a comment on a GitHub issue.
func (s *IssueService) UpdateGitHubIssueComment(ctx context.Context, req *connect.Request[v1.UpdateGitHubIssueCommentRequest]) (*connect.Response[v1.UpdateGitHubIssueCommentResponse], error) {
	msg := req.Msg
	comment, err := s.issues.UpdateIssueComment(ctx, repoRefFromProto(msg.GetRepo()), accountSelectorFromLogin(msg.GetAccountLogin()), msg.GetCommentId(), msg.GetBody())
	return reply.Of(ctx, &v1.UpdateGitHubIssueCommentResponse{
		Data: &v1.UpdateGitHubIssueCommentData{Comment: commentToProto(&comment)},
	}, err), nil
}

// DeleteGitHubIssueComment deletes a comment on a GitHub issue.
func (s *IssueService) DeleteGitHubIssueComment(ctx context.Context, req *connect.Request[v1.DeleteGitHubIssueCommentRequest]) (*connect.Response[v1.DeleteGitHubIssueCommentResponse], error) {
	msg := req.Msg
	err := s.issues.DeleteIssueComment(ctx, repoRefFromProto(msg.GetRepo()), accountSelectorFromLogin(msg.GetAccountLogin()), msg.GetCommentId())
	return reply.Of(ctx, &v1.DeleteGitHubIssueCommentResponse{
		Data: &v1.DeleteGitHubIssueCommentData{},
	}, err), nil
}
