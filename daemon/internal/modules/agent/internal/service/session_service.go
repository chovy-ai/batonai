package service

import (
	"context"
	"net/http"

	"connectrpc.com/connect"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agent/contract"
	bizsession "github.com/chovy-ai/batonai/daemon/internal/modules/agent/internal/biz/session"
	"github.com/chovy-ai/batonai/daemon/internal/shared/rpc/reply"
	v1 "github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1"
	"github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1/daemonv1connect"
)

// SessionService serves managed agent session RPCs.
type SessionService struct {
	sessions *bizsession.AgentSession
}

var _ daemonv1connect.AgentSessionServiceHandler = (*SessionService)(nil)

// NewSessionService constructs a SessionService backed by AgentSession.
func NewSessionService(sessions *bizsession.AgentSession) *SessionService {
	return &SessionService{sessions: sessions}
}

// Route mounts SessionService on the Connect mux.
func (s *SessionService) Route(opts ...connect.HandlerOption) (string, http.Handler) {
	return daemonv1connect.NewAgentSessionServiceHandler(s, opts...)
}

// CreateSession creates a lazy agent session.
func (s *SessionService) CreateSession(ctx context.Context, req *connect.Request[v1.CreateSessionRequest]) (*connect.Response[v1.CreateSessionResponse], error) {
	in := req.Msg
	value, err := s.sessions.CreateSession(ctx, in.GetAgentId(), in.GetCwd())
	return reply.Of(ctx, &v1.CreateSessionResponse{Data: &v1.CreateSessionData{Session: sessionView(&value)}}, err), nil
}

// ListSessions lists the agent's session summaries.
func (s *SessionService) ListSessions(ctx context.Context, req *connect.Request[v1.ListSessionsRequest]) (*connect.Response[v1.ListSessionsResponse], error) {
	in := req.Msg
	value, err := s.sessions.ListSessions(ctx, in.GetAgentId(), in.GetArchived(), in.GetAfterListSeq())
	return reply.Of(ctx, &v1.ListSessionsResponse{Data: &v1.ListSessionsData{Sessions: mapSlice(value.Sessions, sessionView), ListSeq: value.ListSeq}}, err), nil
}

// GetSession returns the owned session.
func (s *SessionService) GetSession(ctx context.Context, req *connect.Request[v1.GetSessionRequest]) (*connect.Response[v1.GetSessionResponse], error) {
	in := req.Msg
	value, err := s.sessions.GetSession(ctx, sessionKey(in.GetAgentId(), in.GetAgentSessionId()))
	return reply.Of(ctx, &v1.GetSessionResponse{Data: &v1.GetSessionData{Session: sessionView(&value)}}, err), nil
}

// ListSessionTurns returns paged turn content.
func (s *SessionService) ListSessionTurns(ctx context.Context, req *connect.Request[v1.ListSessionTurnsRequest]) (*connect.Response[v1.ListSessionTurnsResponse], error) {
	in := req.Msg
	value, err := s.sessions.ListTurns(ctx, sessionKey(in.GetAgentId(), in.GetAgentSessionId()), in.GetBeforeIndex(), in.GetLimit())
	return reply.Of(ctx, &v1.ListSessionTurnsResponse{Data: &v1.ListSessionTurnsData{Turns: mapSlice(value.Turns, turnContent), HasOlderTurns: value.HasOlderTurns}}, err), nil
}

// ListSessionEvents returns durable session events.
func (s *SessionService) ListSessionEvents(ctx context.Context, req *connect.Request[v1.ListSessionEventsRequest]) (*connect.Response[v1.ListSessionEventsResponse], error) {
	in := req.Msg
	value, err := s.sessions.ListEvents(ctx, sessionKey(in.GetAgentId(), in.GetAgentSessionId()), in.GetAfterSeq(), in.GetLimit())
	return reply.Of(ctx, &v1.ListSessionEventsResponse{Data: &v1.ListSessionEventsData{Events: mapSlice(value.Events, eventView), LastSeq: value.LastSeq}}, err), nil
}

