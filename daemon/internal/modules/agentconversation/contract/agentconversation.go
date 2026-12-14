// Package contract owns all business sessions, turns, items, messages, interactions, queues, main list, and turn hooks.
//
// It manages both main and child sessions, background tasks, titles, read marks, references,
// compaction, turn preparation, and the hooks other modules register.
//
// The module owns 12 tables and depends on no business module. ConversationService and
// QueueService back the gateway's Connect methods. Sessions is what delegation and memory use:
// its reads have no side effects, its writes join the caller's store transaction, and provider IO
// runs only after the outermost commit. Hooks run inside this module's write transactions and may
// only read (CreationHook, TurnSource) or write their own tables (BeforeDelete); ObserveEvents
// observers run after commit and may miss deliveries, so they reconcile at startup. All methods
// may be called concurrently. Business failures carry the status codes declared in errors.go;
// other errors wrap their cause with context. Vocabulary: agentconversation.md.
package contract

import (
	"encoding/json"
	"fmt"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
)

// Types owned by agentrun and used unchanged on this module's surface.
type (
	// Provider selects a provider runtime.
	Provider = agentrun.Provider
	// PermissionMode is a neutral permission level.
	PermissionMode = agentrun.PermissionMode
	// Item is one unit of turn output, stored as a turn_item row.
	Item = agentrun.Item
	// ItemKind classifies an item.
	ItemKind = agentrun.ItemKind
	// ItemStatus is an item's progress.
	ItemStatus = agentrun.ItemStatus
	// TurnStatus is a turn's lifecycle status.
	TurnStatus = agentrun.TurnStatus
	// InteractionKind distinguishes approvals from questions.
	InteractionKind = agentrun.InteractionKind
	// InteractionStatus is an interaction's lifecycle status.
	InteractionStatus = agentrun.InteractionStatus
	// InteractionRequest is the provider's approval or question request.
	InteractionRequest = agentrun.Interaction
	// Approval describes an action awaiting permission.
	Approval = agentrun.Approval
	// Question is one question of a question interaction.
	Question = agentrun.Question
	// Option is one selectable answer.
	Option = agentrun.Option
	// Scope is how long an approval applies.
	Scope = agentrun.Scope
	// Response answers an interaction.
	Response = agentrun.Response
	// FileEdit is one changed file of a file_change or command item.
	FileEdit = agentrun.FileEdit
	// FileEditKind classifies one change.
	FileEditKind = agentrun.FileEditKind
	// Usage is a turn's token usage.
	Usage = agentrun.Usage
	// ContextUsage is the latest context measurement.
	ContextUsage = agentrun.ContextUsage
	// ProviderUsage combines a session's context and the account's quota.
	ProviderUsage = agentrun.ProviderUsage
	// AccountUsage is the account quota.
	AccountUsage = agentrun.AccountUsage
	// UsageWindow is one account limit.
	UsageWindow = agentrun.UsageWindow
	// Model is a model offered by a provider.
	Model = agentrun.Model
	// Skill supplies a skill to the provider.
	Skill = agentrun.Skill
	// MCPServer is an additional MCP server for a provider process.
	MCPServer = agentrun.MCPServer
	// Launch configures a provider process for one turn.
	Launch = agentrun.Launch
	// BackgroundTask reports a provider job that can outlive its turn.
	BackgroundTask = agentrun.BackgroundTask
)

// Values owned by agentrun, re-exported for the module's biz packages.
const (
	ProviderClaude      = agentrun.ProviderClaude
	ProviderCodex       = agentrun.ProviderCodex
	ProviderAntigravity = agentrun.ProviderAntigravity
	ProviderScripted    = agentrun.ProviderScripted

	PermissionModeDefault    = agentrun.PermissionModeDefault
	PermissionModeAuto       = agentrun.PermissionModeAuto
	PermissionModeFullAccess = agentrun.PermissionModeFullAccess

	ItemAssistantText  = agentrun.ItemAssistantText
	ItemReasoning      = agentrun.ItemReasoning
	ItemCommand        = agentrun.ItemCommand
	ItemFileChange     = agentrun.ItemFileChange
	ItemToolCall       = agentrun.ItemToolCall
	ItemImage          = agentrun.ItemImage
	ItemCompaction     = agentrun.ItemCompaction
	ItemBackgroundTask = agentrun.ItemBackgroundTask
	ItemError          = agentrun.ItemError

	ItemInProgress = agentrun.ItemInProgress
	ItemCompleted  = agentrun.ItemCompleted
	ItemFailed     = agentrun.ItemFailed
	ItemDeclined   = agentrun.ItemDeclined
	ItemCancelled  = agentrun.ItemCancelled

	TurnRunning     = agentrun.TurnRunning
	TurnCompleted   = agentrun.TurnCompleted
	TurnInterrupted = agentrun.TurnInterrupted
	TurnFailed      = agentrun.TurnFailed

	InteractionApproval  = agentrun.InteractionApproval
	InteractionQuestion  = agentrun.InteractionQuestion
	InteractionPending   = agentrun.InteractionPending
	InteractionApproved  = agentrun.InteractionApproved
	InteractionDeclined  = agentrun.InteractionDeclined
	InteractionAnswered  = agentrun.InteractionAnswered
	InteractionCancelled = agentrun.InteractionCancelled

	ScopeOnce    = agentrun.ScopeOnce
	ScopeSession = agentrun.ScopeSession
)

