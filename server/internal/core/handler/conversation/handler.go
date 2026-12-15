// Package conversation implements the Kitex ConversationService handler.
package conversation

import (
	"context"
	"fmt"
	"time"

	"google.golang.org/protobuf/types/known/timestamppb"

	conversationv1 "github.com/chovy-ai/batonai/server/gen/kitex_gen/batonai/conversation/v1"
	"github.com/chovy-ai/batonai/server/internal/core/flow"
	"github.com/chovy-ai/batonai/server/internal/core/modules/conversation/contract"
	"github.com/chovy-ai/batonai/server/internal/framework/principal"
)

// Handler translates Kitex ConversationService RPCs onto conversation/contract and flow (S18).
type Handler struct {
	svc   contract.Service
	flows *flow.Flows
}

var _ conversationv1.ConversationService = (*Handler)(nil)

// New constructs a ConversationService Kitex handler.
func New(svc contract.Service, flows *flow.Flows) *Handler {
	return &Handler{svc: svc, flows: flows}
}

// CreateConversation creates a new cloud conversation bound to the given sandbox or the caller's.
func (h *Handler) CreateConversation(ctx context.Context, req *conversationv1.CreateConversationRequest) (*conversationv1.CreateConversationResponse, error) {
	wsID, userID, err := requireWorkspaceCaller(ctx)
	if err != nil {
		return nil, err
	}
	conv, err := h.flows.CreateConversation(ctx, &contract.CreateInput{
		WorkspaceID:     wsID,
		UserID:          userID,
		SandboxID:       req.GetSandboxId(),
		Provider:        req.GetProvider(),
		Cwd:             req.GetCwd(),
		Model:           req.GetModel(),
		ReasoningEffort: req.GetReasoningEffort(),
		Speed:           req.GetSpeed(),
		PermissionMode:  req.GetPermissionMode(),
		Title:           req.GetTitle(),
	})
	if err != nil {
		return nil, fmt.Errorf("create conversation: %w", err)
	}
	return &conversationv1.CreateConversationResponse{Conversation: toProtoConversation(&conv)}, nil
}

// ListConversations lists conversations in the caller's workspace.
func (h *Handler) ListConversations(ctx context.Context, req *conversationv1.ListConversationsRequest) (*conversationv1.ListConversationsResponse, error) {
	wsID, _, err := requireWorkspaceCaller(ctx)
	if err != nil {
		return nil, err
	}
	list, err := h.svc.List(ctx, wsID, req.GetIncludeArchived(), int(req.GetLimit()))
	if err != nil {
		return nil, fmt.Errorf("list conversations: %w", err)
	}
	out := make([]*conversationv1.Conversation, 0, len(list))
	for i := range list {
		out = append(out, toProtoConversation(&list[i]))
	}
	return &conversationv1.ListConversationsResponse{Conversations: out}, nil
}

// GetConversation returns one conversation owned by the caller's workspace.
func (h *Handler) GetConversation(ctx context.Context, req *conversationv1.GetConversationRequest) (*conversationv1.GetConversationResponse, error) {
	wsID, _, err := requireWorkspaceCaller(ctx)
	if err != nil {
		return nil, err
	}
	conv, err := h.svc.Get(ctx, wsID, req.GetConversationId())
	if err != nil {
		return nil, fmt.Errorf("get conversation: %w", err)
	}
	return &conversationv1.GetConversationResponse{Conversation: toProtoConversation(&conv)}, nil
}

