// Package service exposes Connect RPC handlers for modules/im.
package service

import (
	"context"
	"net/http"
	"time"

	"connectrpc.com/connect"
	"google.golang.org/protobuf/types/known/timestamppb"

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
	caps := s.svc.ListPlatforms(ctx)
	items := make([]*v1.ImPlatformCapabilities, 0, len(caps))
	for i := range caps {
		items = append(items, capabilitiesView(&caps[i]))
	}
	return reply.Of(ctx, &v1.ListPlatformsResponse{Data: &v1.ListPlatformsData{Platforms: items}}, nil), nil
}

// BeginBotRegistration initiates a QR onboarding session.
func (s *IMService) BeginBotRegistration(ctx context.Context, req *connect.Request[v1.BeginBotRegistrationRequest]) (*connect.Response[v1.BeginBotRegistrationResponse], error) {
	msg := req.Msg
	reg, err := s.svc.BeginBotRegistration(ctx, &contract.BeginRegistrationInput{
		Platform:         contract.Platform(msg.GetPlatform()),
		AgentID:          msg.GetAgentId(),
		Name:             msg.GetName(),
		Region:           msg.GetRegion(),
		DefaultCwd:       msg.GetDefaultCwd(),
		GroupTriggerMode: contract.GroupTriggerMode(msg.GetGroupTriggerMode()),
	})
	return reply.Of(ctx, &v1.BeginBotRegistrationResponse{Data: &v1.BeginBotRegistrationData{Registration: registrationView(&reg)}}, err), nil
}

// GetBotRegistration fetches the latest state of a QR onboarding session.
func (s *IMService) GetBotRegistration(ctx context.Context, req *connect.Request[v1.GetBotRegistrationRequest]) (*connect.Response[v1.GetBotRegistrationResponse], error) {
	reg, err := s.svc.GetBotRegistration(ctx, req.Msg.GetRegistrationId())
	return reply.Of(ctx, &v1.GetBotRegistrationResponse{Data: &v1.GetBotRegistrationData{Registration: registrationView(&reg)}}, err), nil
}

// CancelBotRegistration cancels an active QR onboarding session.
func (s *IMService) CancelBotRegistration(ctx context.Context, req *connect.Request[v1.CancelBotRegistrationRequest]) (*connect.Response[v1.CancelBotRegistrationResponse], error) {
	err := s.svc.CancelBotRegistration(ctx, req.Msg.GetRegistrationId())
	return reply.Of(ctx, &v1.CancelBotRegistrationResponse{Data: &v1.CancelBotRegistrationData{}}, err), nil
}

// ListBots returns all bots or bots for a specific agent.
func (s *IMService) ListBots(ctx context.Context, req *connect.Request[v1.ListBotsRequest]) (*connect.Response[v1.ListBotsResponse], error) {
	bots, err := s.svc.ListBots(ctx, req.Msg.AgentId)
	items := make([]*v1.ImBot, 0, len(bots))
	for i := range bots {
		items = append(items, botView(&bots[i]))
	}
	return reply.Of(ctx, &v1.ListBotsResponse{Data: &v1.ListBotsData{Bots: items}}, err), nil
}

// GetBot returns one bot by ID.
func (s *IMService) GetBot(ctx context.Context, req *connect.Request[v1.GetBotRequest]) (*connect.Response[v1.GetBotResponse], error) {
	item, err := s.svc.GetBot(ctx, req.Msg.GetBotId())
	return reply.Of(ctx, &v1.GetBotResponse{Data: &v1.GetBotData{Bot: botView(&item)}}, err), nil
}

// CreateBot creates a manually configured bot.
func (s *IMService) CreateBot(ctx context.Context, req *connect.Request[v1.CreateBotRequest]) (*connect.Response[v1.CreateBotResponse], error) {
	msg := req.Msg
	item, err := s.svc.CreateBot(ctx, &contract.CreateBotInput{
		Name:             msg.GetName(),
		Platform:         contract.Platform(msg.GetPlatform()),
		AgentID:          msg.GetAgentId(),
		Credentials:      credentialsInput(msg.GetCredentials()),
		DefaultCwd:       msg.GetDefaultCwd(),
		GroupTriggerMode: contract.GroupTriggerMode(msg.GetGroupTriggerMode()),
		Enabled:          msg.GetEnabled(),
	})
	return reply.Of(ctx, &v1.CreateBotResponse{Data: &v1.CreateBotData{Bot: botView(&item)}}, err), nil
}

