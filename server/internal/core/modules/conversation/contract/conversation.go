// Package contract defines cloud agent conversations, turns, items, queues, execution event ingestion, and recovery.
package contract

import (
	"context"
	"time"

	"github.com/chovy-ai/batonai/shared/errs"
)

// Domain constants (authoritative per AGENTS.md & C8).
const (
	// RouterInstructions is the built-in Phase 1 assistant system prompt (§7.1).
	RouterInstructions = "You are BatonAI, the user's main assistant. Help the user plan, coordinate, and complete work clearly and accurately."

	EventRetention = 24 * time.Hour

	OutboxTopicDispatchTurn  = "conversation.dispatch_turn"
	OutboxTopicTurnEnded     = "conversation.turn_ended"
	OutboxTopicInterruptTurn = "conversation.interrupt_turn"
	OutboxTopicCloseNative   = "conversation.close_native"

	TurnStatusRunning     = "running"
	TurnStatusCompleted   = "completed"
	TurnStatusInterrupted = "interrupted"
	TurnStatusFailed      = "failed"

	NativeStatusPending = "pending"
	NativeStatusActive  = "active"
	NativeStatusRetired = "retired"

	NativeReasonInitial      = "initial"
	NativeReasonRecovery     = "recovery"
	NativeReasonConfigChange = "config_change"

	ItemStatusInProgress = "in_progress"
	ItemStatusCompleted  = "completed"
	ItemStatusFailed     = "failed"
	ItemStatusDeclined   = "declined"
	ItemStatusCancelled  = "cancelled"

	InteractionStatusPending   = "pending"
	InteractionStatusApproved  = "approved"
	InteractionStatusDeclined  = "declined"
	InteractionStatusAnswered  = "answered"
	InteractionStatusCancelled = "cancelled"

	SubmissionStatusQueued  = "queued"
	SubmissionStatusRunning = "running"
	SubmissionStatusDone    = "done"

	TitleStatePending    = "pending"
	TitleStateGenerating = "generating"
	TitleStateGenerated  = "generated"
	TitleStateManual     = "manual"

	CodeResumeRejected  int64 = 202001
	CodeDaemonRestarted int64 = 202014
)

// Business error codes (prefix 303 registered in shared/errs/prefixes.json).
var (
	ErrNotFound          = errs.New(303001, "cloud_conversation_not_found", "conversation not found")
	ErrPermissionDenied  = errs.New(303002, "cloud_conversation_permission_denied", "caller is not permitted to access this conversation")
	ErrInvalidArgument   = errs.New(303003, "cloud_conversation_invalid_argument", "invalid conversation request")
	ErrNoRunningTurn     = errs.New(303004, "cloud_conversation_no_running_turn", "conversation has no running turn")
	ErrInteractionClosed = errs.New(303005, "cloud_conversation_interaction_closed", "interaction has already been resolved")
	ErrQueuePaused       = errs.New(303006, "cloud_conversation_queue_paused", "conversation queue is paused")
)

// Conversation summarizes one cloud agent conversation session.
type Conversation struct {
	ID                    string
	WorkspaceID           string
	SandboxID             string
	Provider              string
	Cwd                   string
	Model                 string
	ReasoningEffort       string
	Speed                 string
	PermissionMode        string
	ActiveNativeSessionID string
	LastSeq               int64
	ReportInstanceID      string
	AckedReportSeq        int64
	Title                 string
	TitleState            string
	Pinned                bool
	Archived              bool
	RunningTurnID         string
	QueuePaused           bool
	QueueErrorCode        int64
	QueueErrorMsg         string
	QueuedCount           int32
	CreatedAt             time.Time
	LastTurnSentAt        *time.Time
	CompletedTurnID       string
	CompletionSeq         int64
	ReadCompletionSeq     int64
}

// Turn records one execution turn inside a conversation.
type Turn struct {
	ID                string
	WorkspaceID       string
	ConversationID    string
	Seq               int64
	NativeSessionID   string
	InstanceID        string
	Status            string
	ErrorCode         int64
	ErrorMsg          string
	InputTokens       int64
	CachedInputTokens int64
	OutputTokens      int64
	ReasoningTokens   int64
	CostUSD           float64
	StartedAt         time.Time
	EndedAt           *time.Time
}

// TurnItem is one structured output item produced within a turn.
type TurnItem struct {
	ConversationID string
	ItemID         string
	TurnID         string
	Seq            int64
	Kind           string
	Status         string
	PayloadJSON    string
	UpdatedAt      time.Time
}

// Event is one durable change-log entry ordered by per-conversation seq.
type Event struct {
	ConversationID string
	Seq            int64
	TurnID         string
	ItemID         string
	Type           string
	PayloadJSON    string
	CreatedAt      time.Time
}

// CreateInput creates a new cloud conversation bound to a sandbox.
type CreateInput struct {
	WorkspaceID     string
	UserID          string
	SandboxID       string
	Provider        string
	Cwd             string
	Model           string
	ReasoningEffort string
	Speed           string
	PermissionMode  string
	Title           string
}

// UpdateInput patches conversation metadata or runtime defaults.
type UpdateInput struct {
	WorkspaceID       string
	ConversationID    string
	Title             *string
	Pinned            *bool
	Archived          *bool
	Provider          *string
	Model             *string
	ReasoningEffort   *string
	Speed             *string
	PermissionMode    *string
	ReadCompletionSeq *int64
}

// SubmitInput enqueues a user prompt and starts a turn immediately when idle.
type SubmitInput struct {
	WorkspaceID     string
	ConversationID  string
	Text            string
	Compact         bool
	Model           string
	ReasoningEffort string
	Speed           string
}