// UpdateConversation updates conversation title, pinned/archived flags, or defaults.
func (h *Handler) UpdateConversation(ctx context.Context, req *conversationv1.UpdateConversationRequest) (*conversationv1.UpdateConversationResponse, error) {
	wsID, _, err := requireWorkspaceCaller(ctx)
	if err != nil {
		return nil, err
	}
	conv, err := h.svc.Update(ctx, &contract.UpdateInput{
		WorkspaceID:       wsID,
		ConversationID:    req.GetConversationId(),
		Title:             req.Title,
		Pinned:            req.Pinned,
		Archived:          req.Archived,
		Provider:          req.Provider,
		Model:             req.Model,
		ReasoningEffort:   req.ReasoningEffort,
		Speed:             req.Speed,
		PermissionMode:    req.PermissionMode,
		ReadCompletionSeq: req.ReadCompletionSeq,
	})
	if err != nil {
		return nil, fmt.Errorf("update conversation: %w", err)
	}
	return &conversationv1.UpdateConversationResponse{Conversation: toProtoConversation(&conv)}, nil
}

// DeleteConversation deletes a conversation; a close command goes to its active native session.
func (h *Handler) DeleteConversation(ctx context.Context, req *conversationv1.DeleteConversationRequest) (*conversationv1.DeleteConversationResponse, error) {
	wsID, _, err := requireWorkspaceCaller(ctx)
	if err != nil {
		return nil, err
	}
	if err := h.svc.Delete(ctx, wsID, req.GetConversationId()); err != nil {
		return nil, fmt.Errorf("delete conversation: %w", err)
	}
	return &conversationv1.DeleteConversationResponse{}, nil
}

// SubmitInput enqueues a user prompt and starts a turn immediately when idle.
func (h *Handler) SubmitInput(ctx context.Context, req *conversationv1.SubmitInputRequest) (*conversationv1.SubmitInputResponse, error) {
	wsID, _, err := requireWorkspaceCaller(ctx)
	if err != nil {
		return nil, err
	}
	res, err := h.svc.Submit(ctx, &contract.SubmitInput{
		WorkspaceID:     wsID,
		ConversationID:  req.GetConversationId(),
		Text:            req.GetText(),
		Compact:         req.GetCompact(),
		Model:           req.GetModel(),
		ReasoningEffort: req.GetReasoningEffort(),
		Speed:           req.GetSpeed(),
	})
	if err != nil {
		return nil, fmt.Errorf("submit input: %w", err)
	}
	return &conversationv1.SubmitInputResponse{
		SubmissionId: res.SubmissionID,
		TurnId:       res.TurnID,
		Queued:       res.Queued,
	}, nil
}

// Steer records mid-turn guidance and writes a steer command.
func (h *Handler) Steer(ctx context.Context, req *conversationv1.SteerRequest) (*conversationv1.SteerResponse, error) {
	wsID, _, err := requireWorkspaceCaller(ctx)
	if err != nil {
		return nil, err
	}
	msgID, err := h.svc.Steer(ctx, wsID, req.GetConversationId(), req.GetText())
	if err != nil {
		return nil, fmt.Errorf("steer conversation: %w", err)
	}
	return &conversationv1.SteerResponse{MessageId: msgID}, nil
}

// Interrupt interrupts the running turn.
func (h *Handler) Interrupt(ctx context.Context, req *conversationv1.InterruptRequest) (*conversationv1.InterruptResponse, error) {
	wsID, _, err := requireWorkspaceCaller(ctx)
	if err != nil {
		return nil, err
	}
	if err := h.svc.Interrupt(ctx, wsID, req.GetConversationId()); err != nil {
		return nil, fmt.Errorf("interrupt conversation: %w", err)
	}
	return &conversationv1.InterruptResponse{}, nil
}

// RespondInteraction records a user's approval or question response and writes a respond command.
func (h *Handler) RespondInteraction(ctx context.Context, req *conversationv1.RespondInteractionRequest) (*conversationv1.RespondInteractionResponse, error) {
	wsID, _, err := requireWorkspaceCaller(ctx)
	if err != nil {
		return nil, err
	}
	answers := make(map[string][]string, len(req.GetAnswers()))
	for k, v := range req.GetAnswers() {
		answers[k] = v.GetValues()
	}
	if err := h.svc.RespondInteraction(ctx, &contract.RespondInteractionInput{
		WorkspaceID:    wsID,
		ConversationID: req.GetConversationId(),
		InteractionID:  req.GetInteractionId(),
		Status:         req.GetStatus(),
		Scope:          req.GetScope(),
		Answers:        answers,
		Msg:            req.GetMsg(),
	}); err != nil {
		return nil, fmt.Errorf("respond interaction: %w", err)
	}
	return &conversationv1.RespondInteractionResponse{}, nil
}