// ItemDelegation is the business-owned kind of the entry item a child session leaves in its
// parent's turn_item rows. The entry is immutable; every re-dispatch adds a new one.
const ItemDelegation ItemKind = "delegation"

// Kind is derived from parent_session_id: a session without a parent is a main session.
type Kind string

// Session kinds.
const (
	KindMain       Kind = "main"
	KindDelegation Kind = "delegation"
)

// MessageKindDelegation marks a system wake or continue message submitted by delegation; its
// submission is system (hidden from the visible queue count and from user queue actions).
const MessageKindDelegation = "delegation"

// Session event types. Item events carry the full item snapshot; item.delta is pushed live and
// never stored.
const (
	EventTurnStarted          = "turn.started"
	EventTurnCompleted        = "turn.completed"
	EventItemStarted          = "item.started"
	EventItemUpdated          = "item.updated"
	EventItemDelta            = "item.delta"
	EventItemCompleted        = "item.completed"
	EventInteractionRequested = "interaction.requested"
	EventInteractionResolved  = "interaction.resolved"
	EventMessageCreated       = "message.created"
	EventQueueUpdated         = "queue.updated"
	EventSubmissionUpdated    = "submission.updated"
	EventConversationUpdated  = "conversation.updated" // title, pin, archive or settings patch
	EventSessionUpdated       = "session.updated"      // summary changed without another event, e.g. mark read
)

// Push topics and payload types. Topic conversation/<id> carries PushEvents (and live item.delta).
const (
	TopicConversations      = "conversations"
	TopicConversationPrefix = "conversation/"
	PushSummaries           = "conversation.summaries"
	PushDeleted             = "conversation.deleted"
	PushEvents              = "conversation.events"
)

// Conversation status values derived from the running turn.
const (
	StatusIdle    = "idle"
	StatusRunning = "running"
)

// Title states (session.title_state). Automatic generation only replaces an initial title.
const (
	TitleNone      = ""
	TitleInitial   = "initial"
	TitleGenerated = "generated"
	TitleFailed    = "failed"
	TitleManual    = "manual"
)

// Native-session statuses and opening reasons (B17).
const (
	NativePending = "pending"
	NativeActive  = "active"
	NativeRetired = "retired"

	NativeReasonInitial      = "initial"
	NativeReasonFreshContext = "fresh_context"
	NativeReasonRecovery     = "recovery"
	NativeReasonConfigChange = "config_change"
)

// Reason is a persisted business failure.
type Reason struct {
	Code int32  `json:"code"`
	Msg  string `json:"msg"`
}

// Settings is the provider configuration used by the next turn. Empty strings mean the provider default.
type Settings struct {
	Model           string         `json:"model"`
	ReasoningEffort string         `json:"reasoning_effort"`
	Speed           string         `json:"speed"`
	PermissionMode  PermissionMode `json:"permission_mode"`
}

// SettingsPatch updates only the supplied settings; a supplied empty string restores the default.
type SettingsPatch struct {
	Model           *string
	ReasoningEffort *string
	Speed           *string
	PermissionMode  *string
}

// ValidPermissionMode reports whether mode is one of the three neutral levels.
func ValidPermissionMode(mode PermissionMode) bool {
	switch mode {
	case PermissionModeDefault, PermissionModeAuto, PermissionModeFullAccess:
		return true
	default:
		return false
	}
}

