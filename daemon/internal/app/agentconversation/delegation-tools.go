package agentconversation

import (
	"context"
	"net/http"

	"connectrpc.com/connect"

	"github.com/chovy-ai/batonai/daemon/internal/app/common/reply"
	biz "github.com/chovy-ai/batonai/daemon/internal/biz/agentconversation"
	v1 "github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1"
	"github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1/daemonv1connect"
)

// DelegationToolHandler serves the `mcp delegation` subcommand. The business module verifies the token.
type DelegationToolHandler struct{ service biz.Service }

// DelegationToolRoute mounts the conversation-authenticated delegation tools (9.3.27).
func (h *Handler) DelegationToolRoute(opts ...connect.HandlerOption) (string, http.Handler) {
	return daemonv1connect.NewDelegationToolServiceHandler(&DelegationToolHandler{service: h.service}, opts...)
}

// ListTargets lists the providers the caller can delegate to.
func (h *DelegationToolHandler) ListTargets(ctx context.Context, req *connect.Request[v1.ListTargetsRequest]) (*connect.Response[v1.ListTargetsResponse], error) {
	value, err := h.service.ListDelegationTargets(ctx, caller(req.Msg.GetCaller()))
	return reply.Of(ctx, &v1.ListTargetsResponse{Data: &v1.ListTargetsData{Targets: mapSlice(value, delegationTarget)}}, err), nil
}

// CreateDelegation starts a delegated child conversation.
func (h *DelegationToolHandler) CreateDelegation(ctx context.Context, req *connect.Request[v1.CreateDelegationRequest]) (*connect.Response[v1.CreateDelegationResponse], error) {
	in := req.Msg
	value, err := h.service.CreateDelegation(ctx, caller(in.GetCaller()), &biz.DelegationInput{
		Provider: biz.Provider(in.GetProvider()), Task: in.GetTask(), Title: in.GetTitle(),
		Model: in.GetModel(), ReasoningEffort: in.GetReasoningEffort(),
	})
	return reply.Of(ctx, &v1.CreateDelegationResponse{Data: &v1.CreateDelegationData{Delegation: delegation(&value)}}, err), nil
}

// ReadDelegation reports a child's status and result.
func (h *DelegationToolHandler) ReadDelegation(ctx context.Context, req *connect.Request[v1.ReadDelegationRequest]) (*connect.Response[v1.ReadDelegationResponse], error) {
	value, err := h.service.ReadDelegation(ctx, caller(req.Msg.GetCaller()), req.Msg.GetConversationId())
	return reply.Of(ctx, &v1.ReadDelegationResponse{Data: &v1.ReadDelegationData{Delegation: delegation(&value)}}, err), nil
}

// CancelDelegation stops a child's task turn.
func (h *DelegationToolHandler) CancelDelegation(ctx context.Context, req *connect.Request[v1.CancelDelegationRequest]) (*connect.Response[v1.CancelDelegationResponse], error) {
	value, err := h.service.CancelDelegation(ctx, caller(req.Msg.GetCaller()), req.Msg.GetConversationId())
	return reply.Of(ctx, &v1.CancelDelegationResponse{Data: &v1.CancelDelegationData{Delegation: delegation(&value)}}, err), nil
}

func caller(in *v1.DelegationCaller) biz.DelegationCaller {
	return biz.DelegationCaller{ConversationID: in.GetConversationId(), Token: in.GetToken()}
}

func delegation(in *biz.Delegation) *v1.Delegation {
	return &v1.Delegation{
		ConversationId: in.ConversationID, Title: in.Title, Provider: string(in.Provider),
		Status: string(in.Status), Result: in.Result, Error: reason(in.Error),
	}
}

func delegationTarget(in *biz.DelegationTarget) *v1.DelegationTarget {
	return &v1.DelegationTarget{Provider: string(in.Provider), Models: mapSlice(in.Models, providerModel)}
}

func providerModel(in *biz.Model) *v1.ProviderModel {
	out := &v1.ProviderModel{
		Id: in.ID, Name: in.Name, Description: in.Description, IsDefault: in.Default,
		DefaultReasoningEffort: in.DefaultReasoningEffort,
	}
	for _, effort := range in.ReasoningEfforts {
		out.ReasoningEfforts = append(out.ReasoningEfforts, &v1.ReasoningEffort{Id: effort.ID, Description: effort.Description})
	}
	return out
}
