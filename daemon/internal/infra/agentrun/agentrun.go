// Package agentrun defines the provider-neutral contract for coding-agent sessions.
//
// Service writes durable turns, messages, events and interactions, and reads them by session
// or cursor. Write methods join the owner's transaction and return followups for post-commit
// delivery. Provider callbacks notify the registered Observer within the session transaction.
// Concurrent calls are supported. An observer may join the transaction to write owner data
// and must return before provider delivery continues. Errors wrap the cause with context.
// Registered owner preparers enable durable submission queues. Queue commands accept opaque
// JSON input and return revisioned resources, events and post-commit followups; unregistered
// owners keep direct Send. SQLite transactions serialize concurrent queue mutations. Preparation
// reads owner state without IO or writes, while completion dispatch notifies the owner before
// scheduling provider work. Queue files belong to the session until Delete.
package agentrun

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"slices"
	"time"

	"github.com/chovy-ai/batonai/shared/errs"
)

// Provider selects a provider.
type Provider string

// Known provider kinds.
const (
	ProviderClaude      Provider = "claude"
	ProviderCodex       Provider = "codex"
	ProviderAntigravity Provider = "antigravity"
	ProviderScripted    Provider = "scripted" // dev builds only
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
	EventSessionUpdated       EventType = "session.updated"         // NativeRef is known or changed
	EventBackgroundTask       EventType = "background_task.changed" // Task describes one provider task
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
	ItemDelegation     ItemKind = "delegation" // a parent's entry for a delegated child session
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
	// ErrBusy means the session is running a turn.
	ErrBusy = errs.New(202015, "agent_session_busy", "agent session is running a turn")
	// ErrNoRunningTurn means no active turn can receive the command.
	ErrNoRunningTurn = errs.New(202011, "agent_no_running_turn", "no running agent turn")
	// ErrTurnInterrupted reports an interrupted turn.
	ErrTurnInterrupted = errs.New(202013, "agent_turn_interrupted", "turn was interrupted")
	// ErrDaemonRestarted reports an interrupted turn or queue during daemon recovery.
	ErrDaemonRestarted = errs.New(202014, "agent_daemon_restarted", "daemon restarted")
	// ErrCancelledByParent reports a child session stopped by its parent's stop or cancel.
	ErrCancelledByParent = errs.New(202016, "agent_cancelled_by_parent", "child session was cancelled by its parent")
	// ErrTurnLimit means the daemon reached its concurrent turn allowance.
	ErrTurnLimit = errs.New(202012, "agent_turn_limit", "concurrent agent turn limit reached")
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
	// NativeConfig preserves provider-owned options for inherited servers. It stays
	// inside the daemon; catalog RPCs expose only the non-secret connection summary.
	NativeConfig map[string]any `json:",omitempty"`
}

// RuntimeMCPServer is a global provider MCP definition and its source file.
type RuntimeMCPServer struct {
	Server MCPServer
	Path   string
}

// Launch configures a provider process. Callers supply the current configuration on each Send.
type Launch struct {
	Instructions          string
	Env                   map[string]string
	Args                  []string
	MCPServers            []MCPServer
	AllowedTools          []string
	DisabledRuntimeSkills []string
	Skills                []Skill
	// WritableDirs opens additional directories outside Cwd for reading and writing (e.g., mounted memory stores).
	WritableDirs []string `json:",omitempty"`
	// ReadOnlyDirs opens additional directories outside Cwd for reading (e.g., exported dreaming transcripts).
	ReadOnlyDirs []string `json:",omitempty"`
	// DisableNativeMemory disables provider-built-in memory even for sessions without a managed Home.
	DisableNativeMemory bool `json:",omitempty"`
	// DisableNetwork disables network tools/sandbox access for restricted background sessions such as dreaming.
	DisableNetwork bool `json:",omitempty"`
	// IsolateMCP prevents inheriting user-installed runtime MCP servers.
	IsolateMCP bool `json:",omitempty"`
	// DisableNativeSubagents removes the provider's built-in subagent tools for this session.
	DisableNativeSubagents bool `json:",omitempty"`
}

