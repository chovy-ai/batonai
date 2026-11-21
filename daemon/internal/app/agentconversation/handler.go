// Package agentconversation provides the conversation RPC boundary.
package agentconversation

import (
	"context"
	"net/http"

	"connectrpc.com/connect"
	"google.golang.org/protobuf/types/known/emptypb"

	"github.com/chovy-ai/batonai/daemon/internal/app/common/reply"
	biz "github.com/chovy-ai/batonai/daemon/internal/biz/agentconversation"
	v1 "github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1"
	"github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1/daemonv1connect"
)

// Handler translates the wire resources and business results.
type Handler struct{ service biz.Service }

// New assembles the conversation RPC boundary.
func New(service biz.Service) *Handler { return &Handler{service} }

// Route mounts AgentConversationService.
func (h *Handler) Route(opts ...connect.HandlerOption) (string, http.Handler) {
	return daemonv1connect.NewAgentConversationServiceHandler(h, opts...)
}

// ListConversations serves the corresponding conversation operation.
func (h *Handler) ListConversations(ctx context.Context, req *connect.Request[v1.ListConversationsRequest]) (*connect.Response[v1.ListConversationsResponse], error) {
	msg := req.Msg
	result, err := h.service.ListConversations(ctx, msg.GetAfterListSeq())
	return reply.Of(ctx, &v1.ListConversationsResponse{Data: &v1.ListConversationsData{ListSeq: result.ListSeq, Conversations: mapSlice(result.Conversations, summary)}}, err), nil
}

// GetConversation serves the corresponding conversation operation.
func (h *Handler) GetConversation(ctx context.Context, req *connect.Request[v1.GetConversationRequest]) (*connect.Response[v1.GetConversationResponse], error) {
	msg := req.Msg
	result, err := h.service.GetConversation(ctx, msg.GetConversationId(), msg.GetTurnLimit())
	return reply.Of(ctx, &v1.GetConversationResponse{Data: snapshot(&result)}, err), nil
}

// ListTurns serves the corresponding conversation operation.
func (h *Handler) ListTurns(ctx context.Context, req *connect.Request[v1.ListTurnsRequest]) (*connect.Response[v1.ListTurnsResponse], error) {
	msg := req.Msg
	result, err := h.service.ListTurns(ctx, msg.GetConversationId(), msg.GetBeforeIndex(), msg.GetLimit())
	return reply.Of(ctx, &v1.ListTurnsResponse{Data: &v1.ListTurnsData{Turns: mapSlice(result.Turns, turnContent), HasOlderTurns: result.HasOlderTurns}}, err), nil
}

// ListEvents serves the corresponding conversation operation.
func (h *Handler) ListEvents(ctx context.Context, req *connect.Request[v1.ListEventsRequest]) (*connect.Response[v1.ListEventsResponse], error) {
	msg := req.Msg
	result, err := h.service.ListEvents(ctx, msg.GetConversationId(), msg.GetAfterSeq(), msg.GetLimit())
	return reply.Of(ctx, &v1.ListEventsResponse{Data: &v1.ListEventsData{Events: mapSlice(result.Events, event), LastSeq: result.LastSeq}}, err), nil
}

// GetQueue serves the corresponding conversation operation.
func (h *Handler) GetQueue(ctx context.Context, req *connect.Request[v1.GetQueueRequest]) (*connect.Response[v1.GetQueueResponse], error) {
	msg := req.Msg
	result, err := h.service.GetQueue(ctx, msg.GetConversationId())
	return reply.Of(ctx, &v1.GetQueueResponse{Data: &v1.GetQueueData{Queue: queue(result.Queue), Submissions: mapSlice(result.Submissions, submission)}}, err), nil
}

// CreateConversation serves the corresponding conversation operation.
func (h *Handler) CreateConversation(ctx context.Context, req *connect.Request[v1.CreateConversationRequest]) (*connect.Response[v1.CreateConversationResponse], error) {
	msg := req.Msg
	result, err := h.service.CreateConversation(ctx, biz.CreateInput{Provider: biz.Provider(msg.GetProvider()), Cwd: msg.GetCwd(), Settings: settingsPatch(msg.GetSettings())})
	return reply.Of(ctx, &v1.CreateConversationResponse{Data: &v1.CreateConversationData{Conversation: summary(&result)}}, err), nil
}