// WithPatch applies the supplied settings. An empty permission mode becomes default; the result
// is false when the resulting permission mode is unsupported.
func (s Settings) WithPatch(patch SettingsPatch) (Settings, bool) {
	if patch.Model != nil {
		s.Model = *patch.Model
	}
	if patch.ReasoningEffort != nil {
		s.ReasoningEffort = *patch.ReasoningEffort
	}
	if patch.Speed != nil {
		s.Speed = *patch.Speed
	}
	if patch.PermissionMode != nil {
		s.PermissionMode = PermissionMode(*patch.PermissionMode)
		if s.PermissionMode == "" {
			s.PermissionMode = PermissionModeDefault
		}
	}
	if !ValidPermissionMode(s.PermissionMode) {
		return Settings{}, false
	}
	return s, true
}

// Attachment is a cloud resource (server resource module, namespace ResourceNamespace) attached
// to a message. Name, MimeType and Size are snapshots taken when it was attached: resources are
// deduplicated by content, so Name may differ from the name stored on the resource.
type Attachment struct {
	ResourceID string `json:"resource_id"`
	Name       string `json:"name"`
	MimeType   string `json:"mime_type"`
	Size       int64  `json:"size"`
}

// ResourceNamespace is the server resource namespace of session attachments.
const ResourceNamespace = "agent"

// FileRef is a file in the daemon's file store: an image a provider generated.
type FileRef struct {
	ID       string `json:"file_id"`
	Name     string `json:"name"`
	MimeType string `json:"mime_type"`
	Size     int64  `json:"size"`
}

// Reference identifies another main session mentioned in a message. Offset is its UTF-16 offset
// in Text, for restoring a partially edited submission.
type Reference struct {
	Kind   string `json:"kind"` // always ReferenceSession
	ID     string `json:"id"`
	Label  string `json:"label"`
	Offset int    `json:"offset"`
}

// ReferenceSession is the only Reference kind.
const ReferenceSession = "session"

// Input is the persisted submission JSON. Settings fields distinguish absent from null; Kind
// is empty for user input and MessageKindDelegation for a system message; Mentions is opaque
// input for TurnSource registrants (delegation reads @-targets from it).
type Input struct {
	Text            string          `json:"text"`
	Attachments     []Attachment    `json:"attachments"`
	References      []Reference     `json:"references,omitempty"`
	Model           json.RawMessage `json:"model,omitempty"`
	ReasoningEffort json.RawMessage `json:"reasoning_effort,omitempty"`
	Speed           json.RawMessage `json:"speed,omitempty"`
	PermissionMode  json.RawMessage `json:"permission_mode,omitempty"`
	Kind            string          `json:"kind,omitempty"`
	Mentions        json.RawMessage `json:"mentions,omitempty"`
}

// Message is a user-sent message, including system wake and continue messages. Assistant replies
// are assistant_text items, never messages. Seq is the seq of its message.created event; with
// TurnItem.Seq it orders a turn's messages and items.
type Message struct {
	ID           string       `json:"message_id"`
	TurnID       string       `json:"turn_id"`
	Seq          int64        `json:"seq"`
	SubmissionID string       `json:"submission_id"` // empty for a steered message
	Kind         string       `json:"kind,omitempty"`
	Text         string       `json:"text"`
	Attachments  []Attachment `json:"attachments"`
	Steered      bool         `json:"steered"`
	CreatedAt    time.Time    `json:"created_at"`
}

// Turn is the status resource of one round of provider work. Index is the 1-based turn seq.
type Turn struct {
	ID          string     `json:"turn_id"`
	Index       int64      `json:"index"`
	Status      TurnStatus `json:"status"`
	Reason      *Reason    `json:"reason,omitempty"`
	Usage       *Usage     `json:"usage,omitempty"`
	StartedAt   time.Time  `json:"started_at"`
	CompletedAt *time.Time `json:"completed_at,omitempty"`
}

// Interaction is an approval or question with its current state. Request is the normalized
// payload (Approval with non-null paths, or {"questions":[…]} with non-null options); Answer is
// the stored Response with secret answers stripped.
type Interaction struct {
	ID         string            `json:"interaction_id"`
	TurnID     string            `json:"turn_id"`
	ItemID     string            `json:"item_id"`
	Kind       InteractionKind   `json:"kind"`
	Status     InteractionStatus `json:"status"`
	Detached   bool              `json:"detached"`
	CreatedAt  time.Time         `json:"created_at"`
	ResolvedAt *time.Time        `json:"resolved_at"`
	Request    json.RawMessage   `json:"request"`
	Answer     json.RawMessage   `json:"answer"`
}

