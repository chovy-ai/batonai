// Package service provides the Connect RPC service and DTO mapping for the agentconversation module.
package service

import (
	"context"
	"net/http"

	"connectrpc.com/connect"
	"google.golang.org/protobuf/types/known/emptypb"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/conversation"
	"github.com/chovy-ai/batonai/daemon/internal/shared/rpc/reply"
	v1 "github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1"
	"github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1/daemonv1connect"
)

// ConversationService exposes AgentConversationService RPC endpoints over the conversation engine.
type ConversationService struct {
	engine *conversation.Engine
}

var _ daemonv1connect.AgentConversationServiceHandler = (*ConversationService)(nil)

// NewConversationService constructs a ConversationService bound to the same-module biz engine.
func NewConversationService(engine *conversation.Engine) *ConversationService {
	return &ConversationService{engine: engine}
}

// Route mounts AgentConversationService.
func (s *ConversationService) Route(opts ...connect.HandlerOption) (string, http.Handler) {
	return daemonv1connect.NewAgentConversationServiceHandler(s, opts...)
}

// ListConversations reads one paginated segment of main conversations and provider permission defaults.
func (s *ConversationService) ListConversations(ctx context.Context, req *connect.Request[v1.ListConversationsRequest]) (*connect.Response[v1.ListConversationsResponse], error) {
	msg := req.Msg
	result, err := s.engine.ListConversations(ctx, contract.ListQuery{
		Segment: msg.GetSegment(), Cursor: msg.GetCursor(), Limit: msg.GetLimit(),
	})
	return reply.Of(ctx, &v1.ListConversationsResponse{Data: &v1.ListConversationsData{
		Conversations: mapSlice(result.Conversations, summary),
		NextCursor:    result.NextCursor,
		ProviderPermissions: mapSlice(result.ProviderPermissions, func(pref *contract.ProviderPermission) *v1.ProviderPermission {
			return &v1.ProviderPermission{Provider: string(pref.Provider), PermissionMode: string(pref.Mode)}
		}),
	}}, err), nil
}

// SearchConversations pages main conversations whose title matches the query.
func (s *ConversationService) SearchConversations(ctx context.Context, req *connect.Request[v1.SearchConversationsRequest]) (*connect.Response[v1.SearchConversationsResponse], error) {
	msg := req.Msg
	result, err := s.engine.SearchConversations(ctx, contract.SearchQuery{
		Query: msg.GetQuery(), Cursor: msg.GetCursor(), Limit: msg.GetLimit(),
	})
	return reply.Of(ctx, &v1.SearchConversationsResponse{Data: &v1.SearchConversationsData{
		Conversations: mapSlice(result.Conversations, summary),
		NextCursor:    result.NextCursor,
	}}, err), nil
}

// GetConversation returns a consistent snapshot of one conversation.
func (s *ConversationService) GetConversation(ctx context.Context, req *connect.Request[v1.GetConversationRequest]) (*connect.Response[v1.GetConversationResponse], error) {
	msg := req.Msg
	result, err := s.engine.GetConversation(ctx, msg.GetConversationId(), msg.GetTurnLimit())
	var data *v1.GetConversationData
	if err == nil {
		data, err = snapshot(&result)
	}
	return reply.Of(ctx, &v1.GetConversationResponse{Data: data}, err), nil
}

// ListTurns pages older turns of a conversation.
func (s *ConversationService) ListTurns(ctx context.Context, req *connect.Request[v1.ListTurnsRequest]) (*connect.Response[v1.ListTurnsResponse], error) {
	msg := req.Msg
	result, err := s.engine.ListTurns(ctx, msg.GetConversationId(), msg.GetBeforeIndex(), msg.GetLimit())
	var turns []*v1.TurnContent
	if err == nil {
		turns, err = mapSliceErr(result.Turns, turnContent)
	}
	return reply.Of(ctx, &v1.ListTurnsResponse{Data: &v1.ListTurnsData{
		Turns: turns, HasOlderTurns: result.HasOlderTurns,
	}}, err), nil
}

