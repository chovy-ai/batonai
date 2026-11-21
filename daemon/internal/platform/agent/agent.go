// Package agent defines the provider-neutral contract for coding-agent sessions.
//
// Inputs are session specs, user input and responses to interactions; outputs are ordered events
// delivered to one Sink per session. Each provider (Claude Code, Codex, the dev-only scripted
// adapter) is an internal strategy of the implementation; callers only choose a Provider. Native
// session and turn references are opaque: callers store them and pass them back unchanged.
//
// Concurrency: Manager methods are safe for concurrent use. Sink callbacks for one session run
// sequentially on a platform goroutine; a callback must not wait for another Manager call on
// the same session to finish, because the session's output is not read while its queue is full.
// Turns: a nil Send means a turn started, and its outcome arrives only as events: exactly one
// turn.started followed by exactly one turn.completed, also when the input could not be delivered
// or the process exits first. A Send error means no turn started and no turn events follow, unless
// ctx ended while the provider was still accepting the input; callers pass a context that outlives
// the call.
// Errors: methods wrap the cause with context; ErrBusy, ErrUnknownSession, ErrUnavailable and
// ErrInvalid identify conditions callers handle. A Sink error or panic fails only that session.
package agent

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"slices"
)

// Provider selects a provider.
type Provider string

// Known provider kinds.
const (
	ProviderClaude   Provider = "claude"
	ProviderCodex    Provider = "codex"
	ProviderScripted Provider = "scripted" // dev builds only
)

// PermissionMode is a neutral permission level mapped by each provider.
type PermissionMode string

// PermissionMode levels.
const (
	PermissionModeDefault    PermissionMode = "default"     // pass nothing; the provider's own settings apply
	PermissionModeAuto       PermissionMode = "auto"        // the provider reviews actions automatically
	PermissionModeFullAccess PermissionMode = "full_access" // everything is allowed
)

// EventType identifies an Event's payload.
type EventType string

// Event types.
const (
	EventSessionUpdated       EventType = "session.updated" // NativeRef is known or changed
	EventTurnStarted          EventType = "turn.started"
	EventItemStarted          EventType = "item.started"
	EventItemUpdated          EventType = "item.updated"
	EventItemDelta            EventType = "item.delta" // coalesced text appended to an item
	EventItemCompleted        EventType = "item.completed"
	EventInteractionRequested EventType = "interaction.requested" // approval or question
	EventInteractionResolved  EventType = "interaction.resolved"  // withdrawn by the provider
	EventTurnCompleted        EventType = "turn.completed"
	EventSessionFailed        EventType = "session.failed" // the process exited unexpectedly or a fork failed
)

// ItemKind classifies an item.
type ItemKind string

// Item kinds.
const (
	ItemAssistantText  ItemKind = "assistant_text"
	ItemReasoning      ItemKind = "reasoning"
	ItemCommand        ItemKind = "command"
	ItemFileChange     ItemKind = "file_change"
	ItemToolCall       ItemKind = "tool_call"
	ItemImage          ItemKind = "image"
	ItemCompaction     ItemKind = "compaction"
	ItemBackgroundTask ItemKind = "background_task"
	ItemError          ItemKind = "error"
)

// ItemStatus is an item's progress.
type ItemStatus string

// Item statuses.
const (
	ItemInProgress ItemStatus = "in_progress"
	ItemCompleted  ItemStatus = "completed"
	ItemFailed     ItemStatus = "failed"
	ItemDeclined   ItemStatus = "declined"
	ItemCancelled  ItemStatus = "cancelled"
)

// TurnStatus is the lifecycle status of a turn.
type TurnStatus string

// Turn statuses.
const (
	TurnRunning     TurnStatus = "running"
	TurnCompleted   TurnStatus = "completed"
	TurnInterrupted TurnStatus = "interrupted"
	TurnFailed      TurnStatus = "failed"
)

// InteractionKind distinguishes approvals from questions.
type InteractionKind string

// Interaction kinds.
const (
	InteractionApproval InteractionKind = "approval"
	InteractionQuestion InteractionKind = "question"
)

// InteractionStatus is the lifecycle status of an interaction.
type InteractionStatus string

// Interaction statuses.
const (
	InteractionPending   InteractionStatus = "pending"
	InteractionApproved  InteractionStatus = "approved"
	InteractionDeclined  InteractionStatus = "declined"
	InteractionAnswered  InteractionStatus = "answered"
	InteractionCancelled InteractionStatus = "cancelled"
)

// Accepts reports whether status is a terminal response for this kind.
func (k InteractionKind) Accepts(status InteractionStatus) bool {
	switch k {
	case InteractionApproval:
		return status == InteractionApproved || status == InteractionDeclined
	case InteractionQuestion:
		return status == InteractionAnswered || status == InteractionCancelled
	default:
		return false
	}
}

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
	Provider        Provider
	Cwd             string
	Model           string // a Model.ID; empty for the provider's default
	ReasoningEffort string // a ReasoningEffort.ID of the model; empty for the default
	PermissionMode  PermissionMode
	Instructions    string // appended system prompt, passed in again by the caller each time
	MCPServers      []MCPServer
	NativeRef       string
}

