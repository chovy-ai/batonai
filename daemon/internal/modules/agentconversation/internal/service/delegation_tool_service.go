package service

import (
	"context"
	"net/http"

	"connectrpc.com/connect"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/delegation"
	"github.com/chovy-ai/batonai/daemon/internal/shared/rpc/reply"
	v1 "github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1"
	"github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1/daemonv1connect"
)

// DelegationToolService serves the `mcp delegation` subcommand over conversation-authenticated RPCs.
type DelegationToolService struct {
	delegations *delegation.Manager
}

var _ daemonv1connect.DelegationToolServiceHandler = (*DelegationToolService)(nil)

// NewDelegationToolService constructs a DelegationToolService bound to the delegation subdomain.
func NewDelegationToolService(delegations *delegation.Manager) *DelegationToolService {
	return &DelegationToolService{delegations: delegations}
}

// Route mounts the conversation-authenticated DelegationToolService.
func (s *DelegationToolService) Route(opts ...connect.HandlerOption) (string, http.Handler) {
	return daemonv1connect.NewDelegationToolServiceHandler(s, opts...)
}

// ListTargets lists the providers the caller can delegate to.
func (s *DelegationToolService) ListTargets(ctx context.Context, req *connect.Request[v1.ListTargetsRequest]) (*connect.Response[v1.ListTargetsResponse], error) {
	value, err := s.delegations.ListDelegationTargets(ctx, caller(req.Msg.GetCaller()))
	return reply.Of(ctx, &v1.ListTargetsResponse{Data: &v1.ListTargetsData{Targets: mapSlice(value, delegationTarget)}}, err), nil
}

// CreateDelegation starts a delegated child conversation.
func (s *DelegationToolService) CreateDelegation(ctx context.Context, req *connect.Request[v1.CreateDelegationRequest]) (*connect.Response[v1.CreateDelegationResponse], error) {
	in := req.Msg
	value, err := s.delegations.CreateDelegation(ctx, caller(in.GetCaller()), &contract.DelegationInput{
		Provider: contract.Provider(in.GetProvider()), Task: in.GetTask(), Title: in.GetTitle(),
		Model: in.GetModel(), ReasoningEffort: in.GetReasoningEffort(),
	})
	return reply.Of(ctx, &v1.CreateDelegationResponse{Data: &v1.CreateDelegationData{Delegation: delegationProto(&value)}}, err), nil
}

// ReadDelegation reports a child's status and result.
func (s *DelegationToolService) ReadDelegation(ctx context.Context, req *connect.Request[v1.ReadDelegationRequest]) (*connect.Response[v1.ReadDelegationResponse], error) {
	value, err := s.delegations.ReadDelegation(ctx, caller(req.Msg.GetCaller()), req.Msg.GetConversationId())
	return reply.Of(ctx, &v1.ReadDelegationResponse{Data: &v1.ReadDelegationData{Delegation: delegationProto(&value)}}, err), nil
}

// CancelDelegation stops a child's task turn.
func (s *DelegationToolService) CancelDelegation(ctx context.Context, req *connect.Request[v1.CancelDelegationRequest]) (*connect.Response[v1.CancelDelegationResponse], error) {
	value, err := s.delegations.CancelDelegation(ctx, caller(req.Msg.GetCaller()), req.Msg.GetConversationId())
	return reply.Of(ctx, &v1.CancelDelegationResponse{Data: &v1.CancelDelegationData{Delegation: delegationProto(&value)}}, err), nil
}

func caller(in *v1.DelegationCaller) contract.DelegationCaller {
	return contract.DelegationCaller{ConversationID: in.GetConversationId(), Token: in.GetToken()}
}

func delegationProto(in *contract.Delegation) *v1.Delegation {
	return &v1.Delegation{
		ConversationId: in.ConversationID, Title: in.Title, Provider: string(in.Provider),
		Status: string(in.Status), Result: in.Result, Error: reason(in.Error),
	}
}

func delegationTarget(in *contract.DelegationTarget) *v1.DelegationTarget {
	return &v1.DelegationTarget{Provider: string(in.Provider), Models: mapSlice(in.Models, providerModel)}
}

func providerModel(in *contract.Model) *v1.ProviderModel {
	out := &v1.ProviderModel{
		Id: in.ID, Name: in.Name, Description: in.Description, IsDefault: in.Default,
		DefaultReasoningEffort: in.DefaultReasoningEffort,
	}
	for _, effort := range in.ReasoningEfforts {
		out.ReasoningEfforts = append(out.ReasoningEfforts, &v1.ReasoningEffort{Id: effort.ID, Description: effort.Description})
	}
	return out
}