// GetTurnNavigation reads an indexed transcript page and its lightweight directory entries.
func (s *ConversationService) GetTurnNavigation(ctx context.Context, req *connect.Request[v1.GetTurnNavigationRequest]) (*connect.Response[v1.GetTurnNavigationResponse], error) {
	msg := req.Msg
	result, err := s.engine.GetTurnNavigation(ctx, msg.GetConversationId(), contract.TurnNavigationQuery{
		BeforeIndex: msg.GetBeforeIndex(), AfterIndex: msg.GetAfterIndex(), AroundIndex: msg.GetAroundIndex(),
		IncludeTurns: msg.GetIncludeTurns(), Limit: msg.GetLimit(),
	})
	var data *v1.GetTurnNavigationData
	if err == nil {
		data, err = turnNavigation(&result)
	}
	return reply.Of(ctx, &v1.GetTurnNavigationResponse{Data: data}, err), nil
}

// ListResources pages persisted attachment and change references.
func (s *ConversationService) ListResources(ctx context.Context, req *connect.Request[v1.ListResourcesRequest]) (*connect.Response[v1.ListResourcesResponse], error) {
	msg := req.Msg
	values, err := s.engine.ListResources(ctx, msg.GetConversationId(), msg.GetBeforeSeq(), msg.GetLimit())
	return reply.Of(ctx, &v1.ListResourcesResponse{Data: &v1.ListResourcesData{
		Entries: mapSlice(values.Entries, sessionResource), NextBefore: values.NextBefore, Incomplete: values.Incomplete,
	}}, err), nil
}

// ReadUsage returns the latest context reading and sanitized local provider limits.
func (s *ConversationService) ReadUsage(ctx context.Context, req *connect.Request[v1.ReadUsageRequest]) (*connect.Response[v1.ReadUsageResponse], error) {
	msg := req.Msg
	result, err := s.engine.ReadUsage(ctx, contract.Provider(msg.GetProvider()), msg.GetConversationId(), msg.GetForce())
	return reply.Of(ctx, &v1.ReadUsageResponse{Data: providerUsage(&result)}, err), nil
}

// ReadChange reads one provider-reported file revision from a session item.
func (s *ConversationService) ReadChange(ctx context.Context, req *connect.Request[v1.ReadChangeRequest]) (*connect.Response[v1.ReadChangeResponse], error) {
	msg := req.Msg
	value, err := s.engine.ReadChange(ctx, msg.GetConversationId(), msg.GetItemId(), msg.GetIndex())
	return reply.Of(ctx, &v1.ReadChangeResponse{Data: &v1.ReadChangeData{
		Path: value.Path, MovePath: value.MovePath, Kind: string(value.Kind), Diff: value.Diff,
	}}, err), nil
}

// ListEvents returns retained session events after a sequence number.
func (s *ConversationService) ListEvents(ctx context.Context, req *connect.Request[v1.ListEventsRequest]) (*connect.Response[v1.ListEventsResponse], error) {
	msg := req.Msg
	result, err := s.engine.ListEvents(ctx, msg.GetConversationId(), msg.GetAfterSeq(), msg.GetLimit())
	return reply.Of(ctx, &v1.ListEventsResponse{Data: &v1.ListEventsData{
		Events: mapSlice(result.Events, event), LastSeq: result.LastSeq, Expired: result.Expired,
	}}, err), nil
}

// GetQueue returns the session's queue state and queued submissions.
func (s *ConversationService) GetQueue(ctx context.Context, req *connect.Request[v1.GetQueueRequest]) (*connect.Response[v1.GetQueueResponse], error) {
	msg := req.Msg
	result, err := s.engine.GetQueue(ctx, msg.GetConversationId())
	return reply.Of(ctx, &v1.GetQueueResponse{Data: &v1.GetQueueData{
		Queue: queueProto(result.Queue), Submissions: mapSlice(result.Submissions, submission),
	}}, err), nil
}

