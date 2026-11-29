// Package contract defines the IM bot management, QR registration, and chat-to-agent bridge domain types and errors.
package contract

import (
	"context"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/infra/im"
	"github.com/chovy-ai/batonai/shared/errs"
)

// Business error codes allocated under prefix 213 (daemon/internal/modules/im/contract).
var (
	// ErrUnavailable reports that IM is disabled while managed sessions use queued dispatch.
	ErrUnavailable = errs.New(213011, "im_unavailable", "IM is temporarily unavailable")
	// ErrBotNotFound reports that the requested IM bot does not exist.
	ErrBotNotFound = errs.New(213001, "im_bot_not_found", "im bot not found")
	// ErrBotAgentConflict reports that another enabled bot already uses the same (agent_id, platform).
	ErrBotAgentConflict = errs.New(213002, "im_bot_agent_conflict", "an enabled bot already exists for this agent and platform")
	// ErrBotAppConflict reports that another enabled bot already uses the same (platform, app_key).
	ErrBotAppConflict = errs.New(213003, "im_bot_app_conflict", "an enabled bot already exists for this platform app")
	// ErrInvalidBotConfig rejects malformed names, platforms, credentials, directories, or trigger modes.
	ErrInvalidBotConfig = errs.New(213004, "im_invalid_bot_config", "invalid im bot configuration")
	// ErrBindingNotFound reports that the requested IM session binding does not exist.
	ErrBindingNotFound = errs.New(213005, "im_binding_not_found", "im binding not found")
	// ErrAgentUnavailable reports that the target agent does not exist or is archived.
	ErrAgentUnavailable = errs.New(213006, "im_agent_unavailable", "bound agent is missing or archived")
	// ErrRegistrationNotFound reports that the requested QR registration session does not exist.
	ErrRegistrationNotFound = errs.New(213007, "im_registration_not_found", "im registration session not found")
	// ErrRegistrationInProgress reports that an active registration already exists for the target agent and platform.
	ErrRegistrationInProgress = errs.New(213008, "im_registration_in_progress", "im registration is already in progress")
	// ErrQueueFull reports that a binding's FIFO pending message queue has reached capacity.
	ErrQueueFull = errs.New(213009, "im_queue_full", "im pending message queue is full")
	// ErrActionForbidden reports a card callback whose chat does not match the recorded interaction.
	ErrActionForbidden = errs.New(213010, "im_action_forbidden", "im card action does not match target chat")
)

// Stream topic and event names published after commit on stream.Hub.
const (
	TopicIM               = "im"
	EventBotUpdated       = "im_bot.updated"
	EventBotDeleted       = "im_bot.deleted"
	EventBotStatusUpdated = "im_bot.status_updated"
	EventBindingUpdated   = "im_binding.updated"
)

// Platform re-exports infra/im.Platform.
type Platform = im.Platform

// Platform constants.
const (
	PlatformFeishu   Platform = im.PlatformFeishu
	PlatformScripted Platform = im.PlatformScripted
)

// RuntimeStatus re-exports infra/im.RuntimeStatus.
type RuntimeStatus = im.RuntimeStatus

// Runtime status constants.
const (
	StatusStopped      RuntimeStatus = im.StatusStopped
	StatusConnecting   RuntimeStatus = im.StatusConnecting
	StatusConnected    RuntimeStatus = im.StatusConnected
	StatusReconnecting RuntimeStatus = im.StatusReconnecting
	StatusFailed       RuntimeStatus = im.StatusFailed
)

// Capabilities re-exports infra/im.Capabilities.
type Capabilities = im.Capabilities

// PlatformInfo re-exports infra/im.PlatformInfo.
type PlatformInfo = im.PlatformInfo

// ProbeResult re-exports infra/im.ProbeResult.
type ProbeResult = im.ProbeResult

// GroupTriggerMode controls when a bot responds inside group chats.
type GroupTriggerMode string

// Supported group trigger modes.
const (
	GroupTriggerMentionOnly GroupTriggerMode = "mention_only"
	GroupTriggerAll         GroupTriggerMode = "all"
)

// RegistrationStatus represents the lifecycle state of a QR onboarding session.
type RegistrationStatus string

// Supported QR registration states.
const (
	RegistrationPending   RegistrationStatus = "pending"
	RegistrationCompleted RegistrationStatus = "completed"
	RegistrationExpired   RegistrationStatus = "expired"
	RegistrationDenied    RegistrationStatus = "denied"
	RegistrationFailed    RegistrationStatus = "failed"
	RegistrationCancelled RegistrationStatus = "cancelled"
)

// CredentialsInput carries caller-supplied credentials for CreateBot, UpdateBot, or TestBot.
type CredentialsInput struct {
	AppID     string
	AppSecret string
	Region    string
	RawJSON   string
}