// UpdateBot updates editable fields on an existing bot.
func (s *IMService) UpdateBot(ctx context.Context, req *connect.Request[v1.UpdateBotRequest]) (*connect.Response[v1.UpdateBotResponse], error) {
	msg := req.Msg
	patch := contract.UpdateBotPatch{
		Name:       msg.Name,
		AgentID:    msg.AgentId,
		DefaultCwd: msg.DefaultCwd,
	}
	if msg.GroupTriggerMode != nil {
		m := contract.GroupTriggerMode(msg.GetGroupTriggerMode())
		patch.GroupTriggerMode = &m
	}
	if creds := msg.GetCredentials(); creds != nil {
		c := credentialsInput(creds)
		patch.Credentials = &c
	}
	item, err := s.svc.UpdateBot(ctx, msg.GetBotId(), patch)
	return reply.Of(ctx, &v1.UpdateBotResponse{Data: &v1.UpdateBotData{Bot: botView(&item)}}, err), nil
}

// DeleteBot deletes an IM bot.
func (s *IMService) DeleteBot(ctx context.Context, req *connect.Request[v1.DeleteBotRequest]) (*connect.Response[v1.DeleteBotResponse], error) {
	err := s.svc.DeleteBot(ctx, req.Msg.GetBotId())
	return reply.Of(ctx, &v1.DeleteBotResponse{Data: &v1.DeleteBotData{}}, err), nil
}

// SetBotEnabled enables or disables an IM bot.
func (s *IMService) SetBotEnabled(ctx context.Context, req *connect.Request[v1.SetBotEnabledRequest]) (*connect.Response[v1.SetBotEnabledResponse], error) {
	item, err := s.svc.SetBotEnabled(ctx, req.Msg.GetBotId(), req.Msg.GetEnabled())
	return reply.Of(ctx, &v1.SetBotEnabledResponse{Data: &v1.SetBotEnabledData{Bot: botView(&item)}}, err), nil
}

// TestBot probes platform credentials before or after creating a bot.
func (s *IMService) TestBot(ctx context.Context, req *connect.Request[v1.TestBotRequest]) (*connect.Response[v1.TestBotResponse], error) {
	msg := req.Msg
	in := contract.TestBotInput{
		Platform: contract.Platform(msg.GetPlatform()),
		BotID:    msg.GetBotId(),
	}
	if creds := msg.GetCredentials(); creds != nil {
		c := credentialsInput(creds)
		in.Credentials = &c
	}
	probe, err := s.svc.TestBot(ctx, in)
	return reply.Of(ctx, &v1.TestBotResponse{Data: &v1.TestBotData{
		BotExternalId:  probe.BotExternalID,
		BotDisplayName: probe.BotDisplayName,
	}}, err), nil
}

// ListBindings lists session bindings belonging to a bot.
func (s *IMService) ListBindings(ctx context.Context, req *connect.Request[v1.ListBindingsRequest]) (*connect.Response[v1.ListBindingsResponse], error) {
	list, err := s.svc.ListBindings(ctx, req.Msg.GetBotId(), req.Msg.GetIncludeArchived())
	items := make([]*v1.ImBinding, 0, len(list))
	for i := range list {
		items = append(items, bindingView(&list[i]))
	}
	return reply.Of(ctx, &v1.ListBindingsResponse{Data: &v1.ListBindingsData{Bindings: items}}, err), nil
}

// ResetBinding archives a binding so the next message starts a fresh session.
func (s *IMService) ResetBinding(ctx context.Context, req *connect.Request[v1.ResetBindingRequest]) (*connect.Response[v1.ResetBindingResponse], error) {
	err := s.svc.ResetBinding(ctx, req.Msg.GetBotId(), req.Msg.GetBindingId())
	return reply.Of(ctx, &v1.ResetBindingResponse{Data: &v1.ResetBindingData{}}, err), nil
}