// CreateConversation creates a main conversation, optionally with its first message in one transaction.
func (s *ConversationService) CreateConversation(ctx context.Context, req *connect.Request[v1.CreateConversationRequest]) (*connect.Response[v1.CreateConversationResponse], error) {
	msg := req.Msg
	result, err := s.engine.CreateConversation(ctx, &contract.CreateInput{
		Provider:  contract.Provider(msg.GetProvider()),
		Settings:  settingsPatch(msg.GetSettings()),
		RequestID: msg.GetClientRequestId(),
		First:     msg.Input,
	})
	return reply.Of(ctx, &v1.CreateConversationResponse{Data: createResult(&result)}, err), nil
}

// CompactConversation starts or finds a provider compaction turn.
func (s *ConversationService) CompactConversation(ctx context.Context, req *connect.Request[v1.CompactConversationRequest]) (*connect.Response[v1.CompactConversationResponse], error) {
	msg := req.Msg
	turnID, err := s.engine.CompactConversation(ctx, msg.GetConversationId(), msg.GetClientRequestId())
	return reply.Of(ctx, &v1.CompactConversationResponse{Data: &v1.CompactConversationData{TurnId: turnID}}, err), nil
}

// UpdateConversation updates title, archive or pin state of a main conversation.
func (s *ConversationService) UpdateConversation(ctx context.Context, req *connect.Request[v1.UpdateConversationRequest]) (*connect.Response[v1.UpdateConversationResponse], error) {
	msg := req.Msg
	err := s.engine.UpdateConversation(ctx, msg.GetConversationId(), contract.ConversationPatch{
		Title: msg.Title, Archived: msg.Archived, Pinned: msg.Pinned,
	})
	return reply.Of(ctx, &v1.UpdateConversationResponse{Data: &emptypb.Empty{}}, err), nil
}

// MarkCompletionRead acknowledges a completed turn that the renderer displayed.
func (s *ConversationService) MarkCompletionRead(ctx context.Context, req *connect.Request[v1.MarkCompletionReadRequest]) (*connect.Response[v1.MarkCompletionReadResponse], error) {
	msg := req.Msg
	shown := msg.GetShown()
	err := s.engine.MarkCompletionRead(ctx, msg.GetConversationId(), contract.CompletionPosition{
		TurnID: shown.GetTurnId(), Seq: shown.GetSeq(),
	})
	return reply.Of(ctx, &v1.MarkCompletionReadResponse{Data: &emptypb.Empty{}}, err), nil
}

// UpdateSettings updates model, effort, tier or permission settings for a conversation.
func (s *ConversationService) UpdateSettings(ctx context.Context, req *connect.Request[v1.UpdateSettingsRequest]) (*connect.Response[v1.UpdateSettingsResponse], error) {
	msg := req.Msg
	err := s.engine.UpdateSettings(ctx, msg.GetConversationId(), settingsPatch(msg.GetPatch()))
	return reply.Of(ctx, &v1.UpdateSettingsResponse{Data: &emptypb.Empty{}}, err), nil
}

// SaveProviderPermission stores a provider default and optionally applies it to an idle conversation.
func (s *ConversationService) SaveProviderPermission(ctx context.Context, req *connect.Request[v1.SaveProviderPermissionRequest]) (*connect.Response[v1.SaveProviderPermissionResponse], error) {
	msg := req.Msg
	err := s.engine.SaveProviderPermission(ctx, msg.GetConversationId(), contract.ProviderPermission{
		Provider: contract.Provider(msg.GetProvider()), Mode: contract.PermissionMode(msg.GetPermissionMode()),
	})
	return reply.Of(ctx, &v1.SaveProviderPermissionResponse{Data: &emptypb.Empty{}}, err), nil
}

