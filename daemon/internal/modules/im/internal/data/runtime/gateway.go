// Package runtime adapts infra/im, infra/credential, infra/asyncjobqueue, and infra/stream for modules/im.
package runtime

import (
	"context"
	"fmt"

	"github.com/chovy-ai/batonai/daemon/internal/infra/im"
	"github.com/chovy-ai/batonai/daemon/internal/modules/im/contract"
	bizbot "github.com/chovy-ai/batonai/daemon/internal/modules/im/internal/biz/bot"
	bizbridge "github.com/chovy-ai/batonai/daemon/internal/modules/im/internal/biz/bridge"
)

// BotSinkBridge routes infra/im.BotSink callbacks to biz/bot and biz/bridge.
type BotSinkBridge struct {
	onStatus  func(context.Context, *bizbot.RuntimeStatusSnapshot)
	onMessage func(context.Context, *bizbridge.InboundMessage) error
	onAction  func(context.Context, *bizbridge.InboundAction) (bizbridge.ActionAck, error)
}

var _ im.BotSink = (*BotSinkBridge)(nil)

// NewBotSinkBridge constructs a BotSinkBridge.
func NewBotSinkBridge(
	onStatus func(context.Context, *bizbot.RuntimeStatusSnapshot),
	onMessage func(context.Context, *bizbridge.InboundMessage) error,
	onAction func(context.Context, *bizbridge.InboundAction) (bizbridge.ActionAck, error),
) *BotSinkBridge {
	return &BotSinkBridge{onStatus: onStatus, onMessage: onMessage, onAction: onAction}
}

// OnStatus forwards bot connection status changes to biz/bot.
func (s *BotSinkBridge) OnStatus(ctx context.Context, st *im.BotStatus) {
	if s.onStatus == nil {
		return
	}
	s.onStatus(ctx, &bizbot.RuntimeStatusSnapshot{
		BotID:         st.BotID,
		Status:        st.Status,
		LastError:     st.LastError,
		ConnectedAt:   st.ConnectedAt,
		BotExternalID: st.BotExternalID,
		UpdatedAt:     st.UpdatedAt,
	})
}

// OnInboundMessage converts an infra/im message into biz/bridge.InboundMessage.
func (s *BotSinkBridge) OnInboundMessage(ctx context.Context, msg *im.InboundMessage) error {
	if s.onMessage == nil {
		return nil
	}
	media := make([]bizbridge.MediaRef, 0, len(msg.Media))
	for _, m := range msg.Media {
		media = append(media, bizbridge.MediaRef{
			Kind:       bizbridge.MediaKind(m.Kind),
			MessageRef: m.MessageRef,
			ResourceID: m.ResourceID,
			FileName:   m.FileName,
			MimeType:   m.MimeType,
		})
	}
	return s.onMessage(ctx, &bizbridge.InboundMessage{
		BotID:             msg.BotID,
		ExternalEventID:   msg.ExternalEventID,
		ExternalMessageID: msg.ExternalMessageID,
		ChatType:          bizbridge.ChatType(msg.ChatType),
		ChatID:            msg.ChatID,
		ThreadID:          msg.ThreadID,
		RootMessageID:     msg.RootMessageID,
		ParentMessageID:   msg.ParentMessageID,
		SenderID:          msg.SenderID,
		SenderName:        msg.SenderName,
		Text:              msg.Text,
		MentionedBot:      msg.MentionedBot,
		Media:             media,
		ReceivedAt:        msg.ReceivedAt,
	})
}

// OnInboundAction converts an infra/im card action and maps the ActionAck back to infra/im.
func (s *BotSinkBridge) OnInboundAction(ctx context.Context, action *im.InboundAction) (im.ActionAck, error) {
	if s.onAction == nil {
		return im.ActionAck{}, nil
	}
	ack, err := s.onAction(ctx, &bizbridge.InboundAction{
		BotID:           action.BotID,
		ExternalEventID: action.ExternalEventID,
		InteractionID:   action.InteractionID,
		ActionValue:     action.ActionValue,
		ChatID:          action.ChatID,
		MessageRef:      action.MessageRef,
		SenderID:        action.SenderID,
		ReceivedAt:      action.ReceivedAt,
	})
	if err != nil {
		return toInfraActionAck(ack), err
	}
	return toInfraActionAck(ack), nil
}

