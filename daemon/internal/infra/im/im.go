// Package im defines the platform-neutral transport and registration contract for IM bots.
package im

import (
	"context"
	"io"
	"time"

	"github.com/chovy-ai/batonai/shared/errs"
)

// Platform identifies a supported external IM platform.
type Platform string

// Supported IM platforms.
const (
	PlatformFeishu   Platform = "feishu"
	PlatformScripted Platform = "scripted" // dev builds only
)

// RuntimeStatus describes the live connection state of a bot transport.
type RuntimeStatus string

// Bot runtime statuses.
const (
	StatusStopped      RuntimeStatus = "stopped"
	StatusConnecting   RuntimeStatus = "connecting"
	StatusConnected    RuntimeStatus = "connected"
	StatusReconnecting RuntimeStatus = "reconnecting"
	StatusFailed       RuntimeStatus = "failed"
)

// ChatType classifies an external chat conversation.
type ChatType string

// Chat types aligned with Feishu native values.
const (
	ChatTypeP2P   ChatType = "p2p"
	ChatTypeGroup ChatType = "group"
)

// MessageKind selects how an outbound message is rendered on the platform.
type MessageKind string

// Outbound message rendering kinds.
const (
	MessageKindMarkdownCard    MessageKind = "markdown_card"
	MessageKindInteractionCard MessageKind = "interaction_card"
	MessageKindPlainText       MessageKind = "plain_text"
)

// MediaKind classifies a media resource on an external platform.
type MediaKind string

// Supported media kinds.
const (
	MediaKindImage MediaKind = "image"
	MediaKindFile  MediaKind = "file"
)

var (
	// ErrPlatformUnsupported reports an unrecognized or unavailable IM platform.
	ErrPlatformUnsupported = errs.New(212001, "im_platform_unsupported", "im platform is not supported")
	// ErrBotNotRunning reports an outbound call for a bot that is not running.
	ErrBotNotRunning = errs.New(212002, "im_bot_not_running", "im bot is not running")
	// ErrCredentialsInvalid reports invalid credentials or a bot without robot capability enabled.
	ErrCredentialsInvalid = errs.New(212003, "im_credentials_invalid", "im bot credentials are invalid")
	// ErrConnectionFailed reports a failure while establishing or maintaining the IM transport.
	ErrConnectionFailed = errs.New(212004, "im_connection_failed", "im bot connection failed")
	// ErrRateLimited reports a platform rate limit response (HTTP 429).
	ErrRateLimited = errs.New(212005, "im_rate_limited", "im platform rate limit reached")
	// ErrSendFailed reports an outbound message or edit failure.
	ErrSendFailed = errs.New(212006, "im_send_failed", "im message send failed")
	// ErrMediaDownloadFailed reports a failure downloading inbound IM media.
	ErrMediaDownloadFailed = errs.New(212007, "im_media_download_failed", "im media download failed")
	// ErrMediaUploadFailed reports a failure uploading outbound IM media.
	ErrMediaUploadFailed = errs.New(212008, "im_media_upload_failed", "im media upload failed")
	// ErrMessageTooLarge reports an outbound payload exceeding the platform limit.
	ErrMessageTooLarge = errs.New(212009, "im_message_too_large", "im message exceeds platform limit")
	// ErrRegistrationUpstream reports an upstream failure during QR bot registration.
	ErrRegistrationUpstream = errs.New(212010, "im_registration_upstream_failed", "im bot registration upstream failed")
)

// Capabilities describes what features an IM platform adapter supports.
type Capabilities struct {
	SupportsQRRegister  bool
	SupportsThread      bool
	SupportsEdit        bool
	SupportsInteractive bool
	SupportsReaction    bool
	MaxMessageChars     int
	EditMinIntervalMS   int64
}

// PlatformInfo describes an available IM platform for callers and UI discovery.
type PlatformInfo struct {
	Platform     Platform
	DisplayName  string
	Capabilities Capabilities
}

// BotConfig carries decrypted runtime credentials and identity for one bot connection.
type BotConfig struct {
	BotID           string
	Platform        Platform
	CredentialsJSON []byte
	BotExternalID   string
}

// BotStatus is a live transport status projection reported by a running bot.
type BotStatus struct {
	BotID         string
	Status        RuntimeStatus
	LastError     string
	BotExternalID string
	ConnectedAt   *time.Time
	UpdatedAt     time.Time
}

// ProbeResult is returned after verifying bot credentials against the platform.
type ProbeResult struct {
	BotExternalID  string
	BotDisplayName string
	AppKey         string
}

// MediaRef identifies an inbound attachment that can be downloaded asynchronously.
type MediaRef struct {
	Kind       MediaKind
	MessageRef string
	ResourceID string
	FileName   string
	MimeType   string
}

// MediaStream is an opened inbound media stream. The caller must close Body.
type MediaStream struct {
	Body     io.ReadCloser
	FileName string
	MimeType string
	Size     int64
}

