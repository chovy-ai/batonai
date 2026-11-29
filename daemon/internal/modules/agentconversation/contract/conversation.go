// Package contract defines the narrow business contracts, DTOs, push topics, and errors of the agentconversation module.
package contract

import (
	"context"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	"github.com/chovy-ai/batonai/shared/errs"
)

var (
	// ErrNotFound reports that conversation not found.
	ErrNotFound = errs.New(201001, "conversation_not_found", "conversation not found")
	// ErrArchived reports that conversation is archived.
	ErrArchived = errs.New(201002, "conversation_archived", "conversation is archived")
	// ErrDirectoryLocked reports that conversation has already started.
	ErrDirectoryLocked = errs.New(201007, "conversation_directory_locked", "conversation has already started")
	// ErrInteractionNotPending reports that interaction is no longer pending.
	ErrInteractionNotPending = errs.New(201008, "interaction_not_pending", "interaction is no longer pending")
	// ErrInvalidAnswer reports that interaction answer is invalid.
	ErrInvalidAnswer = errs.New(201009, "invalid_interaction_answer", "interaction answer is invalid")
	// ErrCompactionUnavailable requires an idle conversation with native history.
	ErrCompactionUnavailable = errs.New(201011, "compaction_unavailable", "context compaction requires a settled native conversation")

	// ErrInvalidPermission re-exports agentrun.ErrInvalidPermission for module-internal biz packages.
	ErrInvalidPermission = agentrun.ErrInvalidPermission
	// ErrNoRunningTurn re-exports agentrun.ErrNoRunningTurn for module-internal biz packages.
	ErrNoRunningTurn = agentrun.ErrNoRunningTurn
	// ErrForkFailed re-exports agentrun.ErrForkFailed for module-internal biz packages.
	ErrForkFailed = agentrun.ErrForkFailed
	// ErrDaemonRestarted re-exports agentrun.ErrDaemonRestarted for module-internal biz packages.
	ErrDaemonRestarted = agentrun.ErrDaemonRestarted
	// ErrCancelledByParent re-exports agentrun.ErrCancelledByParent for module-internal biz packages.
	ErrCancelledByParent = agentrun.ErrCancelledByParent
)

// Conversation topics, events, statuses, and roles.
const (
	EventMessageCreated      = agentrun.EventMessageCreated
	EventQueueUpdated        = agentrun.EventQueueUpdated
	EventSubmissionUpdated   = agentrun.EventSubmissionUpdated
	EventConversationUpdated = "conversation.updated"
	TopicConversations       = "conversations"
	PushSummaries            = "conversation.summaries"
	PushDeleted              = "conversation.deleted"
	PushEvents               = "conversation.events"
	StatusIdle               = "idle"
	StatusRunning            = "running"
	RoleUser                 = agentrun.RoleUser
	RoleAssistant            = agentrun.RoleAssistant
)

type (
	// Model describes a provider model and its reasoning efforts.
	Model = agentrun.Model
	// Provider selects a conversation runtime provider.
	Provider = agentrun.Provider
	// PermissionMode selects a provider permission level.
	PermissionMode = agentrun.PermissionMode
	// InteractionStatus is the current interaction state.
	InteractionStatus = agentrun.InteractionStatus
	// Reason is a persisted business failure.
	Reason = agentrun.Reason
	// Settings is the current provider configuration.
	Settings = agentrun.Settings
	// SettingsPatch updates only supplied settings.
	SettingsPatch = agentrun.SettingsPatch
	// FileRef describes a stored attachment.
	FileRef = agentrun.FileRef
	// PathRef describes a path at its original location.
	PathRef = agentrun.PathRef
	// Message is a conversation message.
	Message = agentrun.Message
	// Usage reports provider token usage.
	Usage = agentrun.Usage
	// ProviderUsage combines the latest context measurement and account quota windows.
	ProviderUsage = agentrun.ProviderUsage
	// UsageWindow is one provider-reported account period.
	UsageWindow = agentrun.UsageWindow
	// ResourcePage is a cursor page of resource references.
	ResourcePage = agentrun.ResourcePage
	// SessionResource is an attachment or revision within a persisted turn.
	SessionResource = agentrun.SessionResource
	// WorkspaceChange is a persisted provider-reported edit.
	WorkspaceChange = agentrun.FileEdit
	// Turn is one round of provider work.
	Turn = agentrun.Turn
	// Interaction is the current state of a request for user input.
	Interaction = agentrun.SessionInteraction
	// Event carries a cursor and type-specific payload.
	Event = agentrun.SessionEvent
	// TurnContent contains a turn and its resources.
	TurnContent = agentrun.TurnContent
	// TurnNavigationQuery selects directory entries, optionally with transcript content.
	TurnNavigationQuery = agentrun.TurnNavigationQuery
	// TurnNavigationPage is the conversation's indexed history page.
	TurnNavigationPage = agentrun.TurnNavigationPage
	// TurnNavigationEntry references one turn.
	TurnNavigationEntry = agentrun.TurnNavigationEntry
	// TurnPage contains turns in ascending order.
	TurnPage = agentrun.TurnPage
	// EventPage contains events and their snapshot cursor.
	EventPage = agentrun.EventPage
	// ItemStatus reports the lifecycle state of an item or delegation.
	ItemStatus = agentrun.ItemStatus
	// ItemKind classifies a turn item.
	ItemKind = agentrun.ItemKind
	// ReferenceHistory is a bounded message snapshot carried into a side or referenced conversation.
	ReferenceHistory = agentrun.ReferenceHistory
	// ReferenceMessage is one saved message inside a ReferenceHistory snapshot.
	ReferenceMessage = agentrun.ReferenceMessage
)