// Skill supplies a skill and its supporting files to the provider.
type Skill struct {
	Name, Description, Content string
	Files                      []SkillFile
}

// SkillFile is a file relative to the skill directory.
type SkillFile struct{ Path, Content string }

// RuntimeSkill is a skill installed locally for the provider. Path points to SKILL.md.
type RuntimeSkill struct{ Name, Description, Path string }

// Spec opens a session: a new one when NativeRef is empty, otherwise the referenced one.
type Spec struct {
	Provider        Provider
	Cwd             string
	Home            string
	Launch          *Launch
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
	Text    string
	Launch  *Launch
	Compact bool
	// Queued means the durable queue already reserved a running slot.
	Queued          bool
	Attachments     []Attachment
	Model           string
	ReasoningEffort string
	ServiceTier     string
}

// Response answers an interaction.
type Response struct {
	Status  InteractionStatus   `json:"-"`       // a terminal response appropriate to the interaction kind
	Scope   Scope               `json:"scope"`   // empty means once
	Answers map[string][]string `json:"answers"` // Question.ID to the selected labels or free text
	Msg     string              `json:"msg"`     // reason returned to the agent on denial
}

// Event is one ordered session event; only the fields of its Type are set.
type Event struct {
	Type        EventType
	NativeRef   string          // session.updated
	TurnRef     string          // turn.started (may be empty until the provider assigns it), turn.completed
	Item        *Item           // item.started, item.updated, item.completed
	Task        *BackgroundTask // background_task.changed
	Delta       *Delta          // item.delta
	Interaction *Interaction    // interaction.requested, interaction.resolved
	TurnStatus  TurnStatus      // turn.completed
	Usage       *Usage          // turn.completed
	Failure     *FailureError   // turn.completed when failed, session.failed
}

