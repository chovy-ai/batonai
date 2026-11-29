package contract

import (
	"context"
	"encoding/json"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"

	"github.com/chovy-ai/batonai/shared/errs"
)

var (
	// ErrInvalidItem reports that invalid submission content.
	ErrInvalidItem = errs.New(201003, "invalid_submit_item", "invalid submission content")
	// ErrQueueFull reports that queue is full.
	ErrQueueFull = agentrun.ErrQueueFull
	// ErrQueueRevisionMismatch reports that queue revision does not match.
	ErrQueueRevisionMismatch = agentrun.ErrQueueRevisionMismatch
	// ErrSubmissionNotQueued reports that submission is no longer queued.
	ErrSubmissionNotQueued = agentrun.ErrSubmissionNotQueued
	// ErrQueueTransition reports a pending handoff to a selected queued submission.
	ErrQueueTransition = agentrun.ErrQueueTransition
	// ErrQueuePaused reports that previous turn ended without completing.
	ErrQueuePaused = agentrun.ErrQueuePaused
)

// Submission statuses, queue action verbs, and wake submission kind.
const (
	// MaxQueued is the runtime submission limit shared by owner admission checks.
	MaxQueued          = agentrun.MaxQueued
	SubmissionQueued   = agentrun.SubmissionQueued
	SubmissionAttached = agentrun.SubmissionAttached
	SubmissionRemoved  = agentrun.SubmissionRemoved
	QueueResume        = agentrun.QueueResume
	QueueRemove        = agentrun.QueueRemove
	QueueReplace       = agentrun.QueueReplace
	QueuePause         = agentrun.QueuePause
	QueueReorder       = agentrun.QueueReorder
	QueueSendNow       = agentrun.QueueSendNow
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
type Submission = agentrun.Submission

// Queue carries submission order and a revision for concurrent mutations.
type Queue = agentrun.Queue

// QueueContent includes the resources referenced by Queue.
type QueueContent = agentrun.QueueContent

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
type QueueAction = agentrun.QueueAction

// QueueService manages submissions, steering, turn interruption, interactions, and queue mutations.
type QueueService interface {
	GetQueue(context.Context, string) (QueueContent, error)
	Submit(context.Context, string, SubmitInput) (SubmitResult, error)
	Steer(context.Context, string, string) (Message, error)
	InterruptTurn(context.Context, string, string) error
	AnswerInteraction(context.Context, string, string, InteractionStatus, string) error
	UpdateQueue(context.Context, string, *QueueAction) (Queue, error)
}

// TurnRequest passes queued input and its trigger through the owner boundary.
type TurnRequest = agentrun.TurnRequest

// TurnTrigger identifies why preparation runs.
type TurnTrigger = agentrun.TurnTrigger

// QueueState is the runtime queue summary.
type QueueState = agentrun.QueueState

// QueueResult carries a queue change and its events.
type QueueResult = agentrun.QueueResult

// TakeResult carries the removed queued submission.
type TakeResult = agentrun.TakeResult

// RuntimeSubmitInput is the validated input accepted by the runtime.
type RuntimeSubmitInput = agentrun.SubmitInput

// RuntimeSubmitResult is the durable runtime acceptance.
type RuntimeSubmitResult = agentrun.SubmitResult
