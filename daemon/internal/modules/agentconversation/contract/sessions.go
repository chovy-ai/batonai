package contract

import (
	"context"
	"time"

	"github.com/chovy-ai/batonai/shared/errs"
)

// Model-facing read limits.
const (
	MaxResultBytes = 64 * 1024
	MaxDetailBytes = 16 * 1024
	MaxSteps       = 50
)

// Session is the authoritative read model of one business session, given to hooks and other
// modules. Depth is derived: 0 for a main session, 1 when the parent is the root, otherwise 2.
// Archived is the root's value for a child. Home is the active native session's home ("" means
// the user's own provider directory). The counts are computed on read.
type Session struct {
	ID              string
	ParentSessionID string
	RootSessionID   string
	ParentItemID    string
	AgentID         string
	Kind            Kind
	Depth           int
	Provider        Provider
	Cwd             string
	Home            string
	Settings        Settings
	Title           string
	TitleState      string
	Pinned          bool
	Archived        bool
	RunningTurnID   string
	LastSeq         int64

	QueueCount          int32
	HiddenCount         int32
	PendingInteractions int32
	BackgroundTasks     int32
	CreatedAt           time.Time
}

// State is what delegation needs to decide whether to wake a parent and where a question goes.
// PauseCode is the queue's pause reason code (0 when unpaused or paused without a reason).
// InterruptedByRestart is true when the queue is paused with 202014 or the last turn ended with it.
type State struct {
	SessionID            string
	ParentSessionID      string
	RootSessionID        string
	Depth                int
	RootArchived         bool
	Running              bool
	RunningTurnID        string
	QueuePaused          bool
	PauseCode            int32
	InterruptedByRestart bool
}

// ChildInput creates a child session. delegation has already resolved the spec and validated Cwd
// outside the transaction; ID is caller-supplied and RootSessionID must equal the parent's root
// (or the parent itself when the parent is a main session).
type ChildInput struct {
	ID              string
	ParentSessionID string
	RootSessionID   string
	AgentID         string
	Provider        Provider
	Cwd             string
	Title           string
	Model           string
	ReasoningEffort string
	ServiceTier     string
	PermissionMode  PermissionMode
}

// Child identifies the created child and its entry item in the parent.
type Child struct {
	SessionID    string
	ParentItemID string
}

// Result is a turn's outcome and its last non-empty assistant text, bounded by MaxResultBytes.
type Result struct {
	Status TurnStatus `json:"status"`
	Error  *Reason    `json:"error,omitempty"`
	Text   string     `json:"text"`
}

// Step locates a top-level command, file_change or tool_call item of a turn.
type Step struct {
	ID       string     `json:"step_id"`
	Kind     ItemKind   `json:"kind"`
	Status   ItemStatus `json:"status"`
	Command  string     `json:"command,omitempty"`
	ExitCode *int       `json:"exit_code,omitempty"`
	Paths    []string   `json:"paths,omitempty"`
	Tool     string     `json:"tool,omitempty"`
}

// StepPage preserves item order and an exclusive continuation cursor.
type StepPage struct {
	Steps     []Step `json:"steps"`
	NextAfter string `json:"next_after,omitempty"`
}

// StepDetail is a step with bounded content (MaxDetailBytes per field).
type StepDetail struct {
	Step
	Output  string     `json:"output,omitempty"`
	Input   string     `json:"input,omitempty"`
	Result  string     `json:"result,omitempty"`
	Changes []FileEdit `json:"changes,omitempty"`
}

// SendInput is input from another module. Kind is "" or MessageKindDelegation (a system
// submission); Context is provider-only and never stored in a message or emitted. HoldReason
// pauses the queue with that reason instead of dispatching.
type SendInput struct {
	Text           string
	Files          []FileRef
	Paths          []PathRef
	Kind           string
	Context        string
	PermissionMode string
	HoldReason     *errs.Error
}

// SendResult identifies the durable submission and the turn it opened, if any.
type SendResult struct {
	SubmissionID string
	TurnID       string
}

// TokenIdentity is the session a valid tool token belongs to.
type TokenIdentity struct {
	SessionID string
	Kind      Kind
	AgentID   string
}

// SessionEventObserver receives a session's committed events after commit. It must return promptly.
type SessionEventObserver func(ctx context.Context, sessionID string, events []Event)