// ListTurns returns turns for a conversation.
func (h *Handler) ListTurns(ctx context.Context, req *conversationv1.ListTurnsRequest) (*conversationv1.ListTurnsResponse, error) {
	wsID, _, err := requireWorkspaceCaller(ctx)
	if err != nil {
		return nil, err
	}
	turns, err := h.svc.ListTurns(ctx, wsID, req.GetConversationId())
	if err != nil {
		return nil, fmt.Errorf("list turns: %w", err)
	}
	out := make([]*conversationv1.Turn, 0, len(turns))
	for i := range turns {
		out = append(out, toProtoTurn(&turns[i]))
	}
	return &conversationv1.ListTurnsResponse{Turns: out}, nil
}

// ListItems returns PostgreSQL snapshots overlaid with live Redis in-progress content.
func (h *Handler) ListItems(ctx context.Context, req *conversationv1.ListItemsRequest) (*conversationv1.ListItemsResponse, error) {
	wsID, _, err := requireWorkspaceCaller(ctx)
	if err != nil {
		return nil, err
	}
	items, err := h.svc.ListItems(ctx, wsID, req.GetConversationId(), req.GetTurnId())
	if err != nil {
		return nil, fmt.Errorf("list items: %w", err)
	}
	out := make([]*conversationv1.TurnItem, 0, len(items))
	for i := range items {
		out = append(out, toProtoItem(&items[i]))
	}
	return &conversationv1.ListItemsResponse{Items: out}, nil
}

// GetItem fetches one item overlaid with live Redis in-progress content.
func (h *Handler) GetItem(ctx context.Context, req *conversationv1.GetItemRequest) (*conversationv1.GetItemResponse, error) {
	wsID, _, err := requireWorkspaceCaller(ctx)
	if err != nil {
		return nil, err
	}
	item, err := h.svc.GetItem(ctx, wsID, req.GetConversationId(), req.GetItemId())
	if err != nil {
		return nil, fmt.Errorf("get item: %w", err)
	}
	return &conversationv1.GetItemResponse{Item: toProtoItem(&item)}, nil
}

// ListEvents returns durable conversation events after after_seq.
func (h *Handler) ListEvents(ctx context.Context, req *conversationv1.ListEventsRequest) (*conversationv1.ListEventsResponse, error) {
	wsID, _, err := requireWorkspaceCaller(ctx)
	if err != nil {
		return nil, err
	}
	events, err := h.svc.ListEvents(ctx, wsID, req.GetConversationId(), req.GetAfterSeq(), int(req.GetLimit()))
	if err != nil {
		return nil, fmt.Errorf("list events: %w", err)
	}
	out := make([]*conversationv1.ConversationEvent, 0, len(events))
	for i := range events {
		out = append(out, &conversationv1.ConversationEvent{
			ConversationId: events[i].ConversationID,
			Seq:            events[i].Seq,
			TurnId:         events[i].TurnID,
			ItemId:         events[i].ItemID,
			Type:           events[i].Type,
			PayloadJson:    events[i].PayloadJSON,
			CreatedAt:      timestamppb.New(events[i].CreatedAt),
		})
	}
	return &conversationv1.ListEventsResponse{Events: out}, nil
}

// ResumeQueue unpauses a conversation queue and starts the next queued submission.
func (h *Handler) ResumeQueue(ctx context.Context, req *conversationv1.ResumeQueueRequest) (*conversationv1.ResumeQueueResponse, error) {
	wsID, _, err := requireWorkspaceCaller(ctx)
	if err != nil {
		return nil, err
	}
	turnID, err := h.svc.ResumeQueue(ctx, wsID, req.GetConversationId())
	if err != nil {
		return nil, fmt.Errorf("resume queue: %w", err)
	}
	return &conversationv1.ResumeQueueResponse{TurnId: turnID}, nil
}

