// Package agentconversation owns local conversations, their event log and the submission queue.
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
	// ErrNoRunningTurn reports that conversation has no running turn.
	ErrNoRunningTurn = errs.New(201030, "no_running_turn", "conversation has no running turn")
	// ErrTurnLimit reports that concurrent turn limit reached.
	ErrTurnLimit = errs.New(201031, "turn_limit", "concurrent turn limit reached")
	// ErrTurnInterrupted reports that turn was interrupted.
	ErrTurnInterrupted = errs.New(201032, "turn_interrupted", "turn was interrupted")
	// ErrQueuePaused reports that previous turn ended without completing.
	ErrQueuePaused = errs.New(201040, "queue_paused", "previous turn ended without completing")
	// ErrDaemonRestarted reports that daemon restarted.
	ErrDaemonRestarted = errs.New(201041, "daemon_restarted", "daemon restarted")
)

// Conversation topics, events and resource values.
const (
	EventMessageCreated      = "message.created"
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
	RoleUser                 = "user"
	RoleAssistant            = "assistant"
	QueueResume              = "resume"
	QueueRemove              = "remove"
)

type (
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
	ID                      string    `json:"conversation_id"`
	ListSeq                 int64     `json:"list_seq"`
	Provider                Provider  `json:"provider"`
	Title                   string    `json:"title"`
	Cwd                     string    `json:"cwd"`
	Status                  string    `json:"status"`
	Archived                bool      `json:"archived"`
	QueueCount              int32     `json:"queue_count"`
	PendingInteractionCount int32     `json:"pending_interaction_count"`
	LastMessagePreview      string    `json:"last_message_preview"`
	CreatedAt               time.Time `json:"created_at"`
	UpdatedAt               time.Time `json:"updated_at"`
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
	Model           json.RawMessage `json:"model,omitempty"`
	ReasoningEffort json.RawMessage `json:"reasoning_effort,omitempty"`
	ServiceTier     json.RawMessage `json:"service_tier,omitempty"`
	PermissionMode  json.RawMessage `json:"permission_mode,omitempty"`
}

type (
	// Message is a conversation message.
	Message = agentrun.Message
	// Usage reports provider token usage.
	Usage = agentrun.Usage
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
}

// Queue carries submission order and a revision for concurrent mutations.
type Queue struct {
	Revision      int64    `json:"revision"`
	Paused        bool     `json:"paused"`
	Reason        *Reason  `json:"reason,omitempty"`
	SubmissionIDs []string `json:"submission_ids"`
}

type (
	// Event carries a cursor and type-specific payload.
	Event = agentrun.SessionEvent
	// TurnContent contains a turn and its resources.
	TurnContent = agentrun.TurnContent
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
	ListSeq       int64
	Conversations []Conversation
}

// CreateInput supplies the provider, working directory and initial settings.
type CreateInput struct {
	Provider Provider
	Cwd      string
	Settings SettingsPatch
}

// ConversationPatch updates selected summary attributes.
type ConversationPatch struct {
	Title    *string `json:"title,omitempty"`
	Archived *bool   `json:"archived,omitempty"`
}

// SubmitResult returns the durable submission and queue without waiting for agent delivery.
type SubmitResult struct {
	Submission Submission
	Queue      Queue
	Turn       *Turn
}

// QueueAction changes an existing queue revision.
type QueueAction struct {
	Type         string
	SubmissionID string
	Revision     int64
}

// Service queries and commands agent conversations. Mutations are serialized per database
// write transaction. Provider callbacks commit independently and push their committed state.
type Service interface {
	ListConversations(context.Context, int64) (ConversationList, error)
	GetConversation(context.Context, string, int32) (Snapshot, error)
	ListTurns(context.Context, string, int64, int32) (TurnPage, error)
	ListEvents(context.Context, string, int64, int32) (EventPage, error)
	GetQueue(context.Context, string) (QueueContent, error)
	CreateConversation(context.Context, CreateInput) (Conversation, error)
	UpdateConversation(context.Context, string, ConversationPatch) error
	UpdateSettings(context.Context, string, SettingsPatch) error
	SetDirectory(context.Context, string, string) error
	DeleteConversation(context.Context, string) error
	Submit(context.Context, string, string) (SubmitResult, error)
	Steer(context.Context, string, string) (Message, error)
	InterruptTurn(context.Context, string, string) error
	AnswerInteraction(context.Context, string, string, InteractionStatus, string) error
	UpdateQueue(context.Context, string, QueueAction) (Queue, error)
}