// UpdateSession updates the title and archive flag.
func (s *SessionService) UpdateSession(ctx context.Context, req *connect.Request[v1.UpdateSessionRequest]) (*connect.Response[v1.UpdateSessionResponse], error) {
	in := req.Msg
	value, err := s.sessions.UpdateSession(ctx, sessionKey(in.GetAgentId(), in.GetAgentSessionId()), contract.SessionPatch{Title: in.Title, Archived: in.Archived})
	return reply.Of(ctx, &v1.UpdateSessionResponse{Data: &v1.UpdateSessionData{Session: sessionView(&value)}}, err), nil
}

// UpdateSessionSettings updates provider settings for the session.
func (s *SessionService) UpdateSessionSettings(ctx context.Context, req *connect.Request[v1.UpdateSessionSettingsRequest]) (*connect.Response[v1.UpdateSessionSettingsResponse], error) {
	in := req.Msg
	value, err := s.sessions.UpdateSettings(ctx, sessionKey(in.GetAgentId(), in.GetAgentSessionId()), sessionSettingsPatch(in.GetSettings()))
	return reply.Of(ctx, &v1.UpdateSessionSettingsResponse{Data: &v1.UpdateSessionSettingsData{Session: sessionView(&value)}}, err), nil
}

// SetSessionDirectory changes the working directory before the first send.
func (s *SessionService) SetSessionDirectory(ctx context.Context, req *connect.Request[v1.SetSessionDirectoryRequest]) (*connect.Response[v1.SetSessionDirectoryResponse], error) {
	in := req.Msg
	value, err := s.sessions.SetDirectory(ctx, sessionKey(in.GetAgentId(), in.GetAgentSessionId()), in.GetCwd())
	return reply.Of(ctx, &v1.SetSessionDirectoryResponse{Data: &v1.SetSessionDirectoryData{Session: sessionView(&value)}}, err), nil
}

// DeleteSession deletes a session.
func (s *SessionService) DeleteSession(ctx context.Context, req *connect.Request[v1.DeleteSessionRequest]) (*connect.Response[v1.DeleteSessionResponse], error) {
	in := req.Msg
	err := s.sessions.DeleteSession(ctx, sessionKey(in.GetAgentId(), in.GetAgentSessionId()))
	return reply.Of(ctx, &v1.DeleteSessionResponse{}, err), nil
}

// Send starts a turn.
func (s *SessionService) Send(ctx context.Context, req *connect.Request[v1.SendRequest]) (*connect.Response[v1.SendResponse], error) {
	in := req.Msg
	value, err := s.sessions.Send(ctx, sessionKey(in.GetAgentId(), in.GetAgentSessionId()), sessionInput(in.GetInput()))
	return reply.Of(ctx, &v1.SendResponse{Data: &v1.SendData{Turn: turnView(&value)}}, err), nil
}

// SteerSession adds input to a running turn.
func (s *SessionService) SteerSession(ctx context.Context, req *connect.Request[v1.SteerSessionRequest]) (*connect.Response[v1.SteerSessionResponse], error) {
	in := req.Msg
	value, err := s.sessions.Steer(ctx, sessionKey(in.GetAgentId(), in.GetAgentSessionId()), in.GetTurnId(), sessionInput(in.GetInput()))
	return reply.Of(ctx, &v1.SteerSessionResponse{Data: &v1.SteerSessionData{Message: messageView(&value)}}, err), nil
}

// Interrupt interrupts a running turn.
func (s *SessionService) Interrupt(ctx context.Context, req *connect.Request[v1.InterruptRequest]) (*connect.Response[v1.InterruptResponse], error) {
	in := req.Msg
	err := s.sessions.Interrupt(ctx, sessionKey(in.GetAgentId(), in.GetAgentSessionId()), in.GetTurnId())
	return reply.Of(ctx, &v1.InterruptResponse{}, err), nil
}

// AnswerSessionInteraction answers a pending interaction.
func (s *SessionService) AnswerSessionInteraction(ctx context.Context, req *connect.Request[v1.AnswerSessionInteractionRequest]) (*connect.Response[v1.AnswerSessionInteractionResponse], error) {
	in := req.Msg
	err := s.sessions.AnswerInteraction(ctx, sessionKey(in.GetAgentId(), in.GetAgentSessionId()), in.GetInteractionId(), in.GetStatus(), in.GetAnswer())
	return reply.Of(ctx, &v1.AnswerSessionInteractionResponse{}, err), nil
}