// ForkSpec opens a new session branched from an existing one. Spec.NativeRef is ignored.
type ForkSpec struct {
	Spec
	SourceRef     string // the source session's NativeRef
	SourceTurnRef string // the boundary turn's TurnRef; empty for the latest turn
}

// Attachment is a local file passed with input.
type Attachment struct {
	Path     string
	MimeType string
	Name     string
}

// Input is one user message.
type Input struct {
	Text        string
	Attachments []Attachment
}

// Response answers an interaction.
type Response struct {
	Status  InteractionStatus   // a terminal response appropriate to the interaction kind
	Scope   Scope               // empty means once
	Answers map[string][]string // Question.ID to the selected labels or free text
	Msg     string              // reason returned to the agent on denial
}

// Event is one ordered session event; only the fields of its Type are set.
type Event struct {
	Type        EventType
	NativeRef   string        // session.updated
	TurnRef     string        // turn.started (may be empty until the provider assigns it), turn.completed
	Item        *Item         // item.started, item.updated, item.completed
	Delta       *Delta        // item.delta
	Interaction *Interaction  // interaction.requested, interaction.resolved
	TurnStatus  TurnStatus    // turn.completed
	Usage       *Usage        // turn.completed
	Failure     *FailureError // turn.completed when failed, session.failed
}

// Item is one unit of turn output. Its ID is unique within a session. Only fields for its
// Kind are set. ImageData stays in memory until the caller stores it as an attachment.
type Item struct {
	ID                string          `json:"item_id"`
	Kind              ItemKind        `json:"kind"`
	Status            ItemStatus      `json:"status"`
	ParentItemID      string          `json:"parent_item_id,omitempty"`
	Error             *ItemErrorData  `json:"error,omitempty"`
	Text              *string         `json:"text,omitempty"`
	Command           string          `json:"command,omitempty"`
	Cwd               string          `json:"cwd,omitempty"`
	Output            string          `json:"output,omitempty"`
	ExitCode          *int            `json:"exit_code,omitempty"`
	DurationMS        *int64          `json:"duration_ms,omitempty"`
	ElapsedMS         *int64          `json:"elapsed_ms,omitempty"`
	Input             json.RawMessage `json:"input,omitempty"`
	Result            json.RawMessage `json:"result,omitempty"`
	Changes           *[]FileEdit     `json:"changes,omitempty"`
	ChangesIncomplete bool            `json:"changes_incomplete,omitempty"`
	Tool              string          `json:"tool,omitempty"`
	Server            string          `json:"server,omitempty"`
	MimeType          string          `json:"mime_type,omitempty"`
	AttachmentID      string          `json:"attachment_id,omitempty"`
	ImageData         []byte          `json:"-"`
}

// ItemErrorData holds a business code and message for failed items.
type ItemErrorData struct {
	Code int32  `json:"code"`
	Msg  string `json:"msg"`
}

// ValidateItem checks the fields the item's kind permits and requires, including empty text
// and empty change lists. Images may have in-memory bytes or a stored attachment ID.
func ValidateItem(item *Item) error {
	switch item.Status {
	case ItemInProgress, ItemCompleted, ItemFailed, ItemDeclined, ItemCancelled:
	default:
		return fmt.Errorf("%w: invalid item status %q", ErrInvalid, item.Status)
	}
	if item.ID == "" {
		return fmt.Errorf("%w: item ID is required", ErrInvalid)
	}
	required, optional := itemFields(item.Kind)
	if required == nil {
		return fmt.Errorf("%w: invalid item kind %q", ErrInvalid, item.Kind)
	}
	data, err := json.Marshal(item)
	if err != nil {
		return fmt.Errorf("marshal item: %w", err)
	}
	var fields map[string]json.RawMessage
	if err := json.Unmarshal(data, &fields); err != nil {
		return fmt.Errorf("decode item fields: %w", err)
	}
	for _, key := range required {
		if value := fields[key]; len(value) == 0 || string(value) == "null" {
			return fmt.Errorf("%w: %s requires %s", ErrInvalid, item.Kind, key)
		}
	}
	for key := range fields {
		switch key {
		case "item_id", "kind", "status", "parent_item_id", "error":
			continue
		}
		if !slices.Contains(required, key) && !slices.Contains(optional, key) {
			return fmt.Errorf("%w: %s does not accept %s", ErrInvalid, item.Kind, key)
		}
	}
	return item.validateContent()
}