// ClearQueue clears queued submissions.
func (h *Handler) ClearQueue(ctx context.Context, req *conversationv1.ClearQueueRequest) (*conversationv1.ClearQueueResponse, error) {
	wsID, _, err := requireWorkspaceCaller(ctx)
	if err != nil {
		return nil, err
	}
	if err := h.svc.ClearQueue(ctx, wsID, req.GetConversationId()); err != nil {
		return nil, fmt.Errorf("clear queue: %w", err)
	}
	return &conversationv1.ClearQueueResponse{}, nil
}

// StopBackgroundTasks writes a command that cancels active background tasks.
func (h *Handler) StopBackgroundTasks(ctx context.Context, req *conversationv1.StopBackgroundTasksRequest) (*conversationv1.StopBackgroundTasksResponse, error) {
	wsID, _, err := requireWorkspaceCaller(ctx)
	if err != nil {
		return nil, err
	}
	if err := h.svc.StopBackgroundTasks(ctx, wsID, req.GetConversationId(), req.GetTaskRefs()); err != nil {
		return nil, fmt.Errorf("stop background tasks: %w", err)
	}
	return &conversationv1.StopBackgroundTasksResponse{}, nil
}

// SetProviderPermission saves default permission mode per provider for the caller.
func (h *Handler) SetProviderPermission(ctx context.Context, req *conversationv1.SetProviderPermissionRequest) (*conversationv1.SetProviderPermissionResponse, error) {
	wsID, userID, err := requireWorkspaceCaller(ctx)
	if err != nil {
		return nil, err
	}
	if err := h.svc.SetProviderPermission(ctx, wsID, userID, req.GetProvider(), req.GetPermissionMode()); err != nil {
		return nil, fmt.Errorf("set provider permission: %w", err)
	}
	return &conversationv1.SetProviderPermissionResponse{}, nil
}

// ReportExecutionEvents handles sequential WebSocket uplink frames forwarded by the gateway (§6.1-§6.2).
func (h *Handler) ReportExecutionEvents(ctx context.Context, req *conversationv1.ReportExecutionEventsRequest) (*conversationv1.ReportExecutionEventsResponse, error) {
	sandboxID, err := requireSandboxCaller(ctx)
	if err != nil {
		return nil, err
	}
	if hello := req.GetHello(); hello != nil {
		floors := make([]contract.SessionFloor, 0, len(hello.GetSessions()))
		for _, f := range hello.GetSessions() {
			floors = append(floors, contract.SessionFloor{
				ConversationID: f.GetConversationId(),
				FirstHeldSeq:   f.GetFirstHeldSeq(),
			})
		}
		var startedAt time.Time
		if hello.GetStartedAt() != nil {
			startedAt = hello.GetStartedAt().AsTime().UTC()
		}
		cursors, err := h.flows.HandleReportHello(ctx, sandboxID, hello.GetInstanceId(), startedAt, floors)
		if err != nil {
			return nil, fmt.Errorf("handle report hello: %w", err)
		}
		return &conversationv1.ReportExecutionEventsResponse{
			Body: &conversationv1.ReportExecutionEventsResponse_Resume{
				Resume: &conversationv1.Resume{Sessions: toProtoCursors(cursors)},
			},
		}, nil
	}
	if evs := req.GetEvents(); evs != nil {
		sessions := make([]contract.SessionEvents, 0, len(evs.GetSessions()))
		for _, s := range evs.GetSessions() {
			items := make([]contract.ExecutionEvent, 0, len(s.GetEvents()))
			for _, e := range s.GetEvents() {
				items = append(items, contract.ExecutionEvent{
					NativeSessionID: e.GetNativeSessionId(),
					TurnID:          e.GetTurnId(),
					Type:            e.GetType(),
					PayloadJSON:     e.GetPayloadJson(),
				})
			}
			sessions = append(sessions, contract.SessionEvents{
				ConversationID: s.GetConversationId(),
				FirstSeq:       s.GetFirstSeq(),
				Events:         items,
			})
		}
		cursors, err := h.flows.HandleReportEvents(ctx, sandboxID, evs.GetInstanceId(), sessions)
		if err != nil {
			return nil, fmt.Errorf("handle report events: %w", err)
		}
		return &conversationv1.ReportExecutionEventsResponse{
			Body: &conversationv1.ReportExecutionEventsResponse_Ack{
				Ack: &conversationv1.Ack{Sessions: toProtoCursors(cursors)},
			},
		}, nil
	}
	return nil, fmt.Errorf("report execution events: %w", contract.ErrInvalidArgument)
}

