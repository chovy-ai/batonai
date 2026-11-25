// Package agentconversation owns local conversations, submission queues and conversation pushes.
package agentconversation

import (
	"context"
	"encoding/json"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/platform/agentrun"
	"github.com/chovy-ai/batonai/shared/errs"
)

var (
	// ErrNotFound reports that conversation not found.
	ErrNotFound = errs.New(201001, "conversation_not_found", "conversation not found")
	// ErrArchived reports that conversation is archived.
	ErrArchived = errs.New(201002, "conversation_archived", "conversation is archived")
	// ErrInvalidItem reports that invalid submission content.
	ErrInvalidItem = errs.New(201003, "invalid_submit_item", "invalid submission content")
	// ErrQueueFull reports that queue is full.
	ErrQueueFull = errs.New(201004, "queue_full", "queue is full")
	// ErrQueueRevisionMismatch reports that queue revision does not match.
	ErrQueueRevisionMismatch = errs.New(201005, "queue_revision_mismatch", "queue revision does not match")
	// ErrSubmissionNotQueued reports that submission is no longer queued.
	ErrSubmissionNotQueued = errs.New(201006, "submission_not_queued", "submission is no longer queued")
	// ErrDirectoryLocked reports that conversation has already started.
	ErrDirectoryLocked = errs.New(201007, "conversation_directory_locked", "conversation has already started")
	// ErrInteractionNotPending reports that interaction is no longer pending.
	ErrInteractionNotPending = errs.New(201008, "interaction_not_pending", "interaction is no longer pending")
	// ErrInvalidAnswer reports that interaction answer is invalid.
	ErrInvalidAnswer = errs.New(201009, "invalid_interaction_answer", "interaction answer is invalid")
	// ErrQueueTransition reports a pending handoff to a selected queued submission.
	ErrQueueTransition = errs.New(201010, "queue_transition", "the queue is switching to a selected submission")
	// ErrCompactionUnavailable requires an idle conversation with native history.
	ErrCompactionUnavailable = errs.New(201011, "compaction_unavailable", "context compaction requires a settled native conversation")
	// ErrImportRunning reports that the local workspace already has an active import.
	ErrImportRunning = errs.New(201012, "conversation_import_running", "another history import is running")
	// ErrDelegationNotFound reports a child conversation that does not exist or was not created by the caller.
	ErrDelegationNotFound = errs.New(201013, "delegation_not_found", "delegated conversation not found")
	// ErrDelegationNotAllowed reports a caller that cannot delegate: a child, archived, or without a running turn.
	ErrDelegationNotAllowed = errs.New(201014, "delegation_not_allowed", "this conversation cannot delegate now")
	// ErrInvalidDelegationToken reports a token that does not match the calling conversation.
	ErrInvalidDelegationToken = errs.New(201015, "invalid_delegation_token", "delegation token is invalid")
	// ErrDelegationDeleteNotAllowed reports an attempt to delete or archive a child conversation on its own.
	ErrDelegationDeleteNotAllowed = errs.New(201016, "delegation_delete_not_allowed", "a delegated conversation follows its parent")
	// ErrQueuePaused reports that previous turn ended without completing.
	ErrQueuePaused = errs.New(201040, "queue_paused", "previous turn ended without completing")
)

// Conversation topics, events and resource values.
const (
	EventMessageCreated      = agentrun.EventMessageCreated
	EventQueueUpdated        = "queue.updated"
	EventSubmissionUpdated   = "submission.updated"
	EventConversationUpdated = "conversation.updated"
	TopicConversations       = "conversations"
	PushSummaries            = "conversation.summaries"
	PushDeleted              = "conversation.deleted"
	PushEvents               = "conversation.events"
	StatusIdle               = "idle"
	StatusRunning            = "running"
	SubmissionQueued         = "queued"
	SubmissionAttached       = "attached"
	SubmissionRemoved        = "removed"
	RoleUser                 = agentrun.RoleUser
	RoleAssistant            = agentrun.RoleAssistant
	QueueResume              = "resume"
	QueueRemove              = "remove"
	QueuePause               = "pause"
	QueueReorder             = "reorder"
	QueueSendNow             = "send_now"
)

type (
	// Model describes a provider model and its reasoning efforts.
	Model = agentrun.Model
	// Provider selects a conversation agentrun.
	Provider = agentrun.Provider
	// PermissionMode selects a provider permission level.
	PermissionMode = agentrun.PermissionMode
	// InteractionStatus is the current interaction state.
	InteractionStatus = agentrun.InteractionStatus
)

