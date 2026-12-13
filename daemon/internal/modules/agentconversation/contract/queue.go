package contract

import (
	"context"
	"encoding/json"
	"time"
)

// Queue limits.
const (
	// MaxQueued bounds visible (non-system) queued submissions per session.
	MaxQueued = 100
	// MaxItemBytes bounds one SubmitItem JSON.
	MaxItemBytes = 2 * 1024 * 1024
	// MaxItemFiles bounds the files of one SubmitItem.
	MaxItemFiles = 20
	// MaxRequestID bounds a client request ID.
	MaxRequestID = 128
	// MaxReferences bounds the distinct sessions referenced by one message.
	MaxReferences = 5
)

// Submission statuses.
const (
	SubmissionQueued   = "queued"
	SubmissionAttached = "attached"
	SubmissionRemoved  = "removed"
)

// Queue action types.
const (
	QueuePause   = "pause"
	QueueResume  = "resume"
	QueueRemove  = "remove"
	QueueReplace = "replace"
	QueueReorder = "reorder"
	QueueSendNow = "send_now"
)

// Submission is one durable queued input. Item is the normalized SubmitItem JSON; the private
// context of a system submission is never part of the resource.
type Submission struct {
	ID        string          `json:"submission_id"`
	Status    string          `json:"status"`
	Item      json.RawMessage `json:"item"`
	CreatedAt time.Time       `json:"created_at"`
	RequestID string          `json:"client_request_id,omitempty"`
}

// Queue is the revisioned order and pause state. SubmissionIDs lists every queued submission,
// system ones included; HiddenCount is how many of them are system submissions.
type Queue struct {
	HiddenCount          int64    `json:"hidden_count"`
	Revision             int64    `json:"revision"`
	Paused               bool     `json:"paused"`
	Reason               *Reason  `json:"reason,omitempty"`
	SubmissionIDs        []string `json:"submission_ids"`
	PrioritySubmissionID string   `json:"priority_submission_id,omitempty"`
}

// QueueContent includes the submissions referenced by Queue, in queue order.
type QueueContent struct {
	Queue       Queue
	Submissions []Submission
}

// QueueAction changes the queue at an expected revision. Item is the replacement SubmitItem JSON
// for replace; ExpectedTurnID is the running turn (or "") observed by send_now.
type QueueAction struct {
	Type           string
	SubmissionID   string
	Revision       int64
	SubmissionIDs  []string
	ExpectedTurnID string
	Item           string
}

// SubmitInput is a user submission. RequestID (≤128 characters) makes it exactly-once (B16).
type SubmitInput struct {
	Item      string
	RequestID string
}

// SubmitResult is the durable submission, the queue after it and the turn it opened, if any.
// Provider delivery happens after commit.
type SubmitResult struct {
	Submission Submission
	Queue      Queue
	Turn       *Turn
}

// QueueService backs the gateway's queue commands.
type QueueService interface {
	GetQueue(ctx context.Context, id string) (QueueContent, error)
	Submit(ctx context.Context, id string, input SubmitInput) (SubmitResult, error)
	Steer(ctx context.Context, id, item string) (Message, error)
	InterruptTurn(ctx context.Context, id, turnID string) error
	AnswerInteraction(ctx context.Context, id, interactionID string, status InteractionStatus, answerJSON string) error
	UpdateQueue(ctx context.Context, id string, action *QueueAction) (Queue, error)
}