// PullCommands returns the calling sandbox's pending commands (fallback pull, C22).
func (h *Handler) PullCommands(ctx context.Context, req *conversationv1.PullCommandsRequest) (*conversationv1.PullCommandsResponse, error) {
	sandboxID, err := requireSandboxCaller(ctx)
	if err != nil {
		return nil, err
	}
	cmds, err := h.svc.ListPendingCommands(ctx, sandboxID, int(req.GetLimit()))
	if err != nil {
		return nil, fmt.Errorf("pull commands: %w", err)
	}
	out := make([]*conversationv1.Command, 0, len(cmds))
	for i := range cmds {
		c := &cmds[i]
		out = append(out, &conversationv1.Command{
			Id:              c.ID,
			ConversationId:  c.ConversationID,
			Seq:             c.Seq,
			Kind:            c.Kind,
			TurnId:          c.TurnID,
			NativeSessionId: c.NativeSessionID,
			Payload:         c.Payload,
		})
	}
	return &conversationv1.PullCommandsResponse{Commands: out}, nil
}

// AckCommands marks commands the calling sandbox stored as delivered.
func (h *Handler) AckCommands(ctx context.Context, req *conversationv1.AckCommandsRequest) (*conversationv1.AckCommandsResponse, error) {
	sandboxID, err := requireSandboxCaller(ctx)
	if err != nil {
		return nil, err
	}
	if err := h.svc.MarkCommandsDelivered(ctx, sandboxID, req.GetCommandIds()); err != nil {
		return nil, fmt.Errorf("ack commands: %w", err)
	}
	return &conversationv1.AckCommandsResponse{}, nil
}

// ClaimCommand claims a turn command for the calling sandbox before it runs (C23).
func (h *Handler) ClaimCommand(ctx context.Context, req *conversationv1.ClaimCommandRequest) (*conversationv1.ClaimCommandResponse, error) {
	sandboxID, err := requireSandboxCaller(ctx)
	if err != nil {
		return nil, err
	}
	res, err := h.svc.ClaimCommand(ctx, sandboxID, req.GetCommandId(), req.GetInstanceId())
	if err != nil {
		return nil, fmt.Errorf("claim command: %w", err)
	}
	return &conversationv1.ClaimCommandResponse{Result: res}, nil
}

// FailCommand ends the turn of a claimed command whose Open or Send the executor rejected.
func (h *Handler) FailCommand(ctx context.Context, req *conversationv1.FailCommandRequest) (*conversationv1.FailCommandResponse, error) {
	sandboxID, err := requireSandboxCaller(ctx)
	if err != nil {
		return nil, err
	}
	if err := h.svc.FailTurnCommand(ctx, sandboxID, req.GetCommandId(), req.GetCode(), req.GetMsg()); err != nil {
		return nil, fmt.Errorf("fail command: %w", err)
	}
	return &conversationv1.FailCommandResponse{}, nil
}