// Provider and permission constants re-exported for contract consumers without importing infra/agentrun.
const (
	ProviderClaude        = agentrun.ProviderClaude
	ProviderCodex         = agentrun.ProviderCodex
	ProviderAntigravity   = agentrun.ProviderAntigravity
	ProviderScripted      = agentrun.ProviderScripted
	PermissionModeDefault = agentrun.PermissionModeDefault
	ItemInProgress        = agentrun.ItemInProgress
	ItemCompleted         = agentrun.ItemCompleted
	ItemFailed            = agentrun.ItemFailed
	ItemCancelled         = agentrun.ItemCancelled
	ItemDeclined          = agentrun.ItemDeclined
	ItemBackgroundTask    = agentrun.ItemBackgroundTask
	ItemDelegation        = agentrun.ItemDelegation
	TurnRunning           = agentrun.TurnRunning
	TurnCompleted         = agentrun.TurnCompleted
	TurnFailed            = agentrun.TurnFailed
	TurnInterrupted       = agentrun.TurnInterrupted
	InteractionApproval   = agentrun.InteractionApproval
	InteractionQuestion   = agentrun.InteractionQuestion
	InteractionApproved   = agentrun.InteractionApproved
	InteractionDeclined   = agentrun.InteractionDeclined
	InteractionAnswered   = agentrun.InteractionAnswered
	InteractionCancelled  = agentrun.InteractionCancelled
	ReferenceMessageLimit = agentrun.ReferenceMessageLimit
	EventTurnStarted      = agentrun.EventTurnStarted
	EventTurnCompleted    = agentrun.EventTurnCompleted
	EventItemStarted      = agentrun.EventItemStarted
	EventItemCompleted    = agentrun.EventItemCompleted
	EventInteractionReq   = agentrun.EventInteractionRequested
	EventInteractionRes   = agentrun.EventInteractionResolved
	EventBackgroundTasks  = agentrun.EventBackgroundTask
)

// Conversation is the summary shared by queries and list pushes.
type Conversation struct {
	ID                      string              `json:"conversation_id"`
	ListSeq                 int64               `json:"list_seq"`
	Provider                Provider            `json:"provider"`
	Title                   string              `json:"title"`
	Cwd                     string              `json:"cwd"`
	Status                  string              `json:"status"`
	Archived                bool                `json:"archived"`
	Pinned                  bool                `json:"pinned"`
	QueueCount              int32               `json:"queue_count"`
	PendingInteractionCount int32               `json:"pending_interaction_count"`
	BackgroundTasks         int32               `json:"background_tasks,omitempty"`
	LastMessagePreview      string              `json:"last_message_preview"`
	CreatedAt               time.Time           `json:"created_at"`
	UpdatedAt               time.Time           `json:"updated_at"`
	LastTurnSentAt          *time.Time          `json:"last_turn_sent_at,omitempty"`
	Completion              *CompletionPosition `json:"completion,omitempty"`
	ReadCompletionSeq       int64               `json:"read_completion_seq,omitempty"`
	Side                    *SideLineage        `json:"side,omitempty"`
	Fork                    *ForkLineage        `json:"fork,omitempty"`
	ParentSessionID         string              `json:"parent_session_id,omitempty"`
	ProjectID               string              `json:"project_id,omitempty"`
}