// BackgroundTask reports a provider job that can outlive the foreground turn.
type BackgroundTask struct {
	NativeID    string     `json:"native_id"`
	Description string     `json:"description,omitempty"`
	Summary     string     `json:"summary,omitempty"`
	Status      ItemStatus `json:"status"`
	Started     bool       `json:"started,omitempty"`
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
	SessionID         string          `json:"session_id,omitempty"` // delegation: the child session
	Owner             *Owner          `json:"owner,omitempty"`      // delegation: the child session's owner
	Provider          Provider        `json:"provider,omitempty"`   // delegation: the child session's provider
	MimeType          string          `json:"mime_type,omitempty"`
	FileID            string          `json:"file_id,omitempty"`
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
		if item.FileID == "" && len(item.ImageData) == 0 {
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
		return []string{"mime_type"}, []string{"file_id"}
	case ItemError:
		return []string{"error"}, nil
	case ItemCompaction:
		return []string{}, nil
	case ItemBackgroundTask:
		return []string{"text"}, nil
	case ItemDelegation:
		return []string{"text", "session_id", "owner", "provider"}, nil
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
	Evidence string       `json:"evidence,omitempty"`
}

func (change *FileEdit) validate() error {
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
	ID        string            `json:"interaction_id"`
	Kind      InteractionKind   `json:"kind"`
	Status    InteractionStatus `json:"status"`
	ItemID    string            `json:"item_id"` // the related item, when known
	Approval  *Approval         `json:"approval"`
	Questions []Question        `json:"questions"`
}

// Approval describes the action awaiting permission.
type Approval struct {
	Tool    string          `json:"tool"` // tool name, e.g. Bash, or command | file_change | permissions for Codex
	Command string          `json:"command"`
	Cwd     string          `json:"cwd"`
	Paths   []string        `json:"paths"`
	Reason  string          `json:"reason"`
	Input   json.RawMessage `json:"input"` // the provider's JSON for the action
}

// Question is one question; Options may be empty for free text.
type Question struct {
	ID          string   `json:"id"`
	Header      string   `json:"header"`
	Text        string   `json:"text"`
	Options     []Option `json:"options"`
	MultiSelect bool     `json:"multi_select"`
	AllowOther  bool     `json:"allow_other"`
	Secret      bool     `json:"secret"`
}

// Option is one selectable answer.
type Option struct {
	Label       string `json:"label"`
	Description string `json:"description"`
}

// Usage is a turn's token usage as reported by the provider.
type Usage struct {
	InputTokens       int64         `json:"input_tokens"`
	CachedInputTokens int64         `json:"cached_input_tokens"`
	OutputTokens      int64         `json:"output_tokens"`
	ReasoningTokens   int64         `json:"reasoning_tokens"`
	CostUSD           float64       `json:"cost_usd"`
	Context           *ContextUsage `json:"context,omitempty"`
}

// ContextUsage is the provider's most recent context measurement, separately from a turn's billing totals.
type ContextUsage struct {
	UsedTokens  int64  `json:"used_tokens"`
	LimitTokens *int64 `json:"limit_tokens,omitempty"`
	Model       string `json:"model,omitempty"`
}

// UsageWindow describes one provider-reported account limit.
type UsageWindow struct {
	ID          string
	Label       string
	UsedPercent float64
	ResetsAt    *time.Time
}

// AccountUsage contains sanitized limits reported by the current local CLI account.
type AccountUsage struct {
	Plan        string
	Windows     []UsageWindow
	ModelLimits map[string]int64
	UpdatedAt   *time.Time
	Stale       bool
	Unavailable bool
}

// ProviderUsage combines one conversation's measured context and the local account's quotas.
type ProviderUsage struct {
	Context *ContextUsage
	Account AccountUsage
}

// UsageScope selects the existing native session for providers that scope context limits by session.
type UsageScope struct {
	NativeRef string
	Cwd       string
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
	ServiceTiers           []ServiceTier
	DefaultServiceTier     string
}

// ServiceTier identifies a model's service level.
type ServiceTier struct {
	ID          string `json:"id"`
	Name        string `json:"name"`
	Description string `json:"description"`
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

// Sink receives one session's events in order on a platform goroutine (§9.3.6).
//
//go:generate go tool mockgen -destination=agentruntest/mock.go -package=agentruntest github.com/chovy-ai/batonai/daemon/internal/infra/agentrun Service,Sink
type Sink interface {
	OnEvent(ctx context.Context, ev *Event) error
}

// SinkFunc adapts a function to a Sink.
type SinkFunc func(context.Context, *Event) error

// OnEvent calls f.
func (f SinkFunc) OnEvent(ctx context.Context, ev *Event) error { return f(ctx, ev) }

var (
	// ErrResumeRejected reports that agent rejected session resume.
	ErrResumeRejected = errs.New(202001, "agent_resume_rejected", "agent rejected session resume")
	// ErrForkFailed reports that agent could not fork the session.
	ErrForkFailed = errs.New(202002, "agent_fork_failed", "agent could not fork the session")
	// ErrForkTimeout reports that agent session fork timed out.
	ErrForkTimeout = errs.New(202003, "agent_fork_timeout", "agent session fork timed out")
	// ErrContextExhausted reports that agent context exhausted.
	ErrContextExhausted = errs.New(202004, "agent_context_exhausted", "agent context exhausted")
	// ErrAuth reports that agent authentication failed.
	ErrAuth = errs.New(202005, "agent_auth", "agent authentication failed")
	// ErrRateLimit reports that agent rate limit reached.
	ErrRateLimit = errs.New(202006, "agent_rate_limit", "agent rate limit reached")
	// ErrTransport reports that agent process communication failed.
	ErrTransport = errs.New(202007, "agent_transport", "agent process communication failed")
	// ErrProtocol reports that agent returned an invalid response.
	ErrProtocol = errs.New(202008, "agent_protocol", "agent returned an invalid response")
	// ErrInvalidPermission reports that agent rejected the permission mode.
	ErrInvalidPermission = errs.New(202009, "agent_invalid_permission", "agent rejected the permission mode")
	// ErrProvider reports that agent failed.
	ErrProvider = errs.New(202010, "agent_provider_failure", "agent failed")
)

// FailureCode returns the daemon reason for an agent failure, preserving coded causes.
func FailureCode(err error) *errs.Error {
	if coded, ok := errs.Find(err); ok {
		return coded
	}
	failure, ok := errors.AsType[*FailureError](err)
	if !ok {
		return ErrProvider
	}
	switch failure.Reason {
	case FailureResumeRejected:
		return ErrResumeRejected
	case FailureForkFailed:
		return ErrForkFailed
	case FailureForkTimeout:
		return ErrForkTimeout
	case FailureContextExhausted:
		return ErrContextExhausted
	case FailureAuth:
		return ErrAuth
	case FailureRateLimit:
		return ErrRateLimit
	case FailureTransport:
		return ErrTransport
	case FailureProtocol:
		return ErrProtocol
	case FailureInvalidPermission:
		return ErrInvalidPermission
	case FailureProvider:
		return ErrProvider
	}
	return ErrProvider
}

var (
	// ErrStarted reports that the session has an existing turn.
	ErrStarted = errors.New("agent session has started")
	// ErrInteractionClosed reports that the interaction is absent or no longer pending.
	ErrInteractionClosed = errors.New("agent interaction is closed")
	// ErrInvalidResponse reports that the response does not satisfy the interaction request.
	ErrInvalidResponse = errors.New("invalid agent interaction response")
)

// Owner identifies the module and resource using a session.
type Owner struct {
	Kind string `json:"kind"`
	ID   string `json:"id"`
}

// SessionKind tells a main session from the two kinds of child session (9.3.27).
type SessionKind string

// Session kinds.
const (
	SessionMain       SessionKind = "main"
	SessionSubagent   SessionKind = "subagent"   // reserved for provider-native sessions
	SessionDelegation SessionKind = "delegation" // opened by BatonAI for a parent session
)

// Session is persisted provider state and the cursor for its events.
type Session struct {
	ID                  string      `json:"session_id"`
	Owner               Owner       `json:"owner"`
	Kind                SessionKind `json:"kind"`
	ParentSessionID     string      `json:"parent_session_id,omitempty"`
	ParentItemID        string      `json:"parent_item_id,omitempty"`
	Provider            Provider    `json:"provider"`
	Cwd                 string      `json:"cwd"`
	Home                string      `json:"home,omitempty"`
	Settings            Settings    `json:"settings"`
	ActiveTurnID        string      `json:"active_turn_id"`
	LastSeq             int64       `json:"last_seq"`
	PendingInteractions int32       `json:"pending_interactions"`
	BackgroundTasks     int32       `json:"background_tasks,omitempty"`
	Instructions        string      `json:"-"` // stored instructions; a Launch replaces them for its process
	CreatedAt           time.Time   `json:"created_at"`
	UpdatedAt           time.Time   `json:"updated_at"`
	HasNativeState      bool        `json:"-"`
}

// CreateInput supplies the session owner and provider configuration.
type CreateInput struct {
	Owner        Owner
	Provider     Provider
	Cwd          string
	Home         string // immutable provider configuration directory; empty uses the local default
	Settings     Settings
	Instructions string
	Parent       *ParentInput // CreateChild only
}

// ParentInput names the running parent session of a delegated child and the title of its entry item.
type ParentInput struct {
	SessionID string
	Title     string
}

// CreateResult is a new child session and the entry events written on its parent.
type CreateResult struct {
	Session Session
}

// ForkInput binds a new owner to a native fork of a saved session.
type ForkInput struct {
	Owner         Owner
	SourceID      string
	ThroughTurnID string
}

// ForkResult identifies the new session and the source boundary that was copied.
type ForkResult struct {
	Session      Session
	SourceTurnID string
	LastPrompt   string
}

// SessionInput attaches caller-owned references and optional detached interactions to a turn.
type SessionInput struct {
	// Queued bypasses the runtime limit already checked in the queue transaction.
	Queued              bool
	Text                string
	Context             string  // sent only to the provider
	Launch              *Launch // used for this turn and kept out of daemon storage
	Compact             bool
	ObserveWorkspace    bool
	Files               []FileRef
	Paths               []PathRef
	SubmissionID        string
	Kind                string // stored in message.kind unchanged; owners define the values
	ResumesInteractions []string
	ResetSettings       SettingsPatch
	// ReferencePrefix is presented to a new provider session as user context.
	ReferencePrefix string
	// PromptPrefix gives a provider contextual data for this request without adding it to the saved user message.
	PromptPrefix string
}

// AppendEvent adds an owner's event to the session cursor.
type AppendEvent struct {
	Type    string
	Payload json.RawMessage
}

// SendResult is the durable outcome of opening a turn.
type SendResult struct {
	Turn     Turn
	Message  Message
	Session  Session
	Events   []SessionEvent
	Followup Followup
}

// AnswerResult is the durable outcome of answering a pending interaction.
type AnswerResult struct {
	ResumeText           string
	Events               []SessionEvent
	Interaction          SessionInteraction
	DetachedInteractions []SessionInteraction
	Followup             Followup
}

// Followup delivers commands or schedules dispatch after the caller commits and pushes.
type Followup func(context.Context) error

// TitleJob generates a label from the first saved user message in a separate provider execution.
// Eligible and Complete run with the daemon job context. Complete receives an empty title on failure.
type TitleJob struct {
	SessionID string
	Eligible  func(context.Context) (bool, error)
	Complete  func(context.Context, string) error
}

// Observer joins the session transaction to persist its owner's changes.
type Observer interface {
	OnEvents(context.Context, *Session, []SessionEvent) error
}

// Service owns durable sessions. Transactional writes join the caller's
// transaction and return followups to run after commit. Provider callbacks invoke
// the owner observer as the last step of the session transaction.
type Service interface {
	Prepare(ownerKind string, preparer TurnPreparer)
	Submit(context.Context, string, *SubmitInput) (SubmitResult, error)
	UpdateQueue(context.Context, string, *QueueAction) (QueueResult, error)
	TakeQueued(context.Context, string, string, int64) (TakeResult, error)
	HoldQueue(context.Context, string, *errs.Error) (QueueResult, error)
	// AmendSubmission and WithdrawSubmission affect only queued system messages and notify the owner.
	AmendSubmission(context.Context, string, string, json.RawMessage, string) (bool, error)
	WithdrawSubmission(context.Context, string, string) (bool, error)
	GetQueue(context.Context, string) (QueueContent, error)
	QueueStates(context.Context, []string) (map[string]QueueState, error)
	SubmissionForRequest(context.Context, string, string) (Submission, bool, error)
	ScheduleTitle(context.Context, *TitleJob)
	Create(ctx context.Context, input *CreateInput) (Session, error)
	// CreateChild writes a delegated child of a parent with a running turn, plus the parent's entry item.
	CreateChild(ctx context.Context, input *CreateInput) (CreateResult, error)
	// Fork opens the native branch before writing, then copies its history and calls commit in one transaction.
	Fork(ctx context.Context, input *ForkInput, commit func(context.Context, *ForkResult) error) error
	ListHistory(ctx context.Context, provider Provider, cursor string) (NativeHistoryPage, error)
	Import(ctx context.Context, input *ImportInput, commit func(context.Context, *ImportResult) error) error
	UpdateSettings(ctx context.Context, id string, patch SettingsPatch) (Session, SettingsPatch, error)
	SetCwd(ctx context.Context, id, cwd string) (bool, error)
	Send(ctx context.Context, id string, input *SessionInput) (SendResult, error)
	Answer(ctx context.Context, id, interactionID string, response Response) (AnswerResult, error)
	// Interrupt stops only this session's running turn.
	Interrupt(ctx context.Context, id, turnID string) (Followup, error)
	// CancelChild stops the specified current child turn on behalf of its parent.
	CancelChild(ctx context.Context, parentID, childID, turnID string) (Followup, error)
	// AddChildEntry records another immutable delegation entry and notifies the parent owner.
	AddChildEntry(ctx context.Context, parentID, childID string) error
	Append(ctx context.Context, id string, events []AppendEvent) ([]SessionEvent, error)
	Delete(ctx context.Context, id string) (Followup, error)
	Recover(ctx context.Context, id string) ([]SessionEvent, error)
	ListRecoverable(ctx context.Context, ownerKind string) ([]Session, error)

	// Steer owns its write transaction. ApplyPermission only invokes the provider.
	Steer(ctx context.Context, id, turnID string, input *SessionInput) (Message, error)
	ApplyPermission(ctx context.Context, id string, mode PermissionMode) error

	Get(ctx context.Context, id string) (Session, error)
	GetMany(ctx context.Context, ids []string) ([]Session, error)
	ListTurns(ctx context.Context, id string, beforeIndex int64, limit int32) (TurnPage, error)
	TurnNavigation(ctx context.Context, id string, query TurnNavigationQuery) (TurnNavigationPage, error)
	ReferenceMessages(ctx context.Context, id, throughTurnID string) (ReferenceHistory, error)
	ListResources(ctx context.Context, id string, before int64, limit int32) (ResourcePage, error)
	ReadChange(ctx context.Context, id string, seq int64, index int32) (FileEdit, error)
	ReadUsage(ctx context.Context, provider Provider, id string, force bool) (ProviderUsage, error)
	// StopBackgroundTasks stops only provider background tasks.
	StopBackgroundTasks(ctx context.Context, id string) error
	ReadTurn(ctx context.Context, id, turnID string) (TurnContent, error)
	ListEvents(ctx context.Context, id string, afterSeq int64, limit int32) (EventPage, error)
	Models(ctx context.Context, provider Provider) ([]Model, error)
	Probe(ctx context.Context, provider Provider) (Runtime, error)

	RuntimeSkills(ctx context.Context, provider Provider) ([]RuntimeSkill, error)
	RuntimeMCPServers(ctx context.Context, provider Provider) ([]RuntimeMCPServer, error)
	ValidateLaunch(provider Provider, launch *Launch) error

	Observe(ownerKind string, observer Observer)
	// ObserveCommitted registers a post-commit listener for all sessions across all owner kinds.
	ObserveCommitted(listener func(context.Context, *Session, []SessionEvent))
}

// ResourcePage contains file references and provider-reported revisions independent of transcript paging.
type ResourcePage struct {
	Entries    []SessionResource
	NextBefore int64
	Incomplete bool
}

// SessionResource points to one attachment or one revision within a provider output event.
type SessionResource struct {
	Seq    int64
	TurnID string
	File   *FileRef
	Change *ChangeRevision
}

// ChangeRevision identifies a file in a final provider event without sending the patch.
type ChangeRevision struct {
	Index    int32
	Path     string
	MovePath string
	Kind     FileEditKind
	HasDiff  bool
	Status   ItemStatus
	Evidence string
}

const (
	// EventMessageCreated reports that a message was recorded in a session.
	EventMessageCreated = "message.created"
	// RoleUser identifies messages entered by the user.
	RoleUser = "user"
	// RoleAssistant identifies messages produced by the agent.
	RoleAssistant = "assistant"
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

// WithPatch applies supplied settings and reports whether the resulting permission mode is supported.
func (prefs Settings) WithPatch(patch SettingsPatch) (Settings, bool) {
	if patch.Model != nil {
		prefs.Model = *patch.Model
	}
	if patch.ReasoningEffort != nil {
		prefs.ReasoningEffort = *patch.ReasoningEffort
	}
	if patch.ServiceTier != nil {
		prefs.ServiceTier = *patch.ServiceTier
	}
	if patch.PermissionMode != nil {
		prefs.PermissionMode = PermissionMode(*patch.PermissionMode)
		if prefs.PermissionMode == "" {
			prefs.PermissionMode = PermissionModeDefault
		}
	}
	switch prefs.PermissionMode {
	case PermissionModeDefault, PermissionModeAuto, PermissionModeFullAccess:
		return prefs, true
	default:
		return Settings{}, false
	}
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

// Message stores a user's text and references, or one completed assistant text item.
type Message struct {
	ID           string    `json:"message_id"`
	TurnID       string    `json:"turn_id"`
	Role         string    `json:"role"`
	SubmissionID string    `json:"submission_id"`
	Kind         string    `json:"kind,omitempty"`
	Text         string    `json:"text"`
	Files        []FileRef `json:"files"`
	Paths        []PathRef `json:"paths"`
	Steered      bool      `json:"steered"`
	CreatedAt    time.Time `json:"created_at"`
}

// Turn is the status resource for a single round of provider work.
type Turn struct {
	ID          string     `json:"turn_id"`
	Index       int64      `json:"index"`
	Status      TurnStatus `json:"status"`
	Reason      *Reason    `json:"reason,omitempty"`
	Usage       *Usage     `json:"usage,omitempty"`
	StartedAt   time.Time  `json:"started_at"`
	CompletedAt *time.Time `json:"completed_at,omitempty"`
}

// SessionInteraction holds the full request and its current answer when available.
type SessionInteraction struct {
	ID         string            `json:"interaction_id"`
	TurnID     string            `json:"turn_id"`
	ItemID     string            `json:"item_id"`
	Kind       InteractionKind   `json:"kind"`
	Status     InteractionStatus `json:"status"`
	Detached   bool              `json:"detached"`
	CreatedAt  time.Time         `json:"created_at"`
	ResolvedAt *time.Time        `json:"resolved_at"`
	Request    json.RawMessage   `json:"request"`
	Answer     json.RawMessage   `json:"answer"`
}

// MarshalJSON writes the pending interaction's unresolved timestamp as an empty wire value.
func (i *SessionInteraction) MarshalJSON() ([]byte, error) {
	type payload SessionInteraction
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

// SessionEvent carries the session cursor and its type-specific JSON payload.
type SessionEvent struct {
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
	Events       []SessionEvent
	Interactions []SessionInteraction
}

// TurnPage contains results in ascending turn order.
type TurnPage struct {
	Turns         []TurnContent
	HasOlderTurns bool
}

// TurnNavigationQuery selects a bounded page at one position in the turn index.
type TurnNavigationQuery struct {
	BeforeIndex  int64
	AfterIndex   int64
	AroundIndex  int64
	Limit        int32
	IncludeTurns bool
}

// TurnNavigationEntry is a lightweight reference that can locate a turn.
type TurnNavigationEntry struct {
	TurnID  string
	Index   int64
	Preview string
}

// TurnNavigationPage returns directory entries separately from the optional transcript page.
type TurnNavigationPage struct {
	Count      int64
	Entries    []TurnNavigationEntry
	Turns      []TurnContent
	HasEarlier bool
	HasLater   bool
}

// ReferenceMessageLimit bounds the inherited prompt context.
const ReferenceMessageLimit = 20

// ReferenceMessage is a bounded message excerpt for an independent conversation.
type ReferenceMessage struct {
	Role      string `json:"role"`
	Text      string `json:"text"`
	Truncated bool   `json:"truncated,omitempty"`
}

// ReferenceHistory records the previously visible messages at a chosen boundary.
type ReferenceHistory struct {
	Messages []ReferenceMessage `json:"messages"`
	Omitted  bool               `json:"omitted,omitempty"`
}

// EventPage carries a page and the cursor at the time it was read.
type EventPage struct {
	Events  []SessionEvent
	LastSeq int64
}

// NativeCandidate describes a provider-owned conversation available to import.
type NativeCandidate struct {
	ID        string
	Provider  Provider
	Title     string
	Cwd       string
	CreatedAt time.Time
	UpdatedAt time.Time
}

// NativeHistoryPage has provider-owned cursor semantics.
type NativeHistoryPage struct {
	Sessions   []NativeCandidate
	NextCursor string
}

// NativeTurn is the normalized record of a settled or interrupted historical provider turn.
type NativeTurn struct {
	Ref       string
	Status    TurnStatus
	StartedAt time.Time
	Prompt    string
	Items     []Item
}

// NativeHistory carries a separate resumable branch and the transcript captured from it.
type NativeHistory struct {
	Source    NativeCandidate
	Reference string
	Turns     []NativeTurn
}

// ImportInput binds an explicit provider history selection to its new owner.
type ImportInput struct {
	Owner    Owner
	Provider Provider
	SourceID string
}

// ImportResult reports a durable session and its original provider metadata.
type ImportResult struct {
	Session    Session
	Source     NativeCandidate
	LastPrompt string
}

// Submission retains the wire representation of a durable queued input.
type Submission struct {
	ID        string          `json:"submission_id"`
	Status    string          `json:"status"`
	MessageID string          `json:"message_id"`
	Item      json.RawMessage `json:"item"`
	CreatedAt time.Time       `json:"created_at"`
	RequestID string          `json:"client_request_id,omitempty"`
}

// Queue is a revisioned ordering and pause snapshot.
type Queue struct {
	HiddenCount          int64    `json:"hidden_count"`
	Revision             int64    `json:"revision"`
	Paused               bool     `json:"paused"`
	Reason               *Reason  `json:"reason,omitempty"`
	SubmissionIDs        []string `json:"submission_ids"`
	PrioritySubmissionID string   `json:"priority_submission_id,omitempty"`
}

// QueueContent includes all queued submission resources.
type QueueContent struct {
	Queue       Queue
	Submissions []Submission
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

// Queue actions and statuses are common to every owner that registers a preparer.
const (
	MaxQueued              = 100
	SubmissionQueued       = "queued"
	SubmissionAttached     = "attached"
	SubmissionRemoved      = "removed"
	QueueResume            = "resume"
	QueueRemove            = "remove"
	QueueReplace           = "replace"
	QueuePause             = "pause"
	QueueReorder           = "reorder"
	QueueSendNow           = "send_now"
	EventQueueUpdated      = "queue.updated"
	EventSubmissionUpdated = "submission.updated"
)

// TurnTrigger identifies why a queued submission is being dispatched.
type TurnTrigger string

// Dispatch causes used by TurnRequest.
const (
	TurnTriggerSubmit   TurnTrigger = "submit"
	TurnTriggerNext     TurnTrigger = "next"
	TurnTriggerPriority TurnTrigger = "priority"
	TurnTriggerResume   TurnTrigger = "resume"
)

// TurnPreparer reads owner context inside the session transaction without writing or external IO.
// The supplied session is authoritative; implementations must not reread it.
type TurnPreparer interface {
	PrepareTurn(context.Context, *Session, *TurnRequest) (TurnPreparation, error)
}

// TurnRequest carries the durable input and dispatch cause.
type (
	TurnRequest struct {
		Submission Submission
		Trigger    TurnTrigger
	}
	// TurnPreparation describes owner settings, preceding events and transient launch context.
	TurnPreparation struct {
		Hold             bool
		Settings         SettingsPatch
		Events           []AppendEvent
		Launch           *Launch
		Context          string
		ReferencePrefix  string
		PromptPrefix     string
		ObserveWorkspace bool
	}
)

// SubmitInput accepts opaque owner fields alongside text, files, paths and kind.
// RequestID is optional and requires an explicit caller idempotency requirement.
type (
	SubmitInput struct {
		Item        json.RawMessage
		RequestID   string
		Resumes     []string
		Deferred    bool
		Context     string
		NotifyOwner bool
		HoldReason  *errs.Error
	}
	// SubmitResult returns durable changes and provider work for after commit and push.
	SubmitResult struct {
		Submission Submission
		Queue      Queue
		Turn       *Turn
		Events     []SessionEvent
		Followup   Followup
	}
	// QueueResult returns durable queue changes and optional provider work.
	QueueResult struct {
		Queue    Queue
		Events   []SessionEvent
		Followup Followup
	}
	// TakeResult contains the removed submission for transfer in the same transaction.
	TakeResult struct {
		Submission Submission
		Queue      Queue
		Events     []SessionEvent
	}
	// QueueState is the batch-readable projection of queue activity.
	QueueState struct {
		QueuedCount          int64
		HiddenCount          int64
		Paused               bool
		PrioritySubmissionID string
	}
)

// Queue failures are owned by the agentrun status-code segment.
var (
	ErrQueueFull             = errs.New(202017, "agent_queue_full", "queue is full")
	ErrQueueRevisionMismatch = errs.New(202018, "agent_queue_revision_mismatch", "queue revision does not match")
	ErrSubmissionNotQueued   = errs.New(202019, "agent_submission_not_queued", "submission is no longer queued")
	ErrQueueTransition       = errs.New(202020, "agent_queue_transition", "the queue is switching to a selected submission")
	ErrQueuePaused           = errs.New(202021, "agent_queue_paused", "previous turn ended without completing")
)
