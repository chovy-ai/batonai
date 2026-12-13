// Package bridge implements bidirectional routing between external IM chats and managed agent sessions.
package bridge

import (
	"context"
	"encoding/json"
	"io"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/modules/im/contract"
	bizbot "github.com/chovy-ai/batonai/daemon/internal/modules/im/internal/biz/bot"
)

const (
	// MaxPendingPerBinding caps the per-binding FIFO queue while a session is busy.
	MaxPendingPerBinding = 20
	// StaleClaimTTL allows taking over an uncompleted dedup claim after a daemon crash.
	StaleClaimTTL = 5 * time.Minute
	// DedupRetention bounds how long im_inbound_dedup rows are kept.
	DedupRetention = 7 * 24 * time.Hour
	// MaxInboundMediaBytes caps a single inbound attachment download (25 MiB).
	MaxInboundMediaBytes = 25 * 1024 * 1024
	// DefaultMaxMessageChars is the fallback per-card character limit when a platform reports 0.
	DefaultMaxMessageChars = 8000
	// DefaultEditMinInterval is the fallback streaming PATCH throttle interval.
	DefaultEditMinInterval = time.Second
)

// ChatType distinguishes direct messages from group chats.
type ChatType string

// Supported chat types.
const (
	ChatTypeP2P   ChatType = "p2p"
	ChatTypeGroup ChatType = "group"
)

// MessageKind identifies outbound card/message rendering modes.
type MessageKind string

// Supported outbound message rendering kinds.
const (
	MessageKindPlainText       MessageKind = "plain_text"
	MessageKindMarkdownCard    MessageKind = "markdown_card"
	MessageKindInteractionCard MessageKind = "interaction_card"
)

// MediaKind classifies attachments.
type MediaKind string

// Supported media attachment kinds.
const (
	MediaKindImage MediaKind = "image"
	MediaKindFile  MediaKind = "file"
)

// MediaRef points to an inbound attachment waiting for download.
type MediaRef struct {
	Kind       MediaKind
	MessageRef string
	ResourceID string
	FileName   string
	MimeType   string
}

// MediaStream is a downloaded media stream returned by RuntimeGateway.
type MediaStream struct {
	Body     io.ReadCloser
	FileName string
	MimeType string
}

// InboundMessage is a normalized external IM message handed from infra/im.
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

// InboundAction is a card button click callback from infra/im.
type InboundAction struct {
	BotID           string
	ExternalEventID string
	InteractionID   string
	ActionValue     string
	ChatID          string
	MessageRef      string
	SenderID        string
	ReceivedAt      time.Time
}

// InteractionOptionView renders one button on an interaction card.
type InteractionOptionView struct {
	Label       string
	Value       string
	Style       string
	Description string
}

// InteractionCardView renders an approval or question card.
type InteractionCardView struct {
	InteractionID string
	Title         string
	Summary       string
	StatusNote    string
	Resolved      bool
	Options       []InteractionOptionView
}

// ActionAck is returned synchronously within the IM platform's ACK window.
type ActionAck struct {
	Toast       string
	ToastType   string
	UpdatedCard *InteractionCardView
}

// OutboundMessage is a new message or reply sent to an IM chat.
type OutboundMessage struct {
	ChatID            string
	ReplyToMessageRef string
	InThread          bool
	MentionSenderID   string
	Kind              MessageKind
	Title             string
	Text              string
	Footer            string
	Interaction       *InteractionCardView
}

// OutboundEdit replaces an existing interactive card in place.
type OutboundEdit struct {
	MessageRef      string
	MentionSenderID string
	Kind            MessageKind
	Title           string
	Text            string
	Footer          string
	Interaction     *InteractionCardView
}

// TurnDelivery tracks outbound rendering state for a single IM-triggered turn.
type TurnDelivery struct {
	TurnID           string
	BindingID        string
	TriggerMessageID string
	TriggerThreadID  string
	TriggerSenderID  string
	ReplyMessageRef  string
	Phase            string
	CreatedAt        time.Time
	UpdatedAt        time.Time
}

// InteractionMsg maps a session interaction to its IM card message_ref.
type InteractionMsg struct {
	InteractionID      string
	BindingID          string
	ExternalMessageRef string
	ResolvedAt         *time.Time
	CreatedAt          time.Time
}

// PendingMessage is a queued inbound message persisted while the session is busy.
type PendingMessage struct {
	ID          string
	BindingID   string
	PayloadJSON string
	CreatedAt   time.Time
}

// SessionFileRef references a file stored in infra/filestore.
type SessionFileRef struct {
	FileID   string `json:"file_id"`
	Name     string `json:"name"`
	MimeType string `json:"mime_type"`
	Size     int64  `json:"size"`
}

// SessionInfo summarizes a bound agent session's state.
type SessionInfo struct {
	SessionID    string
	AgentID      string
	ActiveTurnID string
	LastSeq      int64
}

