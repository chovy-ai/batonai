// Package imimpl implements the platform-neutral IM transport manager and adapters.
package imimpl

import (
	"context"

	"github.com/chovy-ai/batonai/daemon/internal/infra/im"
)

// Adapters maps supported platform identifiers to their concrete transport adapters.
type Adapters map[im.Platform]Adapter

// BotConnection represents one active bot transport managed by Manager.
type BotConnection interface {
	Run(ctx context.Context) error
	SendMessage(ctx context.Context, msg *im.OutboundMessage) (im.MessageReceipt, error)
	EditMessage(ctx context.Context, edit *im.OutboundEdit) error
	AddReaction(ctx context.Context, messageRef, emoji string) error
	DownloadMedia(ctx context.Context, media *im.MediaRef) (im.MediaStream, error)
	UploadMedia(ctx context.Context, req im.UploadMediaRequest) (string, error)
	Close(ctx context.Context) error
}

// RegistrationSession owns the upstream device-flow polling loop for one QR registration.
type RegistrationSession interface {
	Ticket() im.RegistrationTicket
	Poll(ctx context.Context, sink im.RegistrationSink)
}

// Adapter implements platform-specific probing, transport connections, and QR registration.
type Adapter interface {
	Info() im.PlatformInfo
	TestBot(ctx context.Context, cfg im.BotConfig) (im.ProbeResult, error)
	OpenBot(cfg im.BotConfig, sink im.BotSink) (BotConnection, error)
	BeginRegistration(ctx context.Context, req im.BeginRegistrationRequest) (RegistrationSession, error)
}
