// Package agentconversation owns local conversations, their event log and the submission queue.
package agentconversation

import (
	"context"
	"encoding/json"
	"fmt"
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

// Reason is a persisted business failure.
type Reason struct {
	Code int32  `json:"code"`
	Msg  string `json:"msg"`
}

// Settings is the current provider configuration.
type Settings struct {
	Model           string         `json:"model"`
	ReasoningEffort string         `json:"reasoning_effort"`
	ServiceTier     string         `json:"service_tier"`
	PermissionMode  PermissionMode `json:"permission_mode"`
}

// SettingsPatch updates only supplied settings.
type SettingsPatch struct {
	Model           *string
	ReasoningEffort *string
	ServiceTier     *string
	PermissionMode  *string
}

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

// FileRef describes a stored file as attached to a message.
type FileRef struct {
	ID       string `json:"file_id"`
	Name     string `json:"name"`
	MimeType string `json:"mime_type"`
	Size     int64  `json:"size"`
}

// PathRef describes a file or directory that remains at its local path.
type PathRef struct {
	Path string `json:"path"`
	Kind string `json:"kind"`
}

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

// Message stores a user's text and references, or one completed assistant text item.
type Message struct {
	ID           string    `json:"message_id"`
	TurnID       string    `json:"turn_id"`
	Role         string    `json:"role"`
	SubmissionID string    `json:"submission_id"`
	Text         string    `json:"text"`
	Files        []FileRef `json:"files"`
	Paths        []PathRef `json:"paths"`
	Steered      bool      `json:"steered"`
	CreatedAt    time.Time `json:"created_at"`
}

// Usage reports provider token usage when it is available.
type Usage = agentrun.Usage

// Turn is the status resource for a single round of provider work.
type Turn struct {
	ID          string              `json:"turn_id"`
	Index       int64               `json:"index"`
	Status      agentrun.TurnStatus `json:"status"`
	Reason      *Reason             `json:"reason,omitempty"`
	Usage       *Usage              `json:"usage,omitempty"`
	StartedAt   time.Time           `json:"started_at"`
	CompletedAt *time.Time          `json:"completed_at,omitempty"`
}

// Interaction holds the full request and its current answer when available.
type Interaction struct {
	ID         string                     `json:"interaction_id"`
	TurnID     string                     `json:"turn_id"`
	ItemID     string                     `json:"item_id"`
	Kind       agentrun.InteractionKind   `json:"kind"`
	Status     agentrun.InteractionStatus `json:"status"`
	Detached   bool                       `json:"detached"`
	CreatedAt  time.Time                  `json:"created_at"`
	ResolvedAt *time.Time                 `json:"resolved_at"`
	Request    json.RawMessage            `json:"request"`
	Answer     json.RawMessage            `json:"answer"`
}

// MarshalJSON writes the pending interaction's unresolved timestamp as an empty wire value.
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

// Event carries the conversation cursor and its type-specific JSON payload.
type Event struct {
	Seq       int64           `json:"seq"`
	TurnID    string          `json:"turn_id"`
	TurnSeq   int64           `json:"turn_seq"`
	ItemID    string          `json:"item_id"`
	Type      string          `json:"type"`
	Final     bool            `json:"final"`
	CreatedAt time.Time       `json:"created_at"`
	FirstSeq  int64           `json:"first_seq"`
	FirstAt   *time.Time      `json:"first_at"`
	Payload   json.RawMessage `json:"payload"`
}

// TurnContent includes the current interactions even for completed turns.
type TurnContent struct {
	Turn         Turn
	Messages     []Message
	Events       []Event
	Interactions []Interaction
}

// Snapshot describes a consistent read transaction.
type Snapshot struct {
	Conversation Conversation
	Settings     Settings
	Turns        TurnPage
	Queue        QueueContent
	LastSeq      int64
}

// TurnPage contains results in ascending turn order.
type TurnPage struct {
	Turns         []TurnContent
	HasOlderTurns bool
}

// EventPage carries a page and the cursor at the time it was read.
type EventPage struct {
	Events  []Event
	LastSeq int64
}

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