// SessionEvent mirrors a durable committed event from modules/agent.
type SessionEvent struct {
	Seq     int64
	TurnID  string
	ItemID  string
	Type    string
	Payload json.RawMessage
}

// Tx provides SQLite read/write transactions and post-commit hooks.
type Tx interface {
	InTx(ctx context.Context, fn func(context.Context) error) error
	InReadTx(ctx context.Context, fn func(context.Context) error) error
	AfterCommit(ctx context.Context, fn func(context.Context))
}

// BotLookup fetches bot configuration and startup hooks from biz/bot.
type BotLookup interface {
	GetBotRecord(ctx context.Context, botID string) (bizbot.Record, error)
	StartEnabledBots(ctx context.Context) error
}

// Repo persists IM bindings, dedup claims, pending messages, turn deliveries, and interaction cards.
type Repo interface {
	CreateBinding(ctx context.Context, rec *bizbot.BindingRecord) error
	GetBinding(ctx context.Context, bindingID string) (bizbot.BindingRecord, error)
	GetActiveBindingByRoute(ctx context.Context, botID, bindingKey string) (bizbot.BindingRecord, bool, error)
	GetBindingBySession(ctx context.Context, sessionID string) (bizbot.BindingRecord, bool, error)
	ListActiveBindings(ctx context.Context) ([]bizbot.BindingRecord, error)
	AdvanceBindingDeliveredSeq(ctx context.Context, bindingID string, seq int64, updatedAt time.Time) error
	ArchiveBinding(ctx context.Context, bindingID string, archivedAt time.Time) (bool, error)

	ClaimInboundDedup(ctx context.Context, botID, externalMsgID, claimToken string, now, staleBefore time.Time) (bool, error)
	MarkInboundDedupProcessed(ctx context.Context, botID, externalMsgID, claimToken string, processedAt time.Time) error
	ReleaseInboundDedup(ctx context.Context, botID, externalMsgID, claimToken string) error
	PruneInboundDedup(ctx context.Context, before time.Time) error

	CountPendingMessages(ctx context.Context, bindingID string) (int64, error)
	EnqueuePendingMessage(ctx context.Context, msg *PendingMessage) error
	PeekPendingMessage(ctx context.Context, bindingID string) (PendingMessage, bool, error)
	DeletePendingMessage(ctx context.Context, id string) error
	ClearPendingMessages(ctx context.Context, bindingID string) error

	CreateTurnDelivery(ctx context.Context, rec *TurnDelivery) error
	GetTurnDelivery(ctx context.Context, turnID string) (TurnDelivery, bool, error)
	UpdateTurnDeliveryReply(ctx context.Context, turnID, replyRef, phase string, updatedAt time.Time) error
	SettleTurnDelivery(ctx context.Context, turnID, replyRef string, updatedAt time.Time) error
	ListUnsettledTurnDeliveries(ctx context.Context, bindingID string) ([]TurnDelivery, error)

	CreateInteractionMsg(ctx context.Context, rec *InteractionMsg) error
	GetInteractionMsg(ctx context.Context, interactionID string) (InteractionMsg, bool, error)
	ResolveInteractionMsg(ctx context.Context, interactionID string, resolvedAt time.Time) error
}

// SessionGateway bridges to modules/agent's DefinitionService and SessionService.
type SessionGateway interface {
	EnsureActiveAgent(ctx context.Context, agentID string) error
	CreateSession(ctx context.Context, agentID, cwd string, group bool) (SessionInfo, error)
	GetSession(ctx context.Context, agentID, sessionID string) (SessionInfo, error)
	Send(ctx context.Context, agentID, sessionID, text string, files []SessionFileRef) (turnID string, busy bool, err error)
	Interrupt(ctx context.Context, agentID, sessionID, turnID string) error
	AnswerInteraction(ctx context.Context, agentID, sessionID, interactionID, status, answerJSON string) error
	ListEvents(ctx context.Context, agentID, sessionID string, afterSeq int64, limit int32) ([]SessionEvent, error)
}

// FileGateway stores downloaded inbound IM attachments in infra/filestore.
type FileGateway interface {
	Put(ctx context.Context, body io.Reader, name, mimeType string, maxBytes int64) (SessionFileRef, error)
}

// RuntimeGateway wraps infra/im outbound messaging and media download.
type RuntimeGateway interface {
	Capabilities(platform contract.Platform) (contract.Capabilities, bool)
	SendMessage(ctx context.Context, botID string, msg *OutboundMessage) (string, error)
	EditMessage(ctx context.Context, botID string, edit *OutboundEdit) error
	AddReaction(ctx context.Context, botID, messageRef, emoji string) error
	DownloadMedia(ctx context.Context, botID string, media *MediaRef) (MediaStream, error)
}

// JobQueue executes serialized per-key background work via infra/asyncjobqueue.
type JobQueue interface {
	Enqueue(key string, fn func(context.Context) error)
}

// EventPublisher emits binding updates over stream.Hub.
type EventPublisher interface {
	PublishBindingUpdated(ctx context.Context, binding *contract.Binding)
}
