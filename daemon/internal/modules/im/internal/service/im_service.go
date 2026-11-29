// Package service exposes Connect RPC handlers for modules/im.
package service

import (
	"context"
	"net/http"

	"connectrpc.com/connect"

	"github.com/chovy-ai/batonai/daemon/internal/modules/im/contract"
	"github.com/chovy-ai/batonai/daemon/internal/shared/rpc/reply"
	v1 "github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1"
	"github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1/daemonv1connect"
)

// IMService serves Connect RPCs for IM bot configuration, QR registration, and bindings.
type IMService struct {
	svc contract.Service
}

var _ daemonv1connect.ImServiceHandler = (*IMService)(nil)

// NewIMService constructs an IMService backed by contract.Service.
func NewIMService(svc contract.Service) *IMService {
	return &IMService{svc: svc}
}

// Route mounts IMService on the Connect mux.
func (s *IMService) Route(opts ...connect.HandlerOption) (string, http.Handler) {
	return daemonv1connect.NewImServiceHandler(s, opts...)
}

// ListPlatforms returns all supported IM platforms and their capability matrices.
func (s *IMService) ListPlatforms(ctx context.Context, _ *connect.Request[v1.ListPlatformsRequest]) (*connect.Response[v1.ListPlatformsResponse], error) {
	return reply.Of(ctx, &v1.ListPlatformsResponse{}, contract.ErrUnavailable), nil
}

// BeginBotRegistration initiates a QR onboarding session.
func (s *IMService) BeginBotRegistration(ctx context.Context, _ *connect.Request[v1.BeginBotRegistrationRequest]) (*connect.Response[v1.BeginBotRegistrationResponse], error) {
	return reply.Of(ctx, &v1.BeginBotRegistrationResponse{}, contract.ErrUnavailable), nil
}

// GetBotRegistration fetches the latest state of a QR onboarding session.
func (s *IMService) GetBotRegistration(ctx context.Context, _ *connect.Request[v1.GetBotRegistrationRequest]) (*connect.Response[v1.GetBotRegistrationResponse], error) {
	return reply.Of(ctx, &v1.GetBotRegistrationResponse{}, contract.ErrUnavailable), nil
}

// CancelBotRegistration cancels an active QR onboarding session.
func (s *IMService) CancelBotRegistration(ctx context.Context, _ *connect.Request[v1.CancelBotRegistrationRequest]) (*connect.Response[v1.CancelBotRegistrationResponse], error) {
	return reply.Of(ctx, &v1.CancelBotRegistrationResponse{}, contract.ErrUnavailable), nil
}

// ListBots returns all bots or bots for a specific agent.
func (s *IMService) ListBots(ctx context.Context, _ *connect.Request[v1.ListBotsRequest]) (*connect.Response[v1.ListBotsResponse], error) {
	return reply.Of(ctx, &v1.ListBotsResponse{}, contract.ErrUnavailable), nil
}

// GetBot returns one bot by ID.
func (s *IMService) GetBot(ctx context.Context, _ *connect.Request[v1.GetBotRequest]) (*connect.Response[v1.GetBotResponse], error) {
	return reply.Of(ctx, &v1.GetBotResponse{}, contract.ErrUnavailable), nil
}

// CreateBot creates a manually configured bot.
func (s *IMService) CreateBot(ctx context.Context, _ *connect.Request[v1.CreateBotRequest]) (*connect.Response[v1.CreateBotResponse], error) {
	return reply.Of(ctx, &v1.CreateBotResponse{}, contract.ErrUnavailable), nil
}

// UpdateBot updates editable fields on an existing bot.
func (s *IMService) UpdateBot(ctx context.Context, _ *connect.Request[v1.UpdateBotRequest]) (*connect.Response[v1.UpdateBotResponse], error) {
	return reply.Of(ctx, &v1.UpdateBotResponse{}, contract.ErrUnavailable), nil
}

// DeleteBot deletes an IM bot.
func (s *IMService) DeleteBot(ctx context.Context, _ *connect.Request[v1.DeleteBotRequest]) (*connect.Response[v1.DeleteBotResponse], error) {
	return reply.Of(ctx, &v1.DeleteBotResponse{}, contract.ErrUnavailable), nil
}

// SetBotEnabled enables or disables an IM bot.
func (s *IMService) SetBotEnabled(ctx context.Context, _ *connect.Request[v1.SetBotEnabledRequest]) (*connect.Response[v1.SetBotEnabledResponse], error) {
	return reply.Of(ctx, &v1.SetBotEnabledResponse{}, contract.ErrUnavailable), nil
}

// TestBot probes platform credentials before or after creating a bot.
func (s *IMService) TestBot(ctx context.Context, _ *connect.Request[v1.TestBotRequest]) (*connect.Response[v1.TestBotResponse], error) {
	return reply.Of(ctx, &v1.TestBotResponse{}, contract.ErrUnavailable), nil
}

// ListBindings lists session bindings belonging to a bot.
func (s *IMService) ListBindings(ctx context.Context, _ *connect.Request[v1.ListBindingsRequest]) (*connect.Response[v1.ListBindingsResponse], error) {
	return reply.Of(ctx, &v1.ListBindingsResponse{}, contract.ErrUnavailable), nil
}

// ResetBinding archives a binding so the next message starts a fresh session.
func (s *IMService) ResetBinding(ctx context.Context, _ *connect.Request[v1.ResetBindingRequest]) (*connect.Response[v1.ResetBindingResponse], error) {
	return reply.Of(ctx, &v1.ResetBindingResponse{}, contract.ErrUnavailable), nil
}
