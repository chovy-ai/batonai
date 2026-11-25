package service

import (
	"context"
	"net/http"

	"connectrpc.com/connect"

	"github.com/chovy-ai/batonai/daemon/internal/modules/issue/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/issue/internal/biz/comment"
	"github.com/chovy-ai/batonai/daemon/internal/shared/rpc/reply"
	v1 "github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1"
	"github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1/daemonv1connect"
)

// CommentService serves Connect RPCs for issue comments and activity timelines.
type CommentService struct {
	comments *comment.Manager
}

var _ daemonv1connect.IssueCommentServiceHandler = (*CommentService)(nil)

// NewCommentService constructs a CommentService backed by the comment Manager.
func NewCommentService(c *comment.Manager) *CommentService {
	return &CommentService{comments: c}
}

// Route mounts IssueCommentService on the Connect mux.
func (s *CommentService) Route(opts ...connect.HandlerOption) (string, http.Handler) {
	return daemonv1connect.NewIssueCommentServiceHandler(s, opts...)
}

// ListComments returns chronological comments for an issue.
func (s *CommentService) ListComments(ctx context.Context, req *connect.Request[v1.ListCommentsRequest]) (*connect.Response[v1.ListCommentsResponse], error) {
	items, err := s.comments.ListComments(ctx, req.Msg.GetIssueId())
	return reply.Of(ctx, &v1.ListCommentsResponse{Data: &v1.ListCommentsData{Comments: mapSlice(items, commentView)}}, err), nil
}

// CreateComment posts a user comment on an issue and triggers agent wake/steer if assigned.
func (s *CommentService) CreateComment(ctx context.Context, req *connect.Request[v1.CreateCommentRequest]) (*connect.Response[v1.CreateCommentResponse], error) {
	msg := req.Msg
	item, err := s.comments.CreateComment(ctx, &contract.CreateCommentInput{
		IssueID:    msg.GetIssueId(),
		ParentID:   msg.ParentId,
		AuthorKind: contract.ActorKindUser,
		Content:    msg.GetContent(),
		FileIDs:    msg.GetFileIds(),
		Paths:      pathRefsFromProto(msg.GetPaths()),
	})
	return reply.Of(ctx, &v1.CreateCommentResponse{Data: &v1.CreateCommentData{Comment: commentView(&item)}}, err), nil
}

// UpdateComment edits an existing comment's content and optional files/paths.
func (s *CommentService) UpdateComment(ctx context.Context, req *connect.Request[v1.UpdateCommentRequest]) (*connect.Response[v1.UpdateCommentResponse], error) {
	msg := req.Msg
	patch := contract.UpdateCommentPatch{Content: msg.GetContent()}
	if fileIDs := msg.GetFileIds(); fileIDs != nil {
		vals := fileIDs.GetValues()
		if vals == nil {
			vals = []string{}
		}
		patch.FileIDs = &vals
	}
	if paths := msg.GetPaths(); paths != nil {
		vals := pathRefsFromProto(paths.GetValues())
		if vals == nil {
			vals = []contract.PathRef{}
		}
		patch.Paths = &vals
	}
	item, err := s.comments.UpdateComment(ctx, msg.GetCommentId(), patch)
	return reply.Of(ctx, &v1.UpdateCommentResponse{Data: &v1.UpdateCommentData{Comment: commentView(&item)}}, err), nil
}

// DeleteComment soft-deletes (if replies exist) or hard-deletes a comment.
func (s *CommentService) DeleteComment(ctx context.Context, req *connect.Request[v1.DeleteCommentRequest]) (*connect.Response[v1.DeleteCommentResponse], error) {
	err := s.comments.DeleteComment(ctx, req.Msg.GetCommentId())
	return reply.Of(ctx, &v1.DeleteCommentResponse{Data: &v1.DeleteCommentData{}}, err), nil
}

// ResolveComment marks or unmarks a comment thread as resolved.
func (s *CommentService) ResolveComment(ctx context.Context, req *connect.Request[v1.ResolveCommentRequest]) (*connect.Response[v1.ResolveCommentResponse], error) {
	msg := req.Msg
	item, err := s.comments.ResolveComment(ctx, msg.GetCommentId(), msg.GetResolved())
	return reply.Of(ctx, &v1.ResolveCommentResponse{Data: &v1.ResolveCommentData{Comment: commentView(&item)}}, err), nil
}

// ListActivities returns chronological audit activities for an issue.
func (s *CommentService) ListActivities(ctx context.Context, req *connect.Request[v1.ListActivitiesRequest]) (*connect.Response[v1.ListActivitiesResponse], error) {
	items, err := s.comments.ListActivities(ctx, req.Msg.GetIssueId())
	return reply.Of(ctx, &v1.ListActivitiesResponse{Data: &v1.ListActivitiesData{Activities: mapSlice(items, activityView)}}, err), nil
}
