// Package executor provides stateless coding-agent execution, command deduplication, and event buffering.
package executor

import (
	"context"
	"encoding/json"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	"github.com/chovy-ai/batonai/shared/errs"
)

// Business error codes (prefix 217 registered in shared/errs/prefixes.json).
var (
	ErrUnknownNativeSession = errs.New(217001, "unknown_native_session", "native session is not open on this executor")
	ErrInvalidRequest       = errs.New(217002, "invalid_executor_request", "invalid executor request")
	ErrTurnAlreadyEnded     = errs.New(217003, "turn_already_ended", "turn has already ended")
)

// Provider identifies a coding-agent provider runtime.
type Provider = agentrun.Provider

// PermissionMode controls tool approval policy for a native session.
type PermissionMode = agentrun.PermissionMode

// Spec configures opening a native provider session.
type Spec = agentrun.Spec

// Launch carries per-turn runtime configuration.
type Launch = agentrun.Launch

// Skill describes one injected skill definition.
type Skill = agentrun.Skill

// SkillFile describes an auxiliary file attached to a skill.
type SkillFile = agentrun.SkillFile

// MCPServer describes an MCP server entry in launch configuration.
type MCPServer = agentrun.MCPServer

// Input carries a turn or steer payload.
type Input = agentrun.Input

// Response answers a pending interaction request.
type Response = agentrun.Response

// InteractionStatus identifies the outcome of an interaction response.
type InteractionStatus = agentrun.InteractionStatus

// Scope defines how broadly an approval applies.
type Scope = agentrun.Scope

// Model describes a provider model option.
type Model = agentrun.Model

// Runtime describes provider CLI probe results.
type Runtime = agentrun.Runtime

// RuntimeSkill describes a skill installed in the provider runtime.
type RuntimeSkill = agentrun.RuntimeSkill

// RuntimeMCPServer describes an MCP server configured in the provider runtime.
type RuntimeMCPServer = agentrun.RuntimeMCPServer

// UsageScope scopes a ReadUsage request.
type UsageScope = agentrun.UsageScope

// Default buffer and batching tuning constants (docs/domains/cloud-agent-design.md §5.2-§5.3, §6.2).
const (
	DefaultMaxBufferBytes = 64 * 1024 * 1024
	DefaultMaxBatchEvents = 256
	DefaultMaxBatchBytes  = 256 * 1024
	DefaultCommandCache   = 64
)

// Instance identifies one lifetime of the executor process (C19).
type Instance struct {
	ID        string
	StartedAt time.Time
}

// OpenResult summarizes an idempotent Open call.
type OpenResult struct {
	Instance    Instance
	AlreadyOpen bool
}

// SendResult summarizes an idempotent Send call.
type SendResult struct {
	Instance     Instance
	Status       string
	Deduplicated bool
}

// CommandResult summarizes an idempotent Steer, Respond, or Interrupt call.
type CommandResult struct {
	Instance     Instance
	Deduplicated bool
}

// SessionFloor identifies the earliest unacknowledged report sequence held for a conversation.
type SessionFloor struct {
	ConversationID string
	FirstHeldSeq   int64
}

// StatusSnapshot is polled locally by the sandbox runtime for idle detection (§5.4, §9.11.8).
type StatusSnapshot struct {
	Instance              Instance
	RunningTurns          int32
	ActiveBackgroundTasks int32
	ActiveLogins          int32
	UnackedEvents         int64
	HeldSessions          []SessionFloor
}

// ExecutionEvent is one serialized agentrun event routed to the server.
type ExecutionEvent struct {
	NativeSessionID string
	TurnID          string
	Type            string
	PayloadJSON     string
}

// SessionEvents is a contiguous run of numbered events for one conversation.
type SessionEvents struct {
	ConversationID string
	FirstSeq       int64
	Events         []ExecutionEvent
}

// EventBatch is emitted over the local StreamEvents RPC to the sandbox runtime.
type EventBatch struct {
	InstanceID string
	Sessions   []SessionEvents
}

// SessionCursor carries server acknowledgment or rejection for one conversation.
type SessionCursor struct {
	ConversationID string
	AckedSeq       int64
	Rejected       bool
}

// EventPayload is the canonical JSON wire shape for ExecutionEvent.PayloadJSON.
type EventPayload struct {
	NativeRef   string                   `json:"native_ref,omitempty"`
	TurnRef     string                   `json:"turn_ref,omitempty"`
	Item        *agentrun.Item           `json:"item,omitempty"`
	Task        *agentrun.BackgroundTask `json:"task,omitempty"`
	Delta       *agentrun.Delta          `json:"delta,omitempty"`
	Interaction *agentrun.Interaction    `json:"interaction,omitempty"`
	TurnStatus  agentrun.TurnStatus      `json:"turn_status,omitempty"`
	Usage       *agentrun.Usage          `json:"usage,omitempty"`
	Failure     *FailurePayload          `json:"failure,omitempty"`
}

// FailurePayload carries structured provider failure details inside EventPayload.
type FailurePayload struct {
	Code   int32  `json:"code"`
	Reason string `json:"reason"`
	Msg    string `json:"msg"`
}

// UsageSnapshot marshals AccountUsage for ReadUsage responses.
type UsageSnapshot struct {
	Instance  Instance
	UsageJSON json.RawMessage
}

// Service is the stateless execution contract exposed by daemon/cmd/executor.
type Service interface {
	Instance() Instance
	Open(ctx context.Context, nativeSessionID, conversationID string, spec *agentrun.Spec) (OpenResult, error)
	Send(ctx context.Context, nativeSessionID, turnID string, input *agentrun.Input) (SendResult, error)
	Steer(ctx context.Context, nativeSessionID, messageID string, input *agentrun.Input) (CommandResult, error)
	Respond(ctx context.Context, nativeSessionID, interactionID string, resp agentrun.Response) (CommandResult, error)
	SetPermissionMode(ctx context.Context, nativeSessionID string, mode agentrun.PermissionMode) (Instance, error)
	Interrupt(ctx context.Context, nativeSessionID, turnID string) (CommandResult, error)
	StopBackgroundTasks(ctx context.Context, nativeSessionID string, taskRefs []string) (Instance, error)
	Close(ctx context.Context, nativeSessionID string) (Instance, error)

	ListModels(ctx context.Context, provider agentrun.Provider) (Instance, []agentrun.Model, error)
	Probe(ctx context.Context, provider agentrun.Provider) (Instance, agentrun.Runtime, error)
	ListRuntimeSkills(ctx context.Context, provider agentrun.Provider) (Instance, []agentrun.RuntimeSkill, error)
	ListRuntimeMCPServers(ctx context.Context, provider agentrun.Provider) (Instance, []agentrun.RuntimeMCPServer, error)
	ReadUsage(ctx context.Context, provider agentrun.Provider, scope agentrun.UsageScope, force bool) (UsageSnapshot, error)
	GenerateTitle(ctx context.Context, provider agentrun.Provider, model, text string) (Instance, string, error)

	GetStatus(ctx context.Context) StatusSnapshot
	NextBatch(ctx context.Context) (EventBatch, error)
	AckEvents(isResume bool, cursors []SessionCursor) Instance
}