func credentialsInput(in *v1.ImCredentialsInput) contract.CredentialsInput {
	if in == nil {
		return contract.CredentialsInput{}
	}
	return contract.CredentialsInput{
		AppID:     in.GetAppId(),
		AppSecret: in.GetAppSecret(),
		Region:    in.GetRegion(),
		RawJSON:   in.GetRawJson(),
	}
}

func capabilitiesView(info *contract.PlatformInfo) *v1.ImPlatformCapabilities {
	c := info.Capabilities
	return &v1.ImPlatformCapabilities{
		Platform:                string(info.Platform),
		SupportsMarkdownCard:    c.SupportsInteractive,
		SupportsMessageEdit:     c.SupportsEdit,
		EditMinIntervalMs:       clampInt32(c.EditMinIntervalMS),
		MaxMessageChars:         clampInt32(int64(c.MaxMessageChars)),
		SupportsInteractionCard: c.SupportsInteractive,
		SupportsReactions:       c.SupportsReaction,
		SupportsThreads:         c.SupportsThread,
		SupportsMediaDownload:   true,
		SupportsMediaUpload:     true,
		SupportsQrRegistration:  c.SupportsQRRegister,
	}
}

func clampInt32(v int64) int32 {
	const maxI32 = int64(^uint32(0) >> 1)
	if v > maxI32 {
		return int32(maxI32)
	}
	if v < 0 {
		return 0
	}
	return int32(v)
}

func botView(b *contract.Bot) *v1.ImBot {
	if b == nil {
		return nil
	}
	return &v1.ImBot{
		BotId:            b.ID,
		Name:             b.Name,
		Platform:         string(b.Platform),
		AppKey:           b.AppKey,
		BotExternalId:    b.BotExternalID,
		AgentId:          b.AgentID,
		DefaultCwd:       b.DefaultCwd,
		GroupTriggerMode: string(b.GroupTriggerMode),
		Enabled:          b.Enabled,
		RuntimeStatus:    string(b.RuntimeStatus),
		LastError:        b.LastError,
		ConnectedAt:      timestampPtr(b.ConnectedAt),
		CredentialsSummary: &v1.ImCredentialsSummary{
			AppId:           b.CredentialsSummary.AppID,
			AppSecretMasked: b.CredentialsSummary.AppSecretMasked,
			Region:          b.CredentialsSummary.Region,
		},
		CreatedAt: timestampVal(b.CreatedAt),
		UpdatedAt: timestampVal(b.UpdatedAt),
	}
}

func bindingView(b *contract.Binding) *v1.ImBinding {
	return &v1.ImBinding{
		BindingId:      b.ID,
		BotId:          b.BotID,
		BindingKey:     b.BindingKey,
		ChatType:       b.ChatType,
		ChatId:         b.ChatID,
		ThreadId:       b.ThreadID,
		AgentId:        b.AgentID,
		AgentSessionId: b.AgentSessionID,
		DeliveredSeq:   b.DeliveredSeq,
		ArchivedAt:     timestampPtr(b.ArchivedAt),
		CreatedAt:      timestampVal(b.CreatedAt),
		UpdatedAt:      timestampVal(b.UpdatedAt),
	}
}

func registrationView(r *contract.RegistrationView) *v1.ImBotRegistration {
	return &v1.ImBotRegistration{
		RegistrationId:      r.RegistrationID,
		Platform:            string(r.Platform),
		AgentId:             r.AgentID,
		Status:              string(r.Status),
		VerificationUri:     r.VerificationURI,
		ExpiresAt:           timestampVal(r.ExpiresAt),
		PollIntervalSeconds: r.PollIntervalSeconds,
		Bot:                 botView(r.Bot),
		ErrorReason:         r.ErrorReason,
	}
}

func timestampVal(t time.Time) *timestamppb.Timestamp {
	if t.IsZero() {
		return nil
	}
	return timestamppb.New(t)
}

func timestampPtr(t *time.Time) *timestamppb.Timestamp {
	if t == nil || t.IsZero() {
		return nil
	}
	return timestamppb.New(*t)
}
