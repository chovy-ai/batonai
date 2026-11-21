package agent

import (
	"context"

	"connectrpc.com/connect"

	"github.com/chovy-ai/batonai/daemon/internal/app/common/reply"
	biz "github.com/chovy-ai/batonai/daemon/internal/biz/agent"
	v1 "github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1"
)

// CreateSession creates a lazy agent session.
func (h *Handler) CreateSession(ctx context.Context, req *connect.Request[v1.CreateSessionRequest]) (*connect.Response[v1.CreateSessionResponse], error) {
	in := req.Msg
	value, err := h.service.CreateSession(ctx, in.GetAgentId(), in.GetCwd())
	return reply.Of(ctx, &v1.CreateSessionResponse{Data: &v1.CreateSessionData{Session: sessionView(&value)}}, err), nil
}

// ListSessions lists the agent's session summaries.
func (h *Handler) ListSessions(ctx context.Context, req *connect.Request[v1.ListSessionsRequest]) (*connect.Response[v1.ListSessionsResponse], error) {
	in := req.Msg
	value, err := h.service.ListSessions(ctx, in.GetAgentId(), in.GetArchived(), in.GetAfterListSeq())
	return reply.Of(ctx, &v1.ListSessionsResponse{Data: &v1.ListSessionsData{Sessions: mapSlice(value.Sessions, sessionView), ListSeq: value.ListSeq}}, err), nil
}

// GetSession returns the owned session.
func (h *Handler) GetSession(ctx context.Context, req *connect.Request[v1.GetSessionRequest]) (*connect.Response[v1.GetSessionResponse], error) {
	in := req.Msg
	value, err := h.service.GetSession(ctx, sessionKey(in.GetAgentId(), in.GetAgentSessionId()))
	return reply.Of(ctx, &v1.GetSessionResponse{Data: &v1.GetSessionData{Session: sessionView(&value)}}, err), nil
}

// ListSessionTurns returns paged turn content.
func (h *Handler) ListSessionTurns(ctx context.Context, req *connect.Request[v1.ListSessionTurnsRequest]) (*connect.Response[v1.ListSessionTurnsResponse], error) {
	in := req.Msg
	value, err := h.service.ListTurns(ctx, sessionKey(in.GetAgentId(), in.GetAgentSessionId()), in.GetBeforeIndex(), in.GetLimit())
	return reply.Of(ctx, &v1.ListSessionTurnsResponse{Data: &v1.ListSessionTurnsData{Turns: mapSlice(value.Turns, turnContent), HasOlderTurns: value.HasOlderTurns}}, err), nil
}

// ListSessionEvents returns durable session events.
func (h *Handler) ListSessionEvents(ctx context.Context, req *connect.Request[v1.ListSessionEventsRequest]) (*connect.Response[v1.ListSessionEventsResponse], error) {
	in := req.Msg
	value, err := h.service.ListEvents(ctx, sessionKey(in.GetAgentId(), in.GetAgentSessionId()), in.GetAfterSeq(), in.GetLimit())
	return reply.Of(ctx, &v1.ListSessionEventsResponse{Data: &v1.ListSessionEventsData{Events: mapSlice(value.Events, eventView), LastSeq: value.LastSeq}}, err), nil
}

// UpdateSession updates the title and archive flag.
func (h *Handler) UpdateSession(ctx context.Context, req *connect.Request[v1.UpdateSessionRequest]) (*connect.Response[v1.UpdateSessionResponse], error) {
	in := req.Msg
	value, err := h.service.UpdateSession(ctx, sessionKey(in.GetAgentId(), in.GetAgentSessionId()), biz.SessionPatch{Title: in.Title, Archived: in.Archived})
	return reply.Of(ctx, &v1.UpdateSessionResponse{Data: &v1.UpdateSessionData{Session: sessionView(&value)}}, err), nil
}

// UpdateSessionSettings updates provider settings for the session.
func (h *Handler) UpdateSessionSettings(ctx context.Context, req *connect.Request[v1.UpdateSessionSettingsRequest]) (*connect.Response[v1.UpdateSessionSettingsResponse], error) {
	in := req.Msg
	value, err := h.service.UpdateSettings(ctx, sessionKey(in.GetAgentId(), in.GetAgentSessionId()), sessionSettingsPatch(in.GetSettings()))
	return reply.Of(ctx, &v1.UpdateSessionSettingsResponse{Data: &v1.UpdateSessionSettingsData{Session: sessionView(&value)}}, err), nil
}

// SetSessionDirectory changes the working directory before the first send.
func (h *Handler) SetSessionDirectory(ctx context.Context, req *connect.Request[v1.SetSessionDirectoryRequest]) (*connect.Response[v1.SetSessionDirectoryResponse], error) {
	in := req.Msg
	value, err := h.service.SetDirectory(ctx, sessionKey(in.GetAgentId(), in.GetAgentSessionId()), in.GetCwd())
	return reply.Of(ctx, &v1.SetSessionDirectoryResponse{Data: &v1.SetSessionDirectoryData{Session: sessionView(&value)}}, err), nil
}

// DeleteSession deletes a session.
func (h *Handler) DeleteSession(ctx context.Context, req *connect.Request[v1.DeleteSessionRequest]) (*connect.Response[v1.DeleteSessionResponse], error) {
	in := req.Msg
	err := h.service.DeleteSession(ctx, sessionKey(in.GetAgentId(), in.GetAgentSessionId()))
	return reply.Of(ctx, &v1.DeleteSessionResponse{}, err), nil
}

// Send starts a turn.
func (h *Handler) Send(ctx context.Context, req *connect.Request[v1.SendRequest]) (*connect.Response[v1.SendResponse], error) {
	in := req.Msg
	value, err := h.service.Send(ctx, sessionKey(in.GetAgentId(), in.GetAgentSessionId()), sessionInput(in.GetInput()))
	return reply.Of(ctx, &v1.SendResponse{Data: &v1.SendData{Turn: turnView(&value)}}, err), nil
}

// SteerSession adds input to a running turn.
func (h *Handler) SteerSession(ctx context.Context, req *connect.Request[v1.SteerSessionRequest]) (*connect.Response[v1.SteerSessionResponse], error) {
	in := req.Msg
	value, err := h.service.Steer(ctx, sessionKey(in.GetAgentId(), in.GetAgentSessionId()), in.GetTurnId(), sessionInput(in.GetInput()))
	return reply.Of(ctx, &v1.SteerSessionResponse{Data: &v1.SteerSessionData{Message: messageView(&value)}}, err), nil
}

// Interrupt interrupts a running turn.
func (h *Handler) Interrupt(ctx context.Context, req *connect.Request[v1.InterruptRequest]) (*connect.Response[v1.InterruptResponse], error) {
	in := req.Msg
	err := h.service.Interrupt(ctx, sessionKey(in.GetAgentId(), in.GetAgentSessionId()), in.GetTurnId())
	return reply.Of(ctx, &v1.InterruptResponse{}, err), nil
}

// AnswerSessionInteraction answers a pending interaction.
func (h *Handler) AnswerSessionInteraction(ctx context.Context, req *connect.Request[v1.AnswerSessionInteractionRequest]) (*connect.Response[v1.AnswerSessionInteractionResponse], error) {
	in := req.Msg
	err := h.service.AnswerInteraction(ctx, sessionKey(in.GetAgentId(), in.GetAgentSessionId()), in.GetInteractionId(), in.GetStatus(), in.GetAnswer())
	return reply.Of(ctx, &v1.AnswerSessionInteractionResponse{}, err), nil
}