// CredentialsSummary is a dynamically masked credential overview safe for RPC responses and stream events.
type CredentialsSummary struct {
	AppID           string `json:"app_id"`
	AppSecretMasked string `json:"app_secret_masked"`
	Region          string `json:"region"`
}

// Bot is the public view of a configured IM bot enriched with live runtime status and masked credentials.
type Bot struct {
	ID                 string             `json:"bot_id"`
	Name               string             `json:"name"`
	Platform           Platform           `json:"platform"`
	AppKey             string             `json:"app_key"`
	BotExternalID      string             `json:"bot_external_id"`
	AgentID            string             `json:"agent_id"`
	DefaultCwd         string             `json:"default_cwd"`
	GroupTriggerMode   GroupTriggerMode   `json:"group_trigger_mode"`
	Enabled            bool               `json:"enabled"`
	RuntimeStatus      RuntimeStatus      `json:"runtime_status"`
	LastError          string             `json:"last_error"`
	ConnectedAt        *time.Time         `json:"connected_at,omitempty"`
	CredentialsSummary CredentialsSummary `json:"credentials_summary"`
	CreatedAt          time.Time          `json:"created_at"`
	UpdatedAt          time.Time          `json:"updated_at"`
}

// CreateBotInput creates a manually configured bot bound to an agent.
type CreateBotInput struct {
	Name             string
	Platform         Platform
	AgentID          string
	Credentials      CredentialsInput
	DefaultCwd       string
	GroupTriggerMode GroupTriggerMode
	Enabled          bool
}

// UpdateBotPatch updates editable fields on a bot. Nil fields are preserved; an empty AppSecret keeps the stored secret.
type UpdateBotPatch struct {
	Name             *string
	AgentID          *string
	Credentials      *CredentialsInput
	DefaultCwd       *string
	GroupTriggerMode *GroupTriggerMode
}

// TestBotInput validates either freshly provided credentials or an existing bot's stored credentials.
type TestBotInput struct {
	Platform    Platform
	Credentials *CredentialsInput
	BotID       string
}

// BeginRegistrationInput initiates an out-of-band QR registration flow (e.g. Feishu PersonalAgent).
type BeginRegistrationInput struct {
	Platform         Platform
	AgentID          string
	Name             string
	Region           string
	DefaultCwd       string
	GroupTriggerMode GroupTriggerMode
}

// RegistrationView reports the current status of a QR registration session.
type RegistrationView struct {
	RegistrationID      string             `json:"registration_id"`
	Platform            Platform           `json:"platform"`
	AgentID             string             `json:"agent_id"`
	Status              RegistrationStatus `json:"status"`
	VerificationURI     string             `json:"verification_uri"`
	ExpiresAt           time.Time          `json:"expires_at"`
	PollIntervalSeconds int32              `json:"poll_interval_seconds"`
	Bot                 *Bot               `json:"bot,omitempty"`
	ErrorReason         string             `json:"error_reason,omitempty"`
}

// Binding maps an external chat or topic thread on a bot to an agent session.
type Binding struct {
	ID             string     `json:"binding_id"`
	BotID          string     `json:"bot_id"`
	BindingKey     string     `json:"binding_key"`
	ChatType       string     `json:"chat_type"`
	ChatID         string     `json:"chat_id"`
	ThreadID       string     `json:"thread_id"`
	AgentID        string     `json:"agent_id"`
	AgentSessionID string     `json:"agent_session_id"`
	DeliveredSeq   int64      `json:"delivered_seq"`
	ArchivedAt     *time.Time `json:"archived_at,omitempty"`
	CreatedAt      time.Time  `json:"created_at"`
	UpdatedAt      time.Time  `json:"updated_at"`
}

// Service exposes bot lifecycle, QR registration, and session binding management.
type Service interface {
	ListPlatforms(ctx context.Context) []PlatformInfo
	BeginBotRegistration(ctx context.Context, in *BeginRegistrationInput) (RegistrationView, error)
	GetBotRegistration(ctx context.Context, registrationID string) (RegistrationView, error)
	CancelBotRegistration(ctx context.Context, registrationID string) error
	ListBots(ctx context.Context, agentID *string) ([]Bot, error)
	GetBot(ctx context.Context, botID string) (Bot, error)
	CreateBot(ctx context.Context, in *CreateBotInput) (Bot, error)
	UpdateBot(ctx context.Context, botID string, patch UpdateBotPatch) (Bot, error)
	DeleteBot(ctx context.Context, botID string) error
	SetBotEnabled(ctx context.Context, botID string, enabled bool) (Bot, error)
	TestBot(ctx context.Context, in TestBotInput) (ProbeResult, error)
	ListBindings(ctx context.Context, botID string, includeArchived bool) ([]Binding, error)
	ResetBinding(ctx context.Context, botID, bindingID string) error
}