type regSinkAdapter struct {
	onDone func(context.Context, *bizbot.RegistrationResult)
	onFail func(context.Context, string, error)
}

func (a *regSinkAdapter) OnCompleted(ctx context.Context, res *im.RegistrationResult) {
	if a.onDone == nil {
		return
	}
	a.onDone(ctx, &bizbot.RegistrationResult{
		Platform:        res.Platform,
		AppKey:          res.AppKey,
		BotExternalID:   res.BotExternalID,
		BotDisplayName:  res.BotDisplayName,
		Region:          res.Region,
		CredentialsJSON: res.CredentialsJSON,
		InstallerOpenID: res.InstallerOpenID,
	})
}

func (a *regSinkAdapter) OnFailed(ctx context.Context, reason string, err error) {
	if a.onFail != nil {
		a.onFail(ctx, reason, err)
	}
}

// Gateway adapts infra/im.Runtime for both biz/bot and biz/bridge.
type Gateway struct {
	rt   im.Runtime
	sink im.BotSink
}

var (
	_ bizbot.RuntimeGateway    = (*Gateway)(nil)
	_ bizbridge.RuntimeGateway = (*Gateway)(nil)
)

// NewGateway constructs a Gateway backed by infra/im.Runtime.
func NewGateway(rt im.Runtime) *Gateway {
	return &Gateway{rt: rt}
}

// SetSink attaches the BotSinkBridge once bot Manager and Bridge are constructed.
func (g *Gateway) SetSink(sink im.BotSink) {
	g.sink = sink
}

// ListPlatforms returns all registered platform capability matrices.
func (g *Gateway) ListPlatforms() []contract.PlatformInfo {
	return g.rt.Platforms()
}

// Capabilities looks up one platform's capability matrix.
func (g *Gateway) Capabilities(platform contract.Platform) (contract.Capabilities, bool) {
	return g.rt.Capabilities(platform)
}

// StartBot starts an IM bot connection.
func (g *Gateway) StartBot(ctx context.Context, cfg *bizbot.RuntimeBotConfig) error {
	if err := g.rt.StartBot(ctx, toInfraBotConfig(cfg), g.sink); err != nil {
		return fmt.Errorf("infra start im bot: %w", err)
	}
	return nil
}

// ReloadBot restarts a bot connection with updated credentials.
func (g *Gateway) ReloadBot(ctx context.Context, cfg *bizbot.RuntimeBotConfig) error {
	if err := g.rt.ReloadBot(ctx, toInfraBotConfig(cfg), g.sink); err != nil {
		return fmt.Errorf("infra reload im bot: %w", err)
	}
	return nil
}

// StopBot disconnects a running bot.
func (g *Gateway) StopBot(ctx context.Context, botID string) error {
	if err := g.rt.StopBot(ctx, botID); err != nil {
		return fmt.Errorf("infra stop im bot: %w", err)
	}
	return nil
}

// TestBot validates platform credentials.
func (g *Gateway) TestBot(ctx context.Context, cfg *bizbot.RuntimeBotConfig) (contract.ProbeResult, error) {
	res, err := g.rt.TestBot(ctx, toInfraBotConfig(cfg))
	if err != nil {
		return contract.ProbeResult{}, fmt.Errorf("infra test im bot: %w", err)
	}
	return res, nil
}

// BeginRegistration initiates QR onboarding on infra/im.
func (g *Gateway) BeginRegistration(
	ctx context.Context,
	req bizbot.RegistrationBeginRequest,
	onDone func(context.Context, *bizbot.RegistrationResult),
	onFail func(context.Context, string, error),
) (bizbot.RegistrationTicket, error) {
	ticket, err := g.rt.BeginRegistration(ctx, im.BeginRegistrationRequest{
		RegistrationID: req.RegistrationID,
		Platform:       req.Platform,
		Region:         req.Region,
		BotName:        req.BotName,
	}, &regSinkAdapter{onDone: onDone, onFail: onFail})
	if err != nil {
		return bizbot.RegistrationTicket{}, fmt.Errorf("infra begin im registration: %w", err)
	}
	return bizbot.RegistrationTicket{
		RegistrationID:      ticket.RegistrationID,
		VerificationURI:     ticket.VerificationURI,
		ExpiresAt:           ticket.ExpiresAt,
		PollIntervalSeconds: ticket.PollIntervalSeconds,
	}, nil
}

