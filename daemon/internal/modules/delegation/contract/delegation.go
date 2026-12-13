// Package contract defines delegated tasks, model tools, and committed card state.
//
// A task ID is the child session ID, and the 2-level call tree (depth 0 main → depth 1 → depth 2)
// is derived from session.parent_session_id and session.root_session_id. Commands are
// transactional; wake notifications and card pushes run after commit via asyncjobqueue.
//
// From module.go, the module registers ObserveEvents, BeforeDelete, and its TurnSource at
// SlotDelegation on agentconversation, and provides a Recovery lifecycle unit that runs after
// agentconversation-recovery and before httpserver.
//
// Vocabulary: delegation.md.
package contract

import (
	"context"
	"encoding/json"
	"time"

	"github.com/chovy-ai/batonai/shared/errs"
)

// Domain errors preserve stable delegation status codes and reasons.
var (
	// ErrTaskNotFound reports a missing task or one owned by another parent session.
	ErrTaskNotFound = errs.New(214001, "delegation_task_not_found", "sub-task does not exist or belongs to another parent session")
	// ErrCallerInvalid rejects a caller that cannot delegate (e.g. depth 2) or has an invalid token.
	ErrCallerInvalid = errs.New(214002, "delegation_caller_invalid", "session cannot delegate or token is invalid")
	// ErrNoRunningTurn requires the calling parent session to have an active running turn.
	ErrNoRunningTurn = errs.New(214003, "delegation_no_running_turn", "parent session has no running turn")
	// ErrTargetUnavailable rejects a missing, archived, or unconfigured target.
	ErrTargetUnavailable = errs.New(214004, "delegation_target_unavailable", "target is unavailable; choose another target")
	// ErrInteractionClosed rejects answers to an already resolved question or approval.
	ErrInteractionClosed = errs.New(214005, "delegation_interaction_closed", "question or approval is already closed")
)

// Topic, tool identity, round origins, scopes, task statuses, and routing constants.
const (
	Topic            = "delegation"
	EventTaskUpdated = "delegation_task.updated"
	ServerName       = "batonai_delegation"

	OriginAssigned = "assigned"
	OriginWoken    = "woken"

	ScopeOnce        = "once"
	ScopeSession     = "session"
	ScopeRootSession = "root_session"

	Queued          = "queued"
	Running         = "running"
	WaitingApproval = "waiting_approval"
	WaitingAnswer   = "waiting_answer"
	WaitingParent   = "waiting_parent"
	Completed       = "completed"
	Failed          = "failed"
	Interrupted     = "interrupted"
	Cancelled       = "cancelled"

	TargetProvider = "provider"
	TargetAgent    = "agent"

	RouteParent = "parent"
	RouteUser   = "user"
)

// Self-contained value types on the delegation contract surface (no cross-module contract imports).
type (
	// Interaction is one persisted approval or question interaction.
	Interaction struct {
		ID         string          `json:"interaction_id"`
		TurnID     string          `json:"turn_id"`
		ItemID     string          `json:"item_id"`
		Kind       string          `json:"kind"`
		Status     string          `json:"status"`
		Detached   bool            `json:"detached"`
		CreatedAt  time.Time       `json:"created_at"`
		Request    json.RawMessage `json:"request"`
		Answer     json.RawMessage `json:"answer"`
		ResolvedAt *time.Time      `json:"resolved_at"`
	}
	// Approval is the normalized permission request stored on an interaction.
	Approval struct {
		Tool    string          `json:"tool,omitempty"`
		Command string          `json:"command,omitempty"`
		Input   json.RawMessage `json:"input,omitempty"`
	}
	// ReasoningEffort is one reasoning effort option for a model.
	ReasoningEffort struct {
		ID          string `json:"id"`
		Description string `json:"description,omitempty"`
	}
	// ServiceTier is one service tier option for a model.
	ServiceTier struct {
		ID          string `json:"id"`
		Name        string `json:"name,omitempty"`
		Description string `json:"description,omitempty"`
	}
	// Model is a model offered by a provider.
	Model struct {
		ID                     string            `json:"id"`
		Name                   string            `json:"name"`
		Description            string            `json:"description,omitempty"`
		Default                bool              `json:"is_default,omitempty"`
		ReasoningEfforts       []ReasoningEffort `json:"reasoning_efforts,omitempty"`
		DefaultReasoningEffort string            `json:"default_reasoning_effort,omitempty"`
		ServiceTiers           []ServiceTier     `json:"service_tiers,omitempty"`
		DefaultServiceTier     string            `json:"default_service_tier,omitempty"`
	}
	// PathRef identifies a workspace path passed to a child task.
	PathRef struct {
		Path string `json:"path"`
		Kind string `json:"kind,omitempty"`
	}
	// Reason is a persisted failure or stop cause.
	Reason struct {
		Code int32  `json:"code"`
		Msg  string `json:"msg"`
	}
	// Result is a turn's outcome and bounded last assistant text.
	Result struct {
		Status string  `json:"status"`
		Error  *Reason `json:"error,omitempty"`
		Text   string  `json:"text"`
	}
	// Step locates one top-level command, file_change, or tool_call item of a turn.
	Step struct {
		ID       string   `json:"step_id"`
		Kind     string   `json:"kind"`
		Status   string   `json:"status"`
		Command  string   `json:"command,omitempty"`
		ExitCode *int     `json:"exit_code,omitempty"`
		Paths    []string `json:"paths,omitempty"`
		Tool     string   `json:"tool,omitempty"`
	}
	// StepPage pages a turn's top-level steps.
	StepPage struct {
		Steps     []Step `json:"steps"`
		NextAfter string `json:"next_after,omitempty"`
	}
	// StepDetail is one step with bounded content.
	StepDetail struct {
		Step
		Output string `json:"output,omitempty"`
		Input  string `json:"input,omitempty"`
		Result string `json:"result,omitempty"`
	}
)