// DeleteConversation deletes a main conversation and its descendants.
func (s *ConversationService) DeleteConversation(ctx context.Context, req *connect.Request[v1.DeleteConversationRequest]) (*connect.Response[v1.DeleteConversationResponse], error) {
	err := s.engine.DeleteConversation(ctx, req.Msg.GetConversationId())
	return reply.Of(ctx, &v1.DeleteConversationResponse{Data: &emptypb.Empty{}}, err), nil
}

// Submit queues or immediately dispatches a user message.
func (s *ConversationService) Submit(ctx context.Context, req *connect.Request[v1.SubmitRequest]) (*connect.Response[v1.SubmitResponse], error) {
	msg := req.Msg
	result, err := s.engine.Submit(ctx, msg.GetConversationId(), contract.SubmitInput{
		Input: msg.GetInput(), RequestID: msg.GetClientRequestId(),
	})
	return reply.Of(ctx, &v1.SubmitResponse{Data: submitResult(&result)}, err), nil
}

// Steer appends a steered message to the running turn.
func (s *ConversationService) Steer(ctx context.Context, req *connect.Request[v1.SteerRequest]) (*connect.Response[v1.SteerResponse], error) {
	msg := req.Msg
	result, err := s.engine.Steer(ctx, msg.GetConversationId(), msg.GetInput())
	return reply.Of(ctx, &v1.SteerResponse{Data: &v1.SteerData{Message: message(&result)}}, err), nil
}

// InterruptTurn interrupts the running turn and pauses the queue.
func (s *ConversationService) InterruptTurn(ctx context.Context, req *connect.Request[v1.InterruptTurnRequest]) (*connect.Response[v1.InterruptTurnResponse], error) {
	msg := req.Msg
	err := s.engine.InterruptTurn(ctx, msg.GetConversationId(), msg.GetTurnId())
	return reply.Of(ctx, &v1.InterruptTurnResponse{Data: &emptypb.Empty{}}, err), nil
}

// StopBackgroundTasks stops running background tasks of the conversation.
func (s *ConversationService) StopBackgroundTasks(ctx context.Context, req *connect.Request[v1.StopBackgroundTasksRequest]) (*connect.Response[v1.StopBackgroundTasksResponse], error) {
	err := s.engine.StopBackgroundTasks(ctx, req.Msg.GetConversationId())
	return reply.Of(ctx, &v1.StopBackgroundTasksResponse{Data: &emptypb.Empty{}}, err), nil
}

// AnswerInteraction answers a pending approval or question interaction.
func (s *ConversationService) AnswerInteraction(ctx context.Context, req *connect.Request[v1.AnswerInteractionRequest]) (*connect.Response[v1.AnswerInteractionResponse], error) {
	msg := req.Msg
	err := s.engine.AnswerInteraction(ctx, msg.GetConversationId(), msg.GetInteractionId(), contract.InteractionStatus(msg.GetStatus()), msg.GetAnswer())
	return reply.Of(ctx, &v1.AnswerInteractionResponse{Data: &emptypb.Empty{}}, err), nil
}

// UpdateQueue performs a revision-checked queue mutation.
func (s *ConversationService) UpdateQueue(ctx context.Context, req *connect.Request[v1.UpdateQueueRequest]) (*connect.Response[v1.UpdateQueueResponse], error) {
	msg := req.Msg
	result, err := s.engine.UpdateQueue(ctx, msg.GetConversationId(), &contract.QueueAction{
		Type: msg.GetAction(), SubmissionID: msg.GetSubmissionId(), Revision: msg.GetRevision(), SubmissionIDs: msg.GetSubmissionIds(),
		ExpectedTurnID: msg.GetExpectedTurnId(), Input: msg.GetInput(),
	})
	return reply.Of(ctx, &v1.UpdateQueueResponse{Data: &v1.UpdateQueueData{Queue: queueProto(result)}}, err), nil
}
