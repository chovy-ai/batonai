// Package agent defines the provider-neutral contract for coding-agent sessions.
//
// Inputs are session specs, user input and responses to requests; outputs are ordered events
// delivered to one Sink per session. Each provider (Claude Code, Codex, the dev-only scripted
// adapter) is an internal strategy of the implementation; callers only choose a Kind. Native
// session and turn references are opaque: callers store them and pass them back unchanged.
//
// Concurrency: Provider methods are safe for concurrent use. Sink callbacks for one session run
// sequentially on a platform goroutine; a callback must not wait for another Provider call on
// the same session to finish, because the session's output is not read while its queue is full.
// Errors: methods wrap the cause with context; ErrBusy, ErrUnknownSession, ErrUnavailable and
// ErrInvalid identify conditions callers handle. A Sink error or panic fails only that session.
package agent

import (
	"context"
	"errors"
)

// Kind selects a provider.
type Kind string

// Known provider kinds.
const (
	KindClaude   Kind = "claude"
	KindCodex    Kind = "codex"
	KindScripted Kind = "scripted" // dev builds only
)

// Permission is a neutral permission level mapped by each provider.
type Permission string

// Permission levels.
const (
	PermissionDefault    Permission = "default"     // pass nothing; the provider's own settings apply
	PermissionAuto       Permission = "auto"        // the provider reviews actions automatically
	PermissionFullAccess Permission = "full_access" // everything is allowed
)

// EventType identifies an Event's payload.
type EventType string

// Event types.
const (
	EventSessionReady     EventType = "session.ready" // NativeRef is known or changed
	EventTurnStarted      EventType = "turn.started"
	EventItemStarted      EventType = "item.started"
	EventItemDelta        EventType = "item.delta" // coalesced text appended to an item
	EventItemCompleted    EventType = "item.completed"
	EventRequestCreated   EventType = "request.created"   // approval or question
	EventRequestWithdrawn EventType = "request.withdrawn" // withdrawn by the provider
	EventTurnEnded        EventType = "turn.ended"
	EventSessionExited    EventType = "session.exited" // the process exited unexpectedly or a fork failed
)

// ItemKind classifies an item.
type ItemKind string

// Item kinds.
const (
	ItemAgentText  ItemKind = "agent_text"
	ItemReasoning  ItemKind = "reasoning"
	ItemCommand    ItemKind = "command"
	ItemFileChange ItemKind = "file_change"
	ItemToolCall   ItemKind = "tool_call"
	ItemUserInput  ItemKind = "user_input"
)

// ItemStatus is an item's progress.
type ItemStatus string

// Item statuses.
const (
	ItemInProgress ItemStatus = "in_progress"
	ItemCompleted  ItemStatus = "completed"
	ItemFailed     ItemStatus = "failed"
	ItemDeclined   ItemStatus = "declined"
)

// TurnStatus is how a turn ended.
type TurnStatus string

// Turn statuses.
const (
	TurnCompleted   TurnStatus = "completed"
	TurnInterrupted TurnStatus = "interrupted"
	TurnFailed      TurnStatus = "failed"
)

// RequestKind distinguishes approvals from questions.
type RequestKind string

// Request kinds.
const (
	RequestApproval RequestKind = "approval"
	RequestQuestion RequestKind = "question"
)

// Scope is how long an approval applies.
type Scope string

// Approval scopes. An empty Scope means ScopeOnce.
const (
	ScopeOnce    Scope = "once"
	ScopeSession Scope = "session"
)

// FailureReason classifies a failed turn or exited session.
type FailureReason string

// Failure reasons.
const (
	FailureResumeRejected    FailureReason = "resume_rejected"
	FailureForkFailed        FailureReason = "fork_failed"
	FailureForkTimeout       FailureReason = "fork_timeout"
	FailureContextExhausted  FailureReason = "context_exhausted"
	FailureAuth              FailureReason = "auth"
	FailureRateLimit         FailureReason = "rate_limit"
	FailureTransport         FailureReason = "transport"
	FailureProtocol          FailureReason = "protocol"
	FailureInvalidPermission FailureReason = "invalid_permission"
	FailureProvider          FailureReason = "provider" // any other error reported by the provider
)

// RuntimeReason explains why a runtime is unavailable.
type RuntimeReason string

// Runtime reasons.
const (
	RuntimeNotInstalled       RuntimeReason = "not_installed"
	RuntimeUnsupportedVersion RuntimeReason = "unsupported_version"
	RuntimeNotLoggedIn        RuntimeReason = "not_logged_in"
)

var (
	// ErrBusy means the session is running a turn or the global turn limit is reached.
	ErrBusy = errors.New("agent: busy")
	// ErrUnknownSession means the session ID was never issued or is closed.
	ErrUnknownSession = errors.New("agent: unknown session")
	// ErrUnavailable means the provider is not configured, not installed or has failed.
	ErrUnavailable = errors.New("agent: provider unavailable")
	// ErrInvalid means a spec, input or response is not valid for the provider.
	ErrInvalid = errors.New("agent: invalid argument")
)

// MCPServer is an additional MCP server for a session, either a command or a URL.
type MCPServer struct {
	Name    string
	Command string
	Args    []string
	Env     map[string]string
	URL     string
}

// Spec opens a session: a new one when NativeRef is empty, otherwise the referenced one.
type Spec struct {
	Kind         Kind
	WorkDir      string
	Model        string // a Model.ID; empty for the provider's default
	Effort       string // an Effort.ID of the model; empty for the default
	Permission   Permission
	Instructions string // appended system prompt, passed in again by the caller each time
	MCPServers   []MCPServer
	NativeRef    string
}