// BeforeDeleteHook runs inside the delete transaction with the session read before the delete.
// It writes only its own tables, deletes children through this module, and registers disk
// cleanup for after commit.
type BeforeDeleteHook func(ctx context.Context, session Session) error

// Sessions is the contract for delegation and memory. Reads have no side effects. Writes join the
// caller's store transaction (store.InTx), and provider IO happens only after commit. Registration
// methods are called at composition time only.
type Sessions interface {
	// Get reads one session; ErrNotFound when missing.
	Get(ctx context.Context, id string) (Session, error)
	// GetMany reads the existing sessions among ids, in the order of ids; missing ones are skipped.
	GetMany(ctx context.Context, ids []string) ([]Session, error)
	// ChildSessions lists direct children by creation time.
	ChildSessions(ctx context.Context, id string) ([]Session, error)
	// RecentChildCwds lists distinct cwds of child sessions, newest first.
	RecentChildCwds(ctx context.Context, limit int) ([]string, error)
	// State reads the wake and routing state of a session.
	State(ctx context.Context, id string) (State, error)
	// ListInteractions lists a session's interactions by creation time, optionally only pending ones.
	ListInteractions(ctx context.Context, sessionID string, pendingOnly bool) ([]Interaction, error)

	// ReadResult reads a turn's outcome; ErrTurnNotFound when the turn is not in the session.
	ReadResult(ctx context.Context, sessionID, turnID string) (Result, error)
	// ListSteps pages a turn's top-level steps after the step ID after (exclusive), at most MaxSteps.
	ListSteps(ctx context.Context, sessionID, turnID, after string, limit int32) (StepPage, error)
	// ReadStep reads one step; ErrStepNotFound when missing.
	ReadStep(ctx context.Context, sessionID, itemID string) (StepDetail, error)
	// ReadTurnMessages reads the messages of one turn for a card preview.
	ReadTurnMessages(ctx context.Context, sessionID, turnID string) ([]Message, error)

	// Send submits input; it dispatches like a user submission unless HoldReason is set.
	Send(ctx context.Context, sessionID string, input *SendInput) (SendResult, error)
	// Amend replaces a still-queued system submission; false when it is no longer queued.
	Amend(ctx context.Context, sessionID, submissionID string, input *SendInput) (bool, error)
	// Withdraw removes a still-queued system submission; false when it is no longer queued.
	Withdraw(ctx context.Context, sessionID, submissionID string) (bool, error)
	// ResumeQueue unpauses a session's queue and dispatches its next submission.
	ResumeQueue(ctx context.Context, sessionID string) error
	// DispatchHeld tries, after commit, to dispatch queued submissions of every session of agentID.
	DispatchHeld(ctx context.Context, agentID string) error

	// CreateChild creates a child under a parent with a running turn that has no interrupt request
	// (otherwise ErrNoRunningTurn) and adds its delegation entry item to the parent.
	CreateChild(ctx context.Context, input *ChildInput) (Child, error)
	// AddChildEntry adds a new immutable entry item for a re-dispatched child.
	AddChildEntry(ctx context.Context, parentID, childID string) (itemID string, err error)
	// CancelChild records a parent-requested stop (202016) of the child's turn without pausing its
	// queue; ErrDelegationNotFound when the child is not under parentID.
	CancelChild(ctx context.Context, parentID, childID, turnID string) error
	// DeleteChild deletes a child session and its descendants.
	DeleteChild(ctx context.Context, childID string) error
	// VerifyToken checks a session tool token; ErrInvalidSessionToken when it does not match.
	VerifyToken(ctx context.Context, sessionID, token string) (TokenIdentity, error)

	// ObserveEvents registers a post-commit observer of every session's events.
	ObserveEvents(fn SessionEventObserver)
	// BeforeDelete registers a hook run in registration order inside the delete transaction.
	BeforeDelete(fn BeforeDeleteHook)
	// RegisterCreation registers the creation hook; a second registration panics.
	RegisterCreation(hook CreationHook)
	// RegisterTurnSource registers the source of one slot; a second registration of a slot panics.
	RegisterTurnSource(slot TurnSlot, src TurnSource)
}

// TokenSubject is the credential subject of a session's tool token; one token per session is
// shared by every daemon-owned tool server.
func TokenSubject(sessionID string) string { return "session/" + sessionID }