type (
	// Reason is a persisted business failure.
	Reason = agentrun.Reason
	// Settings is the current provider configuration.
	Settings = agentrun.Settings
	// SettingsPatch updates only supplied settings.
	SettingsPatch = agentrun.SettingsPatch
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
	ParentConversationID    string              `json:"parent_conversation_id,omitempty"`
	RunningDelegations      int32               `json:"running_delegations,omitempty"`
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

type (
	// FileRef describes a stored attachment.
	FileRef = agentrun.FileRef
	// PathRef describes a path at its original location.
	PathRef = agentrun.PathRef
)

// SubmitItem is the persisted JSON input. Settings fields distinguish absent from null.
type SubmitItem struct {
	Text            string          `json:"text"`
	Files           []FileRef       `json:"files"`
	Paths           []PathRef       `json:"paths"`
	References      []Reference     `json:"references,omitempty"`
	Model           json.RawMessage `json:"model,omitempty"`
	ReasoningEffort json.RawMessage `json:"reasoning_effort,omitempty"`
	ServiceTier     json.RawMessage `json:"service_tier,omitempty"`
	PermissionMode  json.RawMessage `json:"permission_mode,omitempty"`
	// Kind is empty for user input and KindDelegation for a wake message the daemon submits.
	Kind string `json:"kind,omitempty"`
	// ChildConversationID names the finished delegation of a wake message.
	ChildConversationID string `json:"child_conversation_id,omitempty"`
}

// KindDelegation marks the submission and message that wake a parent after its delegation ends (9.3.27).
const KindDelegation = "delegation"

// DelegationCaller is the conversation a delegation tool call acts for and its token.
type DelegationCaller struct {
	ConversationID string
	Token          string
}

// DelegationInput asks for a delegated child conversation that runs Task as its first turn.
type DelegationInput struct {
	Provider        Provider
	Task            string
	Title           string
	Model           string
	ReasoningEffort string
}

// DelegationTarget is a provider a conversation can delegate to, with its models.
type DelegationTarget struct {
	Provider Provider
	Models   []Model
}

// Delegation is a child conversation as its parent's agent sees it. Status follows the parent's
// entry item: in_progress, completed, failed or cancelled. Result is the child's final answer.
type Delegation struct {
	ConversationID string              `json:"conversation_id"`
	Title          string              `json:"title"`
	Provider       Provider            `json:"provider"`
	Status         agentrun.ItemStatus `json:"status"`
	Result         string              `json:"result,omitempty"`
	Error          *Reason             `json:"error,omitempty"`
}

// Reference identifies the saved conversation behind a visible mention.
// Offset is its UTF-16 offset in Text for restoring a partially edited submission.
type Reference struct {
	Kind   string `json:"kind"`
	ID     string `json:"id"`
	Label  string `json:"label"`
	Offset int    `json:"offset"`
}

type (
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
)

// Submission is the server-assigned identity and outcome of one queued input.
type Submission struct {
	ID        string          `json:"submission_id"`
	Status    string          `json:"status"`
	MessageID string          `json:"message_id"`
	Item      json.RawMessage `json:"item"`
	CreatedAt time.Time       `json:"created_at"`
	RequestID string          `json:"client_request_id,omitempty"`
}

// Queue carries submission order and a revision for concurrent mutations.
type Queue struct {
	Revision             int64    `json:"revision"`
	Paused               bool     `json:"paused"`
	Reason               *Reason  `json:"reason,omitempty"`
	SubmissionIDs        []string `json:"submission_ids"`
	PrioritySubmissionID string   `json:"priority_submission_id,omitempty"`
}

type (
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
)

// Snapshot describes a consistent read transaction.
type Snapshot struct {
	Conversation Conversation
	Settings     Settings
	Turns        TurnPage
	Queue        QueueContent
	LastSeq      int64
}

type (
	// TurnPage contains turns in ascending order.
	TurnPage = agentrun.TurnPage
	// EventPage contains events and their snapshot cursor.
	EventPage = agentrun.EventPage
)

// QueueContent includes the resources referenced by Queue.
type QueueContent struct {
	Queue       Queue
	Submissions []Submission
}

// ConversationList is the snapshot or incremental set of summary upserts.
type ConversationList struct {
	ListSeq             int64
	Conversations       []Conversation
	Projects            []FolderProject
	ProviderPermissions []ProviderPermission
}

// ProviderPermission is the user's explicit default for one local provider.
type ProviderPermission struct {
	Provider Provider
	Mode     PermissionMode
}

// FolderProject groups local conversations by working directory.
type FolderProject struct {
	ID          string
	Path        string
	Title       string
	Default     bool
	IconDataURL string
}

// WorkspaceDirectory lists entries in a folder under the conversation's working directory.
type WorkspaceDirectory struct {
	Path      string
	Entries   []WorkspaceEntry
	Truncated bool
}

// WorkspaceEntry identifies a file or directory by a root-relative path.
type WorkspaceEntry struct {
	Name string
	Path string
	Kind string
}

// WorkspaceFile holds bounded text or image bytes for preview.
type WorkspaceFile struct {
	Path      string
	MIMEType  string
	Content   []byte
	Truncated bool
}

// WorkspaceAccess identifies a path in the conversation directory or under one selected preview grant.
type WorkspaceAccess struct {
	Path    string
	GrantID string
}

// WorkspaceLookup identifies an exact resource with bounded candidates from saved conversation content.
type WorkspaceLookup struct {
	Path       string
	Kind       string
	Hints      []string
	Incomplete bool
}

// WorkspaceLocation describes the authorized target or a user-actionable lookup problem.
type WorkspaceLocation struct {
	Location *WorkspaceGrant
	Problem  string
}

// WorkspaceGrant holds the exact file or folder the user selected for one conversation.
type WorkspaceGrant struct {
	ID   string
	Root string
	Path string
	Kind string
}

// CreateInput supplies the provider, working directory and initial settings.
type CreateInput struct {
	Provider  Provider
	Cwd       string
	Settings  SettingsPatch
	RequestID string
}

// SubmitInput optionally correlates retries with the durable submission that first accepted them.
type SubmitInput struct {
	Item      string
	RequestID string
}

// ConversationPatch updates selected summary attributes.
type ConversationPatch struct {
	Title    *string `json:"title,omitempty"`
	Archived *bool   `json:"archived,omitempty"`
	Pinned   *bool   `json:"pinned,omitempty"`
}

// SubmitResult returns the durable submission and queue without waiting for agent delivery.
type SubmitResult struct {
	Submission Submission
	Queue      Queue
	Turn       *Turn
}

// QueueAction changes an existing queue revision.
type QueueAction struct {
	Type           string
	SubmissionID   string
	Revision       int64
	SubmissionIDs  []string
	ExpectedTurnID string
}

// Service queries and commands agent conversations. Mutations are serialized per database
// write transaction. Provider callbacks commit independently and push their committed state.
type Service interface {
	ListConversations(context.Context, int64) (ConversationList, error)
	SaveProviderPermission(context.Context, string, ProviderPermission) error
	AddFolderProject(context.Context, string) (FolderProject, error)
	GetConversation(context.Context, string, int32) (Snapshot, error)
	ListTurns(context.Context, string, int64, int32) (TurnPage, error)
	GetTurnNavigation(context.Context, string, TurnNavigationQuery) (TurnNavigationPage, error)
	ListWorkspaceDirectory(context.Context, string, WorkspaceAccess) (WorkspaceDirectory, error)
	ReadWorkspaceFile(context.Context, string, WorkspaceAccess) (WorkspaceFile, error)
	LocateWorkspaceResource(context.Context, string, WorkspaceLookup) (WorkspaceLocation, error)
	GrantWorkspacePreview(ctx context.Context, id, path, kind string) (WorkspaceGrant, error)
	ListEvents(context.Context, string, int64, int32) (EventPage, error)
	GetQueue(context.Context, string) (QueueContent, error)
	CreateConversation(context.Context, *CreateInput) (Conversation, error)
	CreateSideConversation(context.Context, *CreateSideInput) (Conversation, error)
	ForkConversation(context.Context, *ForkInput) (Conversation, error)
	CompactConversation(ctx context.Context, id, requestID string) (string, error)
	ListResources(ctx context.Context, id string, before int64, limit int32) (ResourcePage, error)
	ReadUsage(ctx context.Context, provider Provider, id string, force bool) (ProviderUsage, error)
	StopBackgroundTasks(ctx context.Context, id string) error
	ReadChange(ctx context.Context, id string, seq int64, index int32) (WorkspaceChange, error)
	ListNativeHistory(ctx context.Context, provider Provider, cursor string) (ImportPage, error)
	ImportNativeHistory(ctx context.Context, input *ImportBatch) ([]ImportOutcome, error)
	UpdateConversation(context.Context, string, ConversationPatch) error
	MarkCompletionRead(context.Context, string, CompletionPosition) error
	UpdateSettings(context.Context, string, SettingsPatch) error
	SetDirectory(context.Context, string, string) error
	DeleteConversation(context.Context, string) error
	Submit(context.Context, string, SubmitInput) (SubmitResult, error)
	Steer(context.Context, string, string) (Message, error)
	InterruptTurn(context.Context, string, string) error
	AnswerInteraction(context.Context, string, string, InteractionStatus, string) error
	UpdateQueue(context.Context, string, *QueueAction) (Queue, error)

	// Delegation tools (9.3.27): each call verifies the caller's token first.
	ListDelegationTargets(context.Context, DelegationCaller) ([]DelegationTarget, error)
	CreateDelegation(context.Context, DelegationCaller, *DelegationInput) (Delegation, error)
	ReadDelegation(ctx context.Context, caller DelegationCaller, childID string) (Delegation, error)
	CancelDelegation(ctx context.Context, caller DelegationCaller, childID string) (Delegation, error)
}

// ImportPage returns provider-native sessions annotated with any existing BatonAI copy.
type ImportPage struct {
	Candidates []ImportCandidate
	NextCursor string
}

// ImportCandidate includes preview metadata and any existing copy.
type ImportCandidate struct {
	agentrun.NativeCandidate
	ImportedID string
}

// ImportBatch imports an explicit selection into an optional list project.
type ImportBatch struct {
	Provider  Provider
	SourceIDs []string
	ProjectID string
}

// ImportOutcome reports each requested source independently.
type ImportOutcome struct {
	SourceID       string
	ConversationID string
	Status         string
	Message        string
}