// ForkSpec opens a new session branched from an existing one. Spec.NativeRef is ignored.
type ForkSpec struct {
	Spec
	SourceRef     string // the source session's NativeRef
	SourceTurnRef string // the boundary turn's TurnRef; empty for the latest turn
}

// Attachment is a local file passed with input.
type Attachment struct {
	Path      string
	MediaType string
	Name      string
}

// Input is one user message.
type Input struct {
	Text        string
	Attachments []Attachment
}

// Response answers a request.
type Response struct {
	Allow   bool                // approvals; questions are answered when Allow is true
	Scope   Scope               // empty means once
	Answers map[string][]string // Question.ID to the selected labels or free text
	Message string              // reason returned to the agent on denial
}

// Event is one ordered session event; only the fields of its Type are set.
type Event struct {
	Type       EventType
	NativeRef  string        // session.ready
	TurnRef    string        // turn.started (may be empty until the provider assigns it), turn.ended
	Item       *Item         // item.started, item.completed
	Delta      *Delta        // item.delta
	Request    *Request      // request.created, request.withdrawn (only ID is set)
	TurnStatus TurnStatus    // turn.ended
	Usage      *Usage        // turn.ended
	Failure    *FailureError // turn.ended when failed, session.exited
}

// Item is one unit of turn output. Keys are unique within a session; only the fields of Kind
// are set.
type Item struct {
	Key        string
	Kind       ItemKind
	Status     ItemStatus
	Text       string // agent_text, reasoning, user_input
	Command    *Command
	FileChange *FileChange
	Tool       *ToolCall
}

// Delta appends Text to the item with Key: its text, or its output for commands.
type Delta struct {
	Key  string
	Text string
}

// Command is a shell command run by the agent.
type Command struct {
	Command  string
	WorkDir  string
	Output   string
	ExitCode *int
}

// FileChange lists the files an edit touches.
type FileChange struct {
	Files []FileEdit
}

// FileEdit is one changed file; Diff may be empty when the provider reports no diff.
type FileEdit struct {
	Path string
	Kind string // add | delete | update
	Diff string
}

// ToolCall is a tool or MCP call; Input and Output are the provider's JSON.
type ToolCall struct {
	Server string
	Name   string
	Input  []byte
	Output []byte
	Error  string
}

// Request asks the user to approve an action or answer questions.
type Request struct {
	ID        string
	Kind      RequestKind
	ItemKey   string // the related item, when known
	Approval  *Approval
	Questions []Question
}

// Approval describes the action awaiting permission.
type Approval struct {
	Tool    string // tool name, e.g. Bash, or command | file_change | permissions for Codex
	Command string
	WorkDir string
	Paths   []string
	Reason  string
	Input   []byte // the provider's JSON for the action
}

// Question is one question; Options may be empty for free text.
type Question struct {
	ID          string
	Header      string
	Text        string
	Options     []Option
	MultiSelect bool
	AllowOther  bool
	Secret      bool
}

// Option is one selectable answer.
type Option struct {
	Label       string
	Description string
}

// Usage is a turn's token usage as reported by the provider.
type Usage struct {
	InputTokens       int64
	CachedInputTokens int64
	OutputTokens      int64
	ReasoningTokens   int64
	CostUSD           float64
}

// FailureError explains a failed turn or exited session. Provider methods also return it as an
// error when the cause has a reason, so callers can use errors.As.
type FailureError struct {
	Reason FailureReason
	Err    error // the complete error chain (§9.3.14)
}

// Error reports the reason and the cause.
func (f *FailureError) Error() string {
	if f.Err == nil {
		return "agent: " + string(f.Reason)
	}
	return "agent: " + string(f.Reason) + ": " + f.Err.Error()
}

// Unwrap returns the cause.
func (f *FailureError) Unwrap() error { return f.Err }

// Model is a model offered by a provider.
type Model struct {
	ID            string
	Name          string
	Description   string
	Default       bool
	Efforts       []Effort
	DefaultEffort string
}

// Effort is a reasoning effort level of a model.
type Effort struct {
	ID          string
	Description string
}

// Runtime describes the provider's executable.
type Runtime struct {
	Available bool
	Path      string
	Version   string
	Reason    RuntimeReason // set when unavailable
}

// Provider manages agent sessions. Start and Fork return the daemon's own session ID at once;
// processes are started, reaped and restarted internally using the session's NativeRef.
type Provider interface {
	Models(ctx context.Context, kind Kind) ([]Model, error)
	Probe(ctx context.Context, kind Kind) (Runtime, error)
	Start(ctx context.Context, spec *Spec, sink Sink) (session string, err error)
	Fork(ctx context.Context, spec *ForkSpec, sink Sink) (session string, err error)
	Send(ctx context.Context, session string, in Input) error  // starts a turn when idle; ErrBusy otherwise
	Steer(ctx context.Context, session string, in Input) error // adds input to the running turn
	Respond(ctx context.Context, session, requestID string, r Response) error
	SetPermission(ctx context.Context, session string, p Permission) error
	Interrupt(ctx context.Context, session string) error // ends the running turn; the session stays open
	Close(ctx context.Context, session string) error
}

// Sink receives one session's events in order on a platform goroutine (§9.3.6).
//
//go:generate go tool mockgen -destination=agenttest/mock.go -package=agenttest github.com/chovy-ai/batonai/daemon/internal/platform/agent Provider,Sink
type Sink interface {
	OnEvent(ctx context.Context, ev *Event) error
}

// SinkFunc adapts a function to a Sink.
type SinkFunc func(context.Context, *Event) error

// OnEvent calls f.
func (f SinkFunc) OnEvent(ctx context.Context, ev *Event) error { return f(ctx, ev) }