// SubmitResult reports whether the input started immediately or was queued.
type SubmitResult struct {
	SubmissionID string
	TurnID       string
	Queued       bool
}

// SteerTarget returns the active native session and message ID prepared for Steer.
type SteerTarget struct {
	WorkspaceID     string
	SandboxID       string
	NativeSessionID string
	MessageID       string
	Text            string
}

// InterruptTarget returns the active native session and turn ID to interrupt.
type InterruptTarget struct {
	WorkspaceID     string
	SandboxID       string
	NativeSessionID string
	TurnID          string
}

// RespondInteractionInput records a user response to a pending interaction.
type RespondInteractionInput struct {
	WorkspaceID    string
	ConversationID string
	InteractionID  string
	Status         string
	Scope          string
	Answers        map[string][]string
	Msg            string
}

// RespondInteractionTarget identifies the sandbox target to forward a recorded response.
type RespondInteractionTarget struct {
	WorkspaceID     string
	SandboxID       string
	NativeSessionID string
	InteractionID   string
	Status          string
	Scope           string
	Answers         map[string][]string
	Msg             string
}

// BackgroundTasksTarget identifies the sandbox target for StopBackgroundTasks.
type BackgroundTasksTarget struct {
	WorkspaceID     string
	SandboxID       string
	NativeSessionID string
	TaskRefs        []string
}

// DeleteResult returns any active native session that flow should close on the sandbox.
type DeleteResult struct {
	WorkspaceID     string
	SandboxID       string
	NativeSessionID string
}

// SessionFloor is sent in Hello frames to communicate the executor's earliest held sequence.
type SessionFloor struct {
	ConversationID string
	FirstHeldSeq   int64
}

// SessionCursor is returned in Resume and Ack frames.
type SessionCursor struct {
	ConversationID string
	AckedSeq       int64
	Rejected       bool
}

// ExecutionEvent is one event received from the sandbox WebSocket uplink.
type ExecutionEvent struct {
	NativeSessionID string
	TurnID          string
	Type            string
	PayloadJSON     string
}

// SessionEvents is a contiguous sequence of events for one conversation.
type SessionEvents struct {
	ConversationID string
	FirstSeq       int64
	Events         []ExecutionEvent
}

// TurnDispatchPlan contains everything flow needs to wake, open, and send a turn to the sandbox.
type TurnDispatchPlan struct {
	WorkspaceID     string
	SandboxID       string
	ConversationID  string
	TurnID          string
	NativeSessionID string
	NeedOpen        bool
	RetiredNativeID string
	Provider        string
	Cwd             string
	Home            string
	Model           string
	ReasoningEffort string
	Speed           string
	PermissionMode  string
	NativeRef       string
	Text            string
	Compact         bool
	Instructions    string
	HandoffContext  string
}

// TitlePlan contains the prompt text and target sandbox to synthesize a conversation title.
type TitlePlan struct {
	Needed         bool
	WorkspaceID    string
	SandboxID      string
	ConversationID string
	Provider       string
	Model          string
	PromptText     string
}

// Service is the contract exposed by server/internal/core/modules/conversation.
type Service interface {
	Create(ctx context.Context, in *CreateInput) (Conversation, error)
	List(ctx context.Context, workspaceID string, includeArchived bool, limit int) ([]Conversation, error)
	Get(ctx context.Context, workspaceID, conversationID string) (Conversation, error)
	Update(ctx context.Context, in *UpdateInput) (Conversation, error)
	Delete(ctx context.Context, workspaceID, conversationID string) (DeleteResult, error)

	Submit(ctx context.Context, in *SubmitInput) (SubmitResult, error)
	PrepareSteer(ctx context.Context, workspaceID, conversationID, text string) (SteerTarget, error)
	PrepareInterrupt(ctx context.Context, workspaceID, conversationID string) (InterruptTarget, error)
	RecordInteractionResponse(ctx context.Context, in *RespondInteractionInput) (RespondInteractionTarget, error)
	PrepareStopBackgroundTasks(ctx context.Context, workspaceID, conversationID string, taskRefs []string) (BackgroundTasksTarget, error)

	ListTurns(ctx context.Context, workspaceID, conversationID string) ([]Turn, error)
	ListItems(ctx context.Context, workspaceID, conversationID, turnID string) ([]TurnItem, error)
	GetItem(ctx context.Context, workspaceID, conversationID, itemID string) (TurnItem, error)
	ListEvents(ctx context.Context, workspaceID, conversationID string, afterSeq int64, limit int) ([]Event, error)
	ResumeQueue(ctx context.Context, workspaceID, conversationID string) (string, error)
	ClearQueue(ctx context.Context, workspaceID, conversationID string) error
	SetProviderPermission(ctx context.Context, workspaceID, userID, provider, mode string) error

	HandleHello(ctx context.Context, sandboxID, instanceID string, floors []SessionFloor) ([]SessionCursor, error)
	HandleEvents(ctx context.Context, sandboxID, instanceID string, sessions []SessionEvents) ([]SessionCursor, error)
	RecoverExecutorRestart(ctx context.Context, sandboxID, newInstanceID string) error

	PrepareTurnDispatch(ctx context.Context, conversationID, turnID string) (TurnDispatchPlan, error)
	RecordTurnDispatched(ctx context.Context, conversationID, turnID, instanceID string) error
	FailTurnDispatch(ctx context.Context, conversationID, turnID string, errorCode int64, errorMsg string) error
	PrepareTitleGeneration(ctx context.Context, conversationID string) (TitlePlan, error)
	ApplyGeneratedTitle(ctx context.Context, conversationID, title string) error
	PurgeExpiredEvents(ctx context.Context) (int64, error)
}