// ForkLineage points to the conversation and last turn copied by a native fork.
type ForkLineage struct {
	SourceID     string `json:"source_conversation_id"`
	SourceTurnID string `json:"source_turn_id"`
}

// ForkInput selects a saved boundary and a stable logical request.
type ForkInput struct {
	ForkLineage
	RequestID string
}

// SideLineage identifies the immutable source of an independent side conversation.
type SideLineage struct {
	SourceID     string `json:"source_conversation_id"`
	SourceTurnID string `json:"source_turn_id"`
	Quote        string `json:"quote"`
}

// CreateSideInput captures a source boundary and an optional queued message to transfer.
type CreateSideInput struct {
	SideLineage
	RequestID     string
	QueueTransfer *SideQueueTransfer
}

// SideQueueTransfer selects an item at an observed revision of the source queue.
type SideQueueTransfer struct {
	SubmissionID string `json:"submission_id"`
	Revision     int64  `json:"queue_revision"`
}

// CompletionPosition identifies a successful turn and its committed event.
type CompletionPosition struct {
	TurnID string `json:"turn_id"`
	Seq    int64  `json:"seq"`
}

// Reference identifies the saved conversation behind a visible mention.
// Offset is its UTF-16 offset in Text for restoring a partially edited submission.
type Reference struct {
	Kind   string `json:"kind"`
	ID     string `json:"id"`
	Label  string `json:"label"`
	Offset int    `json:"offset"`
}

// Snapshot describes a consistent read transaction.
type Snapshot struct {
	Conversation Conversation
	Settings     Settings
	Turns        TurnPage
	Queue        QueueContent
	LastSeq      int64
}

// ConversationList is the snapshot or incremental set of summary upserts.
type ConversationList struct {
	ListSeq             int64
	Conversations       []Conversation
	Projects            []FolderProject
	ProviderPermissions []ProviderPermission
}

// CreateInput supplies the provider, working directory and initial settings.
type CreateInput struct {
	Provider  Provider
	Cwd       string
	Settings  SettingsPatch
	RequestID string
}

// ConversationPatch updates selected summary attributes.
type ConversationPatch struct {
	Title    *string `json:"title,omitempty"`
	Archived *bool   `json:"archived,omitempty"`
	Pinned   *bool   `json:"pinned,omitempty"`
}

// ConversationService queries and mutates core conversation metadata, reads, settings, and resources.
type ConversationService interface {
	ListConversations(context.Context, int64) (ConversationList, error)
	GetConversation(context.Context, string, int32) (Snapshot, error)
	ListTurns(context.Context, string, int64, int32) (TurnPage, error)
	GetTurnNavigation(context.Context, string, TurnNavigationQuery) (TurnNavigationPage, error)
	ListEvents(context.Context, string, int64, int32) (EventPage, error)
	CreateConversation(context.Context, *CreateInput) (Conversation, error)
	ListResources(ctx context.Context, id string, before int64, limit int32) (ResourcePage, error)
	ReadUsage(ctx context.Context, provider Provider, id string, force bool) (ProviderUsage, error)
	StopBackgroundTasks(ctx context.Context, id string) error
	ReadChange(ctx context.Context, id string, seq int64, index int32) (WorkspaceChange, error)
	UpdateConversation(context.Context, string, ConversationPatch) error
	MarkCompletionRead(context.Context, string, CompletionPosition) error
	UpdateSettings(context.Context, string, SettingsPatch) error
	SetDirectory(context.Context, string, string) error
	DeleteConversation(context.Context, string) error
	CreateChild(context.Context, *ChildInput) (Child, error)
	CancelChild(context.Context, string, string) error
	DeleteChild(context.Context, string) error
	ObserveEvents(SessionEventObserver)
	BeforeDelete(func(context.Context, string) error)
}

// BranchService creates forked or side conversations and runs context compaction.
type BranchService interface {
	CreateSideConversation(context.Context, *CreateSideInput) (Conversation, error)
	ForkConversation(context.Context, *ForkInput) (Conversation, error)
	CompactConversation(ctx context.Context, id, requestID string) (string, error)
}
