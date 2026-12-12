package contract

import (
	"context"
	"encoding/json"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	"github.com/chovy-ai/batonai/shared/errs"
)

var (
	// ErrSessionNotFound reports a missing session or a session belonging to another agent.
	ErrSessionNotFound = errs.New(206018, "agent_session_not_found", "agent session not found")
	// ErrDirectoryLocked rejects changing the directory after a session starts.
	ErrDirectoryLocked = errs.New(206019, "agent_session_directory_locked", "agent session directory is locked")
	// ErrInteractionNotPending reports that the interaction cannot accept an answer.
	ErrInteractionNotPending = errs.New(206021, "agent_session_interaction_not_pending", "interaction is no longer pending")
	// ErrInvalidAnswer reports that the answer does not match the interaction.
	ErrInvalidAnswer = errs.New(206022, "agent_session_invalid_interaction_answer", "interaction answer is invalid")
	// ErrChildSessionProtected rejects deleting or archiving an owned sub-task directly.
	ErrChildSessionProtected = errs.New(206025, "agent_child_session_protected", "a sub-task session follows its parent")
)

const (
	// TopicAgentSessions publishes changes to agent session summaries.
	TopicAgentSessions = "agent-sessions"
	// PushAgentSessions identifies committed summary changes.
	PushAgentSessions = "agent_sessions.updated"
	// PushAgentSessionDeleted identifies committed deletions.
	PushAgentSessionDeleted = "agent_session.deleted"
	// PushAgentSessionEvents identifies committed events from a session.
	PushAgentSessionEvents = "agent_session.events"
)

// Durable session event type names observed by the agent module.
const (
	EventMessageCreated       = agentrun.EventMessageCreated
	EventTurnCompleted        = string(agentrun.EventTurnCompleted)
	EventInteractionRequested = string(agentrun.EventInteractionRequested)
	EventInteractionResolved  = string(agentrun.EventInteractionResolved)
)

// Interaction kind names used when resuming detached interactions.
const (
	InteractionApproval = string(agentrun.InteractionApproval)
	InteractionQuestion = string(agentrun.InteractionQuestion)
)

// SessionKey names a session in its owning agent.
type SessionKey struct{ AgentID, SessionID string }

// Session is the agent session summary and its current execution state.
type Session struct {
	RuntimeSessionID    string    `json:"-"`
	Source              string    `json:"source"`
	ID                  string    `json:"agent_session_id"`
	AgentID             string    `json:"agent_id"`
	Title               string    `json:"title"`
	Archived            bool      `json:"archived"`
	LastMessagePreview  string    `json:"last_message_preview"`
	ListSeq             int64     `json:"list_seq"`
	CreatedAt           time.Time `json:"created_at"`
	UpdatedAt           time.Time `json:"updated_at"`
	Provider            Provider  `json:"provider"`
	Cwd                 string    `json:"cwd"`
	Settings            Settings  `json:"settings"`
	ActiveTurnID        string    `json:"active_turn_id"`
	LastSeq             int64     `json:"last_seq"`
	PendingInteractions int32     `json:"pending_interactions"`
}

// SessionPatch updates the title or archived flag.
type SessionPatch struct {
	Title    *string
	Archived *bool
}

// SessionPage contains a consistent view of summaries and the list cursor.
type SessionPage struct {
	Sessions []Session
	ListSeq  int64
}

// Settings holds a session's provider configuration.
type Settings = agentrun.Settings

// TurnPage contains history in the provider-neutral session format.
type TurnPage = agentrun.TurnPage

// EventPage contains ordered session events.
type EventPage = agentrun.EventPage

// Turn is a session turn.
type Turn = agentrun.Turn

// TurnContent includes a turn's messages, events and interactions.
type TurnContent = agentrun.TurnContent

// Message is an input message recorded in the session.
type Message = agentrun.Message

// SessionEvent is a durable event in a session.
type SessionEvent = agentrun.SessionEvent

// SessionInteraction is a pending or resolved interaction.
type SessionInteraction = agentrun.SessionInteraction