// MarshalJSON writes a pending interaction's missing resolution time as an empty string.
func (i *Interaction) MarshalJSON() ([]byte, error) {
	type payload Interaction
	resolvedAt := ""
	if i.ResolvedAt != nil {
		resolvedAt = i.ResolvedAt.Format(time.RFC3339Nano)
	}
	data, err := json.Marshal(struct {
		*payload
		ResolvedAt string `json:"resolved_at"`
	}{(*payload)(i), resolvedAt})
	if err != nil {
		return nil, fmt.Errorf("encode interaction payload: %w", err)
	}
	return data, nil
}

// Event is one stored change of a session, ordered by the per-session Seq. FirstSeq is the
// turn_item's seq for item events (where the item first appeared), otherwise 0.
type Event struct {
	Seq       int64           `json:"seq"`
	TurnID    string          `json:"turn_id"`
	ItemID    string          `json:"item_id"`
	Type      string          `json:"type"`
	CreatedAt time.Time       `json:"created_at"`
	FirstSeq  int64           `json:"first_seq,omitempty"`
	Payload   json.RawMessage `json:"payload"`
}

// TurnItem is the current state of one item. Seq is the event seq at its first appearance;
// Payload is the full item JSON: an Item for provider kinds, a DelegationEntry for ItemDelegation.
type TurnItem struct {
	ItemID    string          `json:"item_id"`
	Seq       int64           `json:"seq"`
	TurnID    string          `json:"turn_id"`
	Kind      ItemKind        `json:"kind"`
	Status    ItemStatus      `json:"status"`
	Payload   json.RawMessage `json:"payload"`
	UpdatedAt time.Time       `json:"updated_at"`
}

// DelegationEntry is the immutable entry item a child session leaves in its parent's turn. Text
// is the entry title (at most 200 runes); SessionID is the child.
type DelegationEntry struct {
	ID        string     `json:"item_id"`
	Kind      ItemKind   `json:"kind"`
	Status    ItemStatus `json:"status"`
	Text      string     `json:"text"`
	SessionID string     `json:"session_id"`
	Provider  Provider   `json:"provider"`
	AgentID   string     `json:"agent_id,omitempty"`
}

// TurnContent is a turn with its messages and items in seq order and its interactions.
type TurnContent struct {
	Turn         Turn
	Messages     []Message
	Items        []TurnItem
	Interactions []Interaction
}

// TurnPage contains turns in ascending order.
type TurnPage struct {
	Turns         []TurnContent
	HasOlderTurns bool
}

// TurnNavigationQuery selects at most one position (before, after or around an index) and up to
// 50 entries (default 20), optionally with transcript content.
type TurnNavigationQuery struct {
	BeforeIndex  int64
	AfterIndex   int64
	AroundIndex  int64
	Limit        int32
	IncludeTurns bool
}

// TurnNavigationEntry locates a turn; Preview is its first non-steered message.
type TurnNavigationEntry struct {
	TurnID  string
	Index   int64
	Preview string
}

// TurnNavigationPage returns directory entries and the optional transcript page.
type TurnNavigationPage struct {
	Count      int64
	Entries    []TurnNavigationEntry
	Turns      []TurnContent
	HasEarlier bool
	HasLater   bool
}

// EventPage carries events after a seq and the session's last seq at read time. Expired means the
// requested seq is older than the retained change log, so the client rereads the first page.
type EventPage struct {
	Events  []Event
	LastSeq int64
	Expired bool
}

// ResourcePage lists attachments and file changes, newest first, before an item seq.
type ResourcePage struct {
	Entries    []SessionResource
	NextBefore int64
	Incomplete bool
}

// SessionResource points to one message attachment, one generated image or one revision within a
// completed item.
type SessionResource struct {
	Seq        int64
	TurnID     string
	ItemID     string
	File       *FileRef // a generated image
	Attachment *Attachment
	Change     *ChangeRevision
}

// ChangeRevision identifies a file change without the patch.
type ChangeRevision struct {
	Index    int32
	Path     string
	MovePath string
	Kind     FileEditKind
	HasDiff  bool
	Status   ItemStatus
	Evidence string
}

// CompletionPosition identifies a successfully completed turn and its turn.completed event.
type CompletionPosition struct {
	TurnID string `json:"turn_id"`
	Seq    int64  `json:"seq"`
}

// ProviderPermission is the user's default permission mode for one provider.
type ProviderPermission struct {
	Provider Provider
	Mode     PermissionMode
}