// UpdateConversation serves the corresponding conversation operation.
func (h *Handler) UpdateConversation(ctx context.Context, req *connect.Request[v1.UpdateConversationRequest]) (*connect.Response[v1.UpdateConversationResponse], error) {
	msg := req.Msg
	err := h.service.UpdateConversation(ctx, msg.GetConversationId(), biz.ConversationPatch{Title: msg.Title, Archived: msg.Archived})
	return reply.Of(ctx, &v1.UpdateConversationResponse{Data: &emptypb.Empty{}}, err), nil
}

// UpdateSettings serves the corresponding conversation operation.
func (h *Handler) UpdateSettings(ctx context.Context, req *connect.Request[v1.UpdateSettingsRequest]) (*connect.Response[v1.UpdateSettingsResponse], error) {
	msg := req.Msg
	err := h.service.UpdateSettings(ctx, msg.GetConversationId(), settingsPatch(msg.GetPatch()))
	return reply.Of(ctx, &v1.UpdateSettingsResponse{Data: &emptypb.Empty{}}, err), nil
}

// SetDirectory serves the corresponding conversation operation.
func (h *Handler) SetDirectory(ctx context.Context, req *connect.Request[v1.SetDirectoryRequest]) (*connect.Response[v1.SetDirectoryResponse], error) {
	msg := req.Msg
	err := h.service.SetDirectory(ctx, msg.GetConversationId(), msg.GetCwd())
	return reply.Of(ctx, &v1.SetDirectoryResponse{Data: &emptypb.Empty{}}, err), nil
}

// DeleteConversation serves the corresponding conversation operation.
func (h *Handler) DeleteConversation(ctx context.Context, req *connect.Request[v1.DeleteConversationRequest]) (*connect.Response[v1.DeleteConversationResponse], error) {
	msg := req.Msg
	err := h.service.DeleteConversation(ctx, msg.GetConversationId())
	return reply.Of(ctx, &v1.DeleteConversationResponse{Data: &emptypb.Empty{}}, err), nil
}

// Submit serves the corresponding conversation operation.
func (h *Handler) Submit(ctx context.Context, req *connect.Request[v1.SubmitRequest]) (*connect.Response[v1.SubmitResponse], error) {
	msg := req.Msg
	result, err := h.service.Submit(ctx, msg.GetConversationId(), msg.GetItem())
	return reply.Of(ctx, &v1.SubmitResponse{Data: submitResult(&result)}, err), nil
}

// Steer serves the corresponding conversation operation.
func (h *Handler) Steer(ctx context.Context, req *connect.Request[v1.SteerRequest]) (*connect.Response[v1.SteerResponse], error) {
	msg := req.Msg
	result, err := h.service.Steer(ctx, msg.GetConversationId(), msg.GetItem())
	return reply.Of(ctx, &v1.SteerResponse{Data: &v1.SteerData{Message: message(&result)}}, err), nil
}

// InterruptTurn serves the corresponding conversation operation.
func (h *Handler) InterruptTurn(ctx context.Context, req *connect.Request[v1.InterruptTurnRequest]) (*connect.Response[v1.InterruptTurnResponse], error) {
	msg := req.Msg
	err := h.service.InterruptTurn(ctx, msg.GetConversationId(), msg.GetTurnId())
	return reply.Of(ctx, &v1.InterruptTurnResponse{Data: &emptypb.Empty{}}, err), nil
}

// AnswerInteraction serves the corresponding conversation operation.
func (h *Handler) AnswerInteraction(ctx context.Context, req *connect.Request[v1.AnswerInteractionRequest]) (*connect.Response[v1.AnswerInteractionResponse], error) {
	msg := req.Msg
	err := h.service.AnswerInteraction(ctx, msg.GetConversationId(), msg.GetInteractionId(), biz.InteractionStatus(msg.GetStatus()), msg.GetAnswer())
	return reply.Of(ctx, &v1.AnswerInteractionResponse{Data: &emptypb.Empty{}}, err), nil
}

// UpdateQueue serves the corresponding conversation operation.
func (h *Handler) UpdateQueue(ctx context.Context, req *connect.Request[v1.UpdateQueueRequest]) (*connect.Response[v1.UpdateQueueResponse], error) {
	msg := req.Msg
	result, err := h.service.UpdateQueue(ctx, msg.GetConversationId(), biz.QueueAction{Type: msg.GetAction(), SubmissionID: msg.GetSubmissionId(), Revision: msg.GetRevision()})
	return reply.Of(ctx, &v1.UpdateQueueResponse{Data: &v1.UpdateQueueData{Queue: queue(result)}}, err), nil
}