func requireWorkspaceCaller(ctx context.Context) (workspaceID, userID string, err error) {
	p, ok := principal.FromContext(ctx)
	if !ok {
		return "", "", fmt.Errorf("authorize caller: %w", contract.ErrPermissionDenied)
	}
	if p.Kind != principal.KindUser && p.Kind != principal.KindService {
		return "", "", fmt.Errorf("authorize caller: %w", contract.ErrPermissionDenied)
	}
	wsID := p.WorkspaceID
	if wsID == "" {
		wsID = "default"
	}
	return wsID, p.UserID, nil
}

func requireSandboxCaller(ctx context.Context) (string, error) {
	p, ok := principal.FromContext(ctx)
	if !ok || p.Kind != principal.KindSandbox || p.SandboxID == "" {
		return "", fmt.Errorf("authorize sandbox caller: %w", contract.ErrPermissionDenied)
	}
	return p.SandboxID, nil
}

func toProtoConversation(c *contract.Conversation) *conversationv1.Conversation {
	out := &conversationv1.Conversation{
		Id:                    c.ID,
		WorkspaceId:           c.WorkspaceID,
		SandboxId:             c.SandboxID,
		Provider:              c.Provider,
		Cwd:                   c.Cwd,
		Model:                 c.Model,
		ReasoningEffort:       c.ReasoningEffort,
		Speed:                 c.Speed,
		PermissionMode:        c.PermissionMode,
		ActiveNativeSessionId: c.ActiveNativeSessionID,
		LastSeq:               c.LastSeq,
		Title:                 c.Title,
		TitleState:            c.TitleState,
		Pinned:                c.Pinned,
		Archived:              c.Archived,
		RunningTurnId:         c.RunningTurnID,
		QueuePaused:           c.QueuePaused,
		QueueErrorCode:        c.QueueErrorCode,
		QueueErrorMsg:         c.QueueErrorMsg,
		QueuedCount:           c.QueuedCount,
		CreatedAt:             timestamppb.New(c.CreatedAt),
		CloseReason:           c.CloseReason,
	}
	if c.LastTurnSentAt != nil {
		out.LastTurnSentAt = timestamppb.New(*c.LastTurnSentAt)
	}
	if c.ClosedAt != nil {
		out.ClosedAt = timestamppb.New(*c.ClosedAt)
	}
	return out
}

func toProtoTurn(t *contract.Turn) *conversationv1.Turn {
	out := &conversationv1.Turn{
		Id:                t.ID,
		ConversationId:    t.ConversationID,
		Seq:               t.Seq,
		NativeSessionId:   t.NativeSessionID,
		InstanceId:        t.InstanceID,
		Status:            t.Status,
		ErrorCode:         t.ErrorCode,
		ErrorMsg:          t.ErrorMsg,
		InputTokens:       t.InputTokens,
		CachedInputTokens: t.CachedInputTokens,
		OutputTokens:      t.OutputTokens,
		ReasoningTokens:   t.ReasoningTokens,
		CostUsd:           t.CostUSD,
		StartedAt:         timestamppb.New(t.StartedAt),
	}
	if t.EndedAt != nil {
		out.EndedAt = timestamppb.New(*t.EndedAt)
	}
	return out
}

func toProtoItem(item *contract.TurnItem) *conversationv1.TurnItem {
	return &conversationv1.TurnItem{
		ConversationId: item.ConversationID,
		ItemId:         item.ItemID,
		TurnId:         item.TurnID,
		Seq:            item.Seq,
		Kind:           item.Kind,
		Status:         item.Status,
		PayloadJson:    item.PayloadJSON,
		UpdatedAt:      timestamppb.New(item.UpdatedAt),
	}
}

func toProtoCursors(cursors []contract.SessionCursor) []*conversationv1.SessionCursor {
	out := make([]*conversationv1.SessionCursor, 0, len(cursors))
	for _, c := range cursors {
		out = append(out, &conversationv1.SessionCursor{
			ConversationId: c.ConversationID,
			AckedSeq:       c.AckedSeq,
			Rejected:       c.Rejected,
		})
	}
	return out
}