// CancelRegistration stops an in-flight QR registration.
func (g *Gateway) CancelRegistration(registrationID string) {
	g.rt.CancelRegistration(registrationID)
}

// SendMessage sends an outbound message or interactive card through infra/im.
func (g *Gateway) SendMessage(ctx context.Context, botID string, msg *bizbridge.OutboundMessage) (string, error) {
	receipt, err := g.rt.SendMessage(ctx, botID, &im.OutboundMessage{
		ChatID:            msg.ChatID,
		ReplyToMessageRef: msg.ReplyToMessageRef,
		InThread:          msg.InThread,
		MentionSenderID:   msg.MentionSenderID,
		Kind:              im.MessageKind(msg.Kind),
		Title:             msg.Title,
		Text:              msg.Text,
		Footer:            msg.Footer,
		Interaction:       toInfraInteractionView(msg.Interaction),
	})
	if err != nil {
		return "", fmt.Errorf("infra send im message: %w", err)
	}
	return receipt.MessageRef, nil
}

// EditMessage updates an interactive card in place through infra/im.
func (g *Gateway) EditMessage(ctx context.Context, botID string, edit *bizbridge.OutboundEdit) error {
	if err := g.rt.EditMessage(ctx, botID, &im.OutboundEdit{
		MessageRef:      edit.MessageRef,
		MentionSenderID: edit.MentionSenderID,
		Kind:            im.MessageKind(edit.Kind),
		Title:           edit.Title,
		Text:            edit.Text,
		Footer:          edit.Footer,
		Interaction:     toInfraInteractionView(edit.Interaction),
	}); err != nil {
		return fmt.Errorf("infra edit im message: %w", err)
	}
	return nil
}

// AddReaction adds an emoji reaction through infra/im.
func (g *Gateway) AddReaction(ctx context.Context, botID, messageRef, emoji string) error {
	if err := g.rt.AddReaction(ctx, botID, messageRef, emoji); err != nil {
		return fmt.Errorf("infra add im reaction: %w", err)
	}
	return nil
}

// DownloadMedia downloads an inbound attachment stream through infra/im.
func (g *Gateway) DownloadMedia(ctx context.Context, botID string, media *bizbridge.MediaRef) (bizbridge.MediaStream, error) {
	stream, err := g.rt.DownloadMedia(ctx, botID, &im.MediaRef{
		Kind:       im.MediaKind(media.Kind),
		MessageRef: media.MessageRef,
		ResourceID: media.ResourceID,
		FileName:   media.FileName,
		MimeType:   media.MimeType,
	})
	if err != nil {
		return bizbridge.MediaStream{}, fmt.Errorf("infra download im media: %w", err)
	}
	return bizbridge.MediaStream{
		Body:     stream.Body,
		FileName: stream.FileName,
		MimeType: stream.MimeType,
	}, nil
}

func toInfraBotConfig(cfg *bizbot.RuntimeBotConfig) im.BotConfig {
	return im.BotConfig{
		BotID:           cfg.BotID,
		Platform:        cfg.Platform,
		BotExternalID:   cfg.BotExternalID,
		CredentialsJSON: cfg.CredentialsJSON,
	}
}

func toInfraActionAck(ack bizbridge.ActionAck) im.ActionAck {
	return im.ActionAck{
		Toast:       ack.Toast,
		ToastType:   ack.ToastType,
		UpdatedCard: toInfraInteractionView(ack.UpdatedCard),
	}
}

func toInfraInteractionView(view *bizbridge.InteractionCardView) *im.InteractionCardView {
	if view == nil {
		return nil
	}
	opts := make([]im.InteractionOptionView, 0, len(view.Options))
	for _, o := range view.Options {
		opts = append(opts, im.InteractionOptionView{
			Label:       o.Label,
			Value:       o.Value,
			Style:       o.Style,
			Description: o.Description,
		})
	}
	return &im.InteractionCardView{
		InteractionID: view.InteractionID,
		Title:         view.Title,
		Summary:       view.Summary,
		StatusNote:    view.StatusNote,
		Resolved:      view.Resolved,
		Options:       opts,
	}
}
