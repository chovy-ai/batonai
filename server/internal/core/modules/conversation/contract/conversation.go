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

	// CommandRetention keeps finished commands this long before maintenance deletes them (7.2).
	CommandRetention = 7 * 24 * time.Hour

	// OutboxTopicDispatchTurn asks flow to write the turn's command (payload fixed then) and push it.
	OutboxTopicDispatchTurn = "conversation.dispatch_turn"
	OutboxTopicTurnEnded    = "conversation.turn_ended"
	// OutboxTopicCommandCreated is the doorbell that asks flow to push pending commands (C22).
	OutboxTopicCommandCreated = "conversation.command_created"

	CommandKindTurn                = "turn"
	CommandKindSteer               = "steer"
	CommandKindRespond             = "respond"
	CommandKindInterrupt           = "interrupt"
	CommandKindStopBackgroundTasks = "stop_background_tasks"
	CommandKindClose               = "close"
	CommandKindSetPermissionMode   = "set_permission_mode"

	// TurnDispatchTimeout is how long a running turn may wait for its command before maintenance
	// fails it; the outbox gives up well before this.
	TurnDispatchTimeout = 5 * time.Minute

	CommandStatusPending   = "pending"
	CommandStatusDelivered = "delivered"
	CommandStatusClaimed   = "claimed"
	CommandStatusCancelled = "cancelled"

	// ClaimResultExecute tells the sandbox to run the turn; ClaimResultCancelled to drop it (C23).
	ClaimResultExecute   = "execute"
	ClaimResultCancelled = "cancelled"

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

	// Why a conversation was closed: its sandbox's persistent disk is gone (C27).
	CloseReasonSandboxReplaced = "sandbox_replaced"
	CloseReasonSandboxDeleted  = "sandbox_deleted"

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
	ErrCommandNotFound   = errs.New(303007, "cloud_conversation_command_not_found", "command not found for this sandbox")
	ErrTurnNotDispatched = errs.New(303008, "cloud_conversation_turn_not_dispatched", "turn could not be started on the sandbox")
	ErrClosed            = errs.New(303009, "cloud_conversation_closed", "conversation is closed because its sandbox was replaced or deleted")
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
	// ClosedAt is set when the conversation can no longer continue (CloseReason says why).
	ClosedAt    *time.Time
	CloseReason string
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

// Command is one immutable command for the sandbox's local queue (C21, C22). Payload is the JSON of
// the executor request(s) for Kind, fixed when the command was written.
type Command struct {
	ID              string
	WorkspaceID     string
	ConversationID  string
	SandboxID       string
	Seq             int64
	Kind            string
	TurnID          string
	NativeSessionID string
	Payload         string
	Status          string
	CreatedAt       time.Time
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
	// Delete removes the conversation and writes a close command for its active native session.
	Delete(ctx context.Context, workspaceID, conversationID string) error

	Submit(ctx context.Context, in *SubmitInput) (SubmitResult, error)
	// Steer records a steered user message on the running turn and writes a steer command.
	Steer(ctx context.Context, workspaceID, conversationID, text string) (messageID string, err error)
	// Interrupt ends the running turn at once when its command is not claimed yet (cancelling the
	// command); otherwise it writes an interrupt command and the turn ends when the sandbox reports.
	Interrupt(ctx context.Context, workspaceID, conversationID string) error
	// RespondInteraction records the user's answer and writes a respond command.
	RespondInteraction(ctx context.Context, in *RespondInteractionInput) error
	// StopBackgroundTasks writes a stop_background_tasks command for the active native session.
	StopBackgroundTasks(ctx context.Context, workspaceID, conversationID string, taskRefs []string) error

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

	// CreateTurnCommand writes the running turn's command once and returns its sandbox; empty when
	// the turn is no longer running (for example interrupted before its command was written).
	CreateTurnCommand(ctx context.Context, conversationID, turnID string) (sandboxID string, err error)
	// ListPendingCommands returns commands for sandboxID not yet acknowledged, oldest first.
	ListPendingCommands(ctx context.Context, sandboxID string, limit int) ([]Command, error)
	// MarkCommandsDelivered moves the sandbox's pending commands with these ids to delivered.
	MarkCommandsDelivered(ctx context.Context, sandboxID string, ids []string) error
	// ClaimCommand claims a turn command before execution. A repeated claim executes again only
	// from the same executor instance while the turn still runs (the executor deduplicates Send).
	ClaimCommand(ctx context.Context, sandboxID, commandID, instanceID string) (string, error)
	// FailTurnCommand ends a claimed turn whose Open or Send the executor rejected.
	FailTurnCommand(ctx context.Context, sandboxID, commandID string, code int64, msg string) error
	// FailUndispatchedTurns fails running turns whose command was not written within TurnDispatchTimeout.
	FailUndispatchedTurns(ctx context.Context) (int64, error)
	// CloseSandboxConversations closes the sandbox's conversations created before createdBefore
	// (C27): unclaimed commands are cancelled, a running turn is interrupted, the queue is cleared,
	// and later writes return ErrClosed. Idempotent; returns how many it closed.
	CloseSandboxConversations(ctx context.Context, sandboxID string, createdBefore time.Time, reason string) (int, error)
	PrepareTitleGeneration(ctx context.Context, conversationID string) (TitlePlan, error)
	ApplyGeneratedTitle(ctx context.Context, conversationID, title string) error
	PurgeExpiredEvents(ctx context.Context) (int64, error)
}