func (item *Item) validateContent() error {
	if item.Kind == ItemImage {
		if item.AttachmentID == "" && len(item.ImageData) == 0 {
			return fmt.Errorf("%w: image requires data or an attachment ID", ErrInvalid)
		}
	} else if len(item.ImageData) != 0 {
		return fmt.Errorf("%w: %s does not accept image data", ErrInvalid, item.Kind)
	}
	if item.Changes == nil {
		return nil
	}
	for _, change := range *item.Changes {
		if err := change.validate(); err != nil {
			return err
		}
	}
	return nil
}

func itemFields(kind ItemKind) (required, optional []string) {
	switch kind {
	case ItemAssistantText, ItemReasoning:
		return []string{"text"}, nil
	case ItemCommand:
		return []string{"command"}, []string{"cwd", "output", "exit_code", "duration_ms", "elapsed_ms", "input", "result", "changes", "changes_incomplete"}
	case ItemFileChange:
		return []string{"changes"}, nil
	case ItemToolCall:
		return []string{"tool"}, []string{"server", "input", "output", "result", "elapsed_ms"}
	case ItemImage:
		return []string{"mime_type"}, []string{"attachment_id"}
	case ItemError:
		return []string{"error"}, nil
	case ItemCompaction:
		return []string{}, nil
	case ItemBackgroundTask:
		// Background tasks are defined when their provider support is introduced.
	}
	return nil, nil
}

// DeltaField selects the item field to append to.
type DeltaField string

// Delta fields.
const (
	DeltaText   DeltaField = "text"
	DeltaOutput DeltaField = "output"
)

// Delta appends Text to Field of the item with ID.
type Delta struct {
	ID    string     `json:"item_id"`
	Field DeltaField `json:"field"`
	Text  string     `json:"text"`
}

// FileEditKind classifies one change.
type FileEditKind string

// File change kinds.
const (
	FileAdd    FileEditKind = "add"
	FileDelete FileEditKind = "delete"
	FileUpdate FileEditKind = "update"
	FileMove   FileEditKind = "move"
)

// FileEdit is one changed file. Diff may be empty when the provider reports no diff.
type FileEdit struct {
	Path     string       `json:"path"`
	Kind     FileEditKind `json:"kind"`
	MovePath string       `json:"move_path,omitempty"`
	Diff     string       `json:"diff,omitempty"`
}

func (change FileEdit) validate() error {
	if change.Path == "" {
		return fmt.Errorf("%w: change path is required", ErrInvalid)
	}
	switch change.Kind {
	case FileMove:
		if change.MovePath != "" {
			return nil
		}
	case FileAdd, FileDelete, FileUpdate:
		if change.MovePath == "" {
			return nil
		}
	}
	return fmt.Errorf("%w: invalid %s change for %q", ErrInvalid, change.Kind, change.Path)
}

// Interaction asks the user to approve an action or answer questions.
type Interaction struct {
	ID        string
	Kind      InteractionKind
	Status    InteractionStatus
	ItemID    string // the related item, when known
	Approval  *Approval
	Questions []Question
}

// Approval describes the action awaiting permission.
type Approval struct {
	Tool    string // tool name, e.g. Bash, or command | file_change | permissions for Codex
	Command string
	Cwd     string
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

// FailureError explains a failed turn or exited session. Manager methods also return it as an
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
	ID                     string
	Name                   string
	Description            string
	Default                bool
	ReasoningEfforts       []ReasoningEffort
	DefaultReasoningEffort string
}

// ReasoningEffort is a reasoning effort level of a model.
type ReasoningEffort struct {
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

// Manager manages agent sessions. Start and Fork return the daemon's own session ID at once;
// processes are started, reaped and restarted internally using the session's NativeRef.
type Manager interface {
	Models(ctx context.Context, provider Provider) ([]Model, error)
	Probe(ctx context.Context, provider Provider) (Runtime, error)
	Start(ctx context.Context, spec *Spec, sink Sink) (session string, err error)
	Fork(ctx context.Context, spec *ForkSpec, sink Sink) (session string, err error)
	Send(ctx context.Context, session string, in Input) error  // starts a turn when idle; ErrBusy otherwise
	Steer(ctx context.Context, session string, in Input) error // adds input to the running turn
	Respond(ctx context.Context, session, interactionID string, r Response) error
	SetPermissionMode(ctx context.Context, session string, p PermissionMode) error
	Interrupt(ctx context.Context, session string) error // ends the running turn; the session stays open
	Close(ctx context.Context, session string) error
}

// Sink receives one session's events in order on a platform goroutine (§9.3.6).
//
//go:generate go tool mockgen -destination=agenttest/mock.go -package=agenttest github.com/chovy-ai/batonai/daemon/internal/platform/agent Manager,Sink
type Sink interface {
	OnEvent(ctx context.Context, ev *Event) error
}

// SinkFunc adapts a function to a Sink.
type SinkFunc func(context.Context, *Event) error

// OnEvent calls f.
func (f SinkFunc) OnEvent(ctx context.Context, ev *Event) error { return f(ctx, ev) }