// Owner identifies a session node in the delegation tree.
type Owner struct {
	ID      string `json:"id"`
	AgentID string `json:"agent_id,omitempty"`
}

// Target describes a selectable provider or preset agent definition.
type Target struct {
	Kind        string  `json:"kind"`
	ID          string  `json:"id"`
	Name        string  `json:"name"`
	Description string  `json:"description,omitempty"`
	Models      []Model `json:"models,omitempty"`
}

// ToolTargetsResult returns selectable targets together with recently used child working directories.
type ToolTargetsResult struct {
	Targets    []Target `json:"targets"`
	RecentCwds []string `json:"recent_cwds,omitempty"`
}

// Question describes where a child's pending or answered question is routed.
type Question struct {
	Route      string `json:"route"`
	Note       string `json:"note,omitempty"`
	AnsweredBy string `json:"answered_by,omitempty"`
}

// TaskState is the committed card state of one delegated child session.
type TaskState struct {
	TaskID             string       `json:"task_id"`
	Parent             Owner        `json:"parent"`
	Owner              Owner        `json:"owner"`
	Target             Target       `json:"target"`
	Title              string       `json:"title"`
	Status             string       `json:"status"`
	Rounds             int32        `json:"rounds"`
	Depth              int32        `json:"depth"`
	RootSessionID      string       `json:"root_session_id"`
	RunningChildren    int32        `json:"running_children"`
	Interaction        *Interaction `json:"interaction,omitempty"`
	Question           *Question    `json:"question,omitempty"`
	LastMessagePreview string       `json:"last_message_preview"`
	GrantUses          int32        `json:"grant_uses"`
	UpdatedAt          time.Time    `json:"updated_at"`
}

// Summary counts active and user-actionable tasks across an entire root session tree.
type Summary struct {
	Parent  Owner `json:"parent"`
	Running int32 `json:"running"`
	Waiting int32 `json:"waiting"`
}

// GrantUse records one automatic application of a tree-wide root_session approval grant.
type GrantUse struct {
	InteractionID string    `json:"interaction_id"`
	Action        string    `json:"action"`
	Pattern       string    `json:"pattern"`
	CreatedAt     time.Time `json:"created_at"`
}

// Caller authenticates a calling session using its shared session tool token.
type Caller struct {
	SessionID string
	Token     string
}

// CreateInput assigns a self-contained task to a provider or preset agent target.
type CreateInput struct {
	Target          Target
	Title           string
	Task            string
	Paths           []PathRef
	Model           string
	ReasoningEffort string
	Cwd             string
}

// SendInput assigns a further round on an existing child session.
type SendInput struct {
	Text  string
	Paths []PathRef
}

// ReadInput selects an assigned round and bounded view.
type ReadInput struct {
	TaskID string
	View   string
	Round  int32
	StepID string
	After  string
}

// ReadResult contains the task snapshot and requested turn content.
type ReadResult struct {
	Task   TaskState
	Result *Result
	Steps  *StepPage
	Step   *StepDetail
}

// AnswerInput answers or hands over an original child question held by the caller.
type AnswerInput struct {
	TaskID        string
	InteractionID string
	Answers       string
	Handover      bool
	Note          string
}

// Service owns assignment rounds, question routing, tree-wide grants, and wake notifications.
type Service interface {
	Targets(context.Context) ([]Target, error)
	ToolTargets(context.Context, Caller) (ToolTargetsResult, error)
	Create(context.Context, Caller, *CreateInput) (TaskState, error)
	Send(context.Context, Caller, string, *SendInput) (TaskState, error)
	Read(context.Context, Caller, ReadInput) (ReadResult, error)
	Cancel(context.Context, Caller, string) (TaskState, error)
	Answer(context.Context, Caller, AnswerInput) (bool, error)
	GetTasks(context.Context, []string) ([]TaskState, error)
	ListSummaries(context.Context) ([]Summary, error)
	AnswerQuestion(context.Context, string, string, string) error
	AnswerApproval(context.Context, string, string, string, string) error
	ListGrantUses(context.Context, string) ([]GrantUse, error)
}
