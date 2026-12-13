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

// DelegationToolService serves model tool RPCs authenticated by the shared session token.
type DelegationToolService struct {
	tasks contract.Service
}

var _ daemonv1connect.DelegationToolServiceHandler = (*DelegationToolService)(nil)

// NewDelegationToolService constructs the model-facing protocol adapter.
func NewDelegationToolService(tasks contract.Service) *DelegationToolService {
	return &DelegationToolService{tasks: tasks}
}

// Route mounts the signed delegation tool methods.
func (s *DelegationToolService) Route(opts ...connect.HandlerOption) (string, http.Handler) {
	return daemonv1connect.NewDelegationToolServiceHandler(s, opts...)
}

// ListTargets lists selectable targets and recently used child directories after authenticating the caller.
func (s *DelegationToolService) ListTargets(ctx context.Context, req *connect.Request[v1.ListTargetsRequest]) (*connect.Response[v1.ListTargetsResponse], error) {
	out, err := s.tasks.ToolTargets(ctx, caller(req.Msg.GetCaller()))
	return reply.Of(ctx, &v1.ListTargetsResponse{Data: &v1.ListTargetsData{
		Targets:    mapSlice(out.Targets, targetView),
		RecentCwds: out.RecentCwds,
	}}, err), nil
}

// CreateDelegation creates a child session and submits its first assigned round atomically.
func (s *DelegationToolService) CreateDelegation(ctx context.Context, req *connect.Request[v1.CreateDelegationRequest]) (*connect.Response[v1.CreateDelegationResponse], error) {
	in := req.Msg
	target := in.GetTarget()
	out, err := s.tasks.Create(ctx, caller(in.GetCaller()), &contract.CreateInput{
		Target:          contract.Target{Kind: target.GetKind(), ID: target.GetId()},
		Title:           in.GetTitle(),
		Task:            in.GetTask(),
		Paths:           paths(in.GetPaths()),
		Model:           in.GetModel(),
		ReasoningEffort: in.GetReasoningEffort(),
		Cwd:             in.GetCwd(),
	})
	return reply.Of(ctx, &v1.CreateDelegationResponse{Data: &v1.CreateDelegationData{Task: taskView(&out)}}, err), nil
}

// SendDelegation assigns another round on an owned child session.
func (s *DelegationToolService) SendDelegation(ctx context.Context, req *connect.Request[v1.SendDelegationRequest]) (*connect.Response[v1.SendDelegationResponse], error) {
	in := req.Msg
	out, err := s.tasks.Send(ctx, caller(in.GetCaller()), in.GetTaskId(), &contract.SendInput{
		Text:  in.GetText(),
		Paths: paths(in.GetPaths()),
	})
	return reply.Of(ctx, &v1.SendDelegationResponse{Data: &v1.SendDelegationData{Task: taskView(&out)}}, err), nil
}

// ReadDelegation reads a task's conclusion, steps, or one step detail.
func (s *DelegationToolService) ReadDelegation(ctx context.Context, req *connect.Request[v1.ReadDelegationRequest]) (*connect.Response[v1.ReadDelegationResponse], error) {
	in := req.Msg
	out, err := s.tasks.Read(ctx, caller(in.GetCaller()), contract.ReadInput{
		TaskID: in.GetTaskId(),
		View:   in.GetView(),
		Round:  in.GetRound(),
		StepID: in.GetStepId(),
		After:  in.GetAfter(),
	})
	var data *v1.ReadDelegationData
	if err == nil {
		data, err = readView(&out)
	}
	return reply.Of(ctx, &v1.ReadDelegationResponse{Data: data}, err), nil
}

// CancelDelegation cancels the latest assigned round of an owned child session.
func (s *DelegationToolService) CancelDelegation(ctx context.Context, req *connect.Request[v1.CancelDelegationRequest]) (*connect.Response[v1.CancelDelegationResponse], error) {
	in := req.Msg
	out, err := s.tasks.Cancel(ctx, caller(in.GetCaller()), in.GetTaskId())
	return reply.Of(ctx, &v1.CancelDelegationResponse{Data: &v1.CancelDelegationData{Task: taskView(&out)}}, err), nil
}

// AnswerDelegation answers or hands over a child question held by the caller.
func (s *DelegationToolService) AnswerDelegation(ctx context.Context, req *connect.Request[v1.AnswerDelegationRequest]) (*connect.Response[v1.AnswerDelegationResponse], error) {
	in := req.Msg
	applied, err := s.tasks.Answer(ctx, caller(in.GetCaller()), contract.AnswerInput{
		TaskID:        in.GetTaskId(),
		InteractionID: in.GetInteractionId(),
		Answers:       in.GetAnswers(),
		Handover:      in.GetHandover(),
		Note:          in.GetNote(),
	})
	return reply.Of(ctx, &v1.AnswerDelegationResponse{Data: &v1.AnswerDelegationData{Applied: applied}}, err), nil
}
