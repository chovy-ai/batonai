// Package agentrun defines the provider-neutral contract for driving coding-agent processes.
//
// Service only schedules providers and stores nothing: it opens a native session (fresh, or
// resumed from the NativeRef it last reported), sends input, steers a running turn, answers
// interactions, interrupts and closes. Each open session delivers its normalized events to the
// Sink given at Start, in order, on a platform goroutine; an unexpected process exit arrives as a
// session.failed event. Send starts a turn only while fewer than the configured number of turns
// are running and otherwise fails with ErrTurnLimit. Idle processes are reaped and reopened from
// the NativeRef on the next Send. Methods may be called concurrently and must not run inside a
// store write transaction. Errors wrap the cause with context; provider failures carry a
// *FailureError that FailureCode maps to a status code.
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
	EventSessionFailed        EventType = "session.failed" // the process exited unexpectedly or failed to open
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

// Service drives provider processes. A session ID is issued by Start and stays valid until
// Close, even while its process is reaped.
//
//go:generate go tool mockgen -destination=agentruntest/mock.go -package=agentruntest github.com/chovy-ai/batonai/daemon/internal/infra/agentrun Service,Sink
type Service interface {
	// Models lists the provider's models; it fails with ErrUnavailable when the runtime is missing.
	Models(ctx context.Context, provider Provider) ([]Model, error)
	// Probe reports whether the provider's runtime is installed and usable.
	Probe(ctx context.Context, provider Provider) (Runtime, error)
	// RuntimeSkills lists skills found in the provider's local runtime directories.
	RuntimeSkills(ctx context.Context, provider Provider) ([]RuntimeSkill, error)
	// RuntimeMCPServers reads the provider's global MCP configuration without connecting.
	RuntimeMCPServers(ctx context.Context, provider Provider) ([]RuntimeMCPServer, error)
	// ValidateLaunch checks adapter-owned launch arguments and environment variables.
	ValidateLaunch(provider Provider, launch *Launch) error
	// ReadUsage reads account quota; scope selects the account for providers that need it.
	ReadUsage(ctx context.Context, provider Provider, scope UsageScope, force bool) (AccountUsage, error)
	// GenerateTitle runs one maintenance request; it returns "" when the provider cannot.
	GenerateTitle(ctx context.Context, provider Provider, model, text string) (string, error)
	// Start registers a session and opens it in the background; spec.NativeRef resumes one.
	Start(ctx context.Context, spec *Spec, sink Sink) (session string, err error)
	// Send starts a turn; it fails with ErrBusy while one runs and ErrTurnLimit at capacity.
	Send(ctx context.Context, session string, in *Input) error
	// Steer adds input to the running turn; it fails with ErrNoRunningTurn when idle.
	Steer(ctx context.Context, session string, in *Input) error
	// Respond answers a pending interaction of the running turn.
	Respond(ctx context.Context, session, interactionID string, r Response) error
	// SetPermissionMode changes the mode now, or when a reaped session reopens.
	SetPermissionMode(ctx context.Context, session string, p PermissionMode) error
	// Interrupt ends the running turn, escalating to signals if the provider ignores it.
	Interrupt(ctx context.Context, session string) error
	// StopBackgroundTasks asks the open connection to stop the given provider tasks.
	StopBackgroundTasks(ctx context.Context, session string, taskIDs []string) error
	// Close delivers queued events, stops the process and forgets the session.
	Close(ctx context.Context, session string) error
}
