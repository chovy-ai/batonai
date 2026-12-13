package service

import (
	"context"
	"net/http"

	"connectrpc.com/connect"

	"github.com/chovy-ai/batonai/daemon/internal/modules/delegation/contract"
	"github.com/chovy-ai/batonai/daemon/internal/shared/rpc/reply"
	v1 "github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1"
	"github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1/daemonv1connect"
)

// DelegationService handles renderer-authenticated delegation card RPCs.
type DelegationService struct {
	tasks contract.Service
}

var _ daemonv1connect.DelegationServiceHandler = (*DelegationService)(nil)

// NewDelegationService constructs the UI protocol adapter.
func NewDelegationService(tasks contract.Service) *DelegationService {
	return &DelegationService{tasks: tasks}
}

// Route mounts DelegationService behind normal renderer authentication.
func (s *DelegationService) Route(opts ...connect.HandlerOption) (string, http.Handler) {
	return daemonv1connect.NewDelegationServiceHandler(s, opts...)
}

// GetTasks reads a batch of task cards.
func (s *DelegationService) GetTasks(ctx context.Context, req *connect.Request[v1.GetTasksRequest]) (*connect.Response[v1.GetTasksResponse], error) {
	out, err := s.tasks.GetTasks(ctx, req.Msg.GetTaskIds())
	return reply.Of(ctx, &v1.GetTasksResponse{Data: &v1.GetTasksData{Tasks: mapSlice(out, taskView)}}, err), nil
}

// ListSummaries returns tree-wide running and waiting counts per root session.
func (s *DelegationService) ListSummaries(ctx context.Context, _ *connect.Request[v1.ListSummariesRequest]) (*connect.Response[v1.ListSummariesResponse], error) {
	out, err := s.tasks.ListSummaries(ctx)
	return reply.Of(ctx, &v1.ListSummariesResponse{Data: &v1.ListSummariesData{Summaries: mapSlice(out, summaryView)}}, err), nil
}

// ListTargets discovers selectable preset agents and installed providers.
func (s *DelegationService) ListTargets(ctx context.Context, _ *connect.Request[v1.DelegationServiceListTargetsRequest]) (*connect.Response[v1.DelegationServiceListTargetsResponse], error) {
	out, err := s.tasks.Targets(ctx)
	return reply.Of(ctx, &v1.DelegationServiceListTargetsResponse{Data: &v1.DelegationServiceListTargetsData{Targets: mapSlice(out, targetView)}}, err), nil
}

// AnswerQuestion answers the original question in the child session.
func (s *DelegationService) AnswerQuestion(ctx context.Context, req *connect.Request[v1.AnswerQuestionRequest]) (*connect.Response[v1.AnswerQuestionResponse], error) {
	in := req.Msg
	err := s.tasks.AnswerQuestion(ctx, in.GetTaskId(), in.GetInteractionId(), in.GetAnswers())
	return reply.Of(ctx, &v1.AnswerQuestionResponse{}, err), nil
}

// AnswerApproval records a user's approval and optional root_session grant.
func (s *DelegationService) AnswerApproval(ctx context.Context, req *connect.Request[v1.AnswerApprovalRequest]) (*connect.Response[v1.AnswerApprovalResponse], error) {
	in := req.Msg
	err := s.tasks.AnswerApproval(ctx, in.GetTaskId(), in.GetInteractionId(), in.GetStatus(), in.GetScope())
	return reply.Of(ctx, &v1.AnswerApprovalResponse{}, err), nil
}

// ListGrantUses returns automatic approval annotations for one child task.
func (s *DelegationService) ListGrantUses(ctx context.Context, req *connect.Request[v1.ListGrantUsesRequest]) (*connect.Response[v1.ListGrantUsesResponse], error) {
	out, err := s.tasks.ListGrantUses(ctx, req.Msg.GetTaskId())
	return reply.Of(ctx, &v1.ListGrantUsesResponse{Data: &v1.ListGrantUsesData{Uses: mapSlice(out, grantView)}}, err), nil
}