// FileRef identifies an uploaded file for a message.
type FileRef = agentrun.FileRef

// PathRef identifies a path for a message.
type PathRef = agentrun.PathRef

// SessionInput is the visible text and attachments submitted by a user.
type SessionInput struct {
	Text  string
	Files []FileRef
	Paths []PathRef
}

// SessionEventObserver receives committed session events after the agent transaction commits.
// Observers must return promptly without performing synchronous network I/O.
type SessionEventObserver func(ctx context.Context, agentID, sessionID, runtimeSessionID string, events []SessionEvent)

// SessionService owns the lazy sessions associated with an agent. Mutations
// check ownership and archival and publish only after the transaction commits.
type SessionService interface {
	CreateSession(context.Context, string, string) (Session, error)
	CreateIMSession(context.Context, string, string, bool) (Session, error)
	ListSessions(context.Context, string, bool, int64) (SessionPage, error)
	GetSession(context.Context, SessionKey) (Session, error)
	GetSnapshot(context.Context, SessionKey, int32) (SessionSnapshot, error)
	ListTurns(context.Context, SessionKey, int64, int32) (TurnPage, error)
	ListEvents(context.Context, SessionKey, int64, int32) (EventPage, error)
	UpdateSession(context.Context, SessionKey, SessionPatch) (Session, error)
	UpdateSettings(context.Context, SessionKey, SettingsPatch) (Session, error)
	SetDirectory(context.Context, SessionKey, string) (Session, error)
	DeleteSession(context.Context, SessionKey) error
	Submit(context.Context, SessionKey, json.RawMessage, string) (SubmitResult, error)
	GetQueue(context.Context, SessionKey) (QueueContent, error)
	UpdateQueue(context.Context, SessionKey, *QueueAction) (QueueResult, error)
	CreateChildSession(context.Context, *ChildSessionInput) (Session, error)
	CancelChildSession(context.Context, SessionKey, string) error
	DeleteChildSession(context.Context, SessionKey) error
	SessionByRuntimeID(context.Context, string) (Session, error)
	BeforeDelete(func(context.Context, string) error)
	Steer(context.Context, SessionKey, string, *SessionInput) (Message, error)
	Interrupt(context.Context, SessionKey, string) error
	AnswerInteraction(context.Context, SessionKey, string, string, string) error
	ObserveEvents(SessionEventObserver)
}

// Sources distinguish user chats, delegated work and retained IM sessions.
const (
	SourceChat       = "chat"
	SourceDelegation = "delegation"
	SourceIM         = "im"
	SourceIMGroup    = "im_group"
)

type (
	// SubmitResult reports durable acceptance with an optional dispatched turn.
	SubmitResult = agentrun.SubmitResult
	// Submission retains the owner's opaque queued input.
	Submission = agentrun.Submission
	// Queue describes revisioned pending input state.
	Queue = agentrun.Queue
	// QueueContent contains queue state and its pending submissions.
	QueueContent = agentrun.QueueContent
	// QueueResult reports a queue mutation and its events.
	QueueResult = agentrun.QueueResult
	// QueueAction describes a revision-checked queue command.
	QueueAction = agentrun.QueueAction
	// RuntimeSubmitInput carries visible input and private context into the runtime.
	RuntimeSubmitInput = agentrun.SubmitInput
	// TurnRequest identifies the queued submission being prepared.
	TurnRequest = agentrun.TurnRequest
)

// ChildSessionInput creates a session under the parent runtime session in its transaction.
type ChildSessionInput struct {
	AgentID         string
	ParentSessionID string
	Title           string
	Cwd             string
	PermissionMode  agentrun.PermissionMode
}

// ToolLaunch carries composition-time tool configuration without a dependency on its owner.
type ToolLaunch struct {
	Name         string
	Args         []string
	Tools        []string
	TokenPrefix  string
	Instructions string
	Mentions     func(json.RawMessage) string
}

// SessionSnapshot is read under one transaction so replay starts after all included resources.
type SessionSnapshot struct {
	Session Session
	Turns   TurnPage
	Queue   QueueContent
	LastSeq int64
}
