package contract

import (
	"context"
	"encoding/json"
	"time"

	"github.com/chovy-ai/batonai/shared/errs"
)

var (
	// ErrInvalidItem reports that invalid submission content.
	ErrInvalidItem = errs.New(201003, "invalid_submit_item", "invalid submission content")
	// ErrQueueFull reports that queue is full.
	ErrQueueFull = errs.New(201004, "queue_full", "queue is full")
	// ErrQueueRevisionMismatch reports that queue revision does not match.
	ErrQueueRevisionMismatch = errs.New(201005, "queue_revision_mismatch", "queue revision does not match")
	// ErrSubmissionNotQueued reports that submission is no longer queued.
	ErrSubmissionNotQueued = errs.New(201006, "submission_not_queued", "submission is no longer queued")
	// ErrQueueTransition reports a pending handoff to a selected queued submission.
	ErrQueueTransition = errs.New(201010, "queue_transition", "the queue is switching to a selected submission")
	// ErrQueuePaused reports that previous turn ended without completing.
	ErrQueuePaused = errs.New(201040, "queue_paused", "previous turn ended without completing")
)

// Submission statuses, queue action verbs, and wake submission kind.
const (
	SubmissionQueued   = "queued"
	SubmissionAttached = "attached"
	SubmissionRemoved  = "removed"
	QueueResume        = "resume"
	QueueRemove        = "remove"
	QueueReplace       = "replace"
	QueuePause         = "pause"
	QueueReorder       = "reorder"
	QueueSendNow       = "send_now"
	// KindDelegation marks the submission and message that wake a parent after its delegation ends (9.3.27).
	KindDelegation = "delegation"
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

// QueueContent includes the resources referenced by Queue.
type QueueContent struct {
	Queue       Queue
	Submissions []Submission
}

// SubmitInput optionally correlates retries with the durable submission that first accepted them.
type SubmitInput struct {
	Item      string
	RequestID string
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
	// Item is validated user input for replace; the submission identity and position are preserved.
	Item string
}

// QueueService manages submissions, steering, turn interruption, interactions, and queue mutations.
type QueueService interface {
	GetQueue(context.Context, string) (QueueContent, error)
	Submit(context.Context, string, SubmitInput) (SubmitResult, error)
	Steer(context.Context, string, string) (Message, error)
	InterruptTurn(context.Context, string, string) error
	AnswerInteraction(context.Context, string, string, InteractionStatus, string) error
	UpdateQueue(context.Context, string, *QueueAction) (Queue, error)
}