// UploadMediaRequest describes a local stream to upload to the external platform.
type UploadMediaRequest struct {
	Kind     MediaKind
	FileName string
	MimeType string
	Body     io.Reader
}

// InboundMessage is a normalized inbound message delivered by a platform adapter.
type InboundMessage struct {
	BotID             string
	ExternalEventID   string
	ExternalMessageID string
	ChatType          ChatType
	ChatID            string
	ThreadID          string
	RootMessageID     string
	ParentMessageID   string
	SenderID          string
	SenderName        string
	Text              string
	MentionedBot      bool
	Media             []MediaRef
	ReceivedAt        time.Time
}

// InboundAction is a normalized interactive button click from an external platform.
type InboundAction struct {
	BotID           string
	ExternalEventID string
	InteractionID   string
	ActionValue     string
	ChatID          string
	MessageRef      string
	SenderID        string
	SenderName      string
	ReceivedAt      time.Time
}

// ActionAck is the immediate response returned to the platform within its callback budget.
type ActionAck struct {
	Toast       string
	ToastType   string // info | success | warning | error
	UpdatedCard *InteractionCardView
}

// InteractionOptionView describes one selectable button in an interaction card.
type InteractionOptionView struct {
	Label       string
	Value       string
	Style       string // primary | danger | default
	Description string
}

// InteractionCardView describes an approval or question card rendered on the external platform.
type InteractionCardView struct {
	InteractionID string
	Title         string
	Summary       string
	StatusNote    string
	Resolved      bool
	Options       []InteractionOptionView
}

// OutboundMessage describes a new message or card to send to an external chat.
type OutboundMessage struct {
	ChatID            string
	ChatType          ChatType
	Kind              MessageKind
	Title             string
	Text              string
	Footer            string
	ReplyToMessageRef string
	InThread          bool
	MentionSenderID   string
	Interaction       *InteractionCardView
	ImageKeys         []string
}

// OutboundEdit describes an in-place update to an existing platform message or card.
type OutboundEdit struct {
	MessageRef      string
	Kind            MessageKind
	Title           string
	Text            string
	Footer          string
	MentionSenderID string
	Interaction     *InteractionCardView
	ImageKeys       []string
}

// MessageReceipt identifies a message created on the external platform.
type MessageReceipt struct {
	MessageRef string
}

// BeginRegistrationRequest starts a QR device-flow bot registration session.
type BeginRegistrationRequest struct {
	RegistrationID string
	Platform       Platform
	Region         string
	BotName        string
}

// RegistrationTicket is returned immediately after initiating QR registration.
type RegistrationTicket struct {
	RegistrationID      string
	VerificationURI     string
	ExpiresAt           time.Time
	PollIntervalSeconds int32
}

// RegistrationResult carries credentials obtained from a completed QR registration.
type RegistrationResult struct {
	Platform        Platform
	AppKey          string
	BotExternalID   string
	BotDisplayName  string
	Region          string
	CredentialsJSON []byte
	InstallerOpenID string
}

// BotSink receives status updates and inbound events for one bot connection (§9.3.6).
//
//go:generate go tool mockgen -destination=imtest/mock.go -package=imtest github.com/chovy-ai/batonai/daemon/internal/infra/im Runtime,BotSink,RegistrationSink
type BotSink interface {
	OnStatus(ctx context.Context, status *BotStatus)
	OnInboundMessage(ctx context.Context, msg *InboundMessage) error
	OnInboundAction(ctx context.Context, action *InboundAction) (ActionAck, error)
}

// RegistrationSink receives the terminal outcome of one QR registration session (§9.3.6).
type RegistrationSink interface {
	OnCompleted(ctx context.Context, res *RegistrationResult)
	OnFailed(ctx context.Context, reason string, err error)
}

// Runtime owns external IM transport connections and background QR registration pollers.
// All external network operations reject invocation inside an active SQLite write transaction.
type Runtime interface {
	Platforms() []PlatformInfo
	Capabilities(platform Platform) (Capabilities, bool)

	BeginRegistration(ctx context.Context, req BeginRegistrationRequest, sink RegistrationSink) (RegistrationTicket, error)
	CancelRegistration(registrationID string)

	StartBot(ctx context.Context, cfg BotConfig, sink BotSink) error
	ReloadBot(ctx context.Context, cfg BotConfig, sink BotSink) error
	StopBot(ctx context.Context, botID string) error
	TestBot(ctx context.Context, cfg BotConfig) (ProbeResult, error)
	Status(botID string) BotStatus

	SendMessage(ctx context.Context, botID string, msg *OutboundMessage) (MessageReceipt, error)
	EditMessage(ctx context.Context, botID string, edit *OutboundEdit) error
	AddReaction(ctx context.Context, botID string, messageRef, emoji string) error
	DownloadMedia(ctx context.Context, botID string, media *MediaRef) (MediaStream, error)
	UploadMedia(ctx context.Context, botID string, req UploadMediaRequest) (string, error)
}
