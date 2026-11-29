// Package contract defines delegated tasks, model tools and committed card state.
// IDs are runtime session IDs. Commands are transactional; notifications follow commit.
package contract

import (
	"context"
	"encoding/json"
	"fmt"
	"strings"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/infra/sessioncontext"
	"github.com/chovy-ai/batonai/shared/errs"
)

// Domain errors preserve stable delegation and runtime reason codes.
var (
	ErrDaemonRestarted   = agentrun.ErrDaemonRestarted
	ErrTaskNotFound      = errs.New(214001, "delegation_task_not_found", "sub-task does not exist or belongs to another main session")
	ErrCallerInvalid     = errs.New(214002, "delegation_caller_invalid", "session cannot delegate or token is invalid")
	ErrNoRunningTurn     = errs.New(214003, "delegation_no_running_turn", "main session has no running turn")
	ErrTargetUnavailable = errs.New(214004, "delegation_target_unavailable", "target is unavailable; choose another target")
	ErrInteractionClosed = errs.New(214005, "delegation_interaction_closed", "question or approval is already closed")
)

// Topic, tool identity, task status and routing words form the public protocol.
const (
	Topic            = "delegation"
	EventTaskUpdated = "delegation_task.updated"
	ServerName       = "batonai_delegation"
	TokenPrefix      = "delegation:"
	Queued           = "queued"
	Running          = "running"
	WaitingApproval  = "waiting_approval"
	WaitingAnswer    = "waiting_answer"
	WaitingParent    = "waiting_parent"
	Completed        = "completed"
	Failed           = "failed"
	Interrupted      = "interrupted"
	Cancelled        = "cancelled"
	TargetProvider   = "provider"
	TargetAgent      = "agent"
	RouteParent      = "parent"
	RouteUser        = "user"
)

// MainInstructions controls model collaboration; code deliberately has no review/rejection count.
const MainInstructions = `Use batonai_delegation tools to delegate substantial independent work, or a small task when a suitable agent has special expertise. Do small routine work yourself. Only main conversations may delegate; sub-tasks cannot delegate.
Before delegation, ask together any foreseeable key decisions: changes in goal or scope; irreversible or externally impactful actions; alternatives with a user-visible difference; conflicting requirements or missing essential information; a task still failing after three revision requests. Otherwise begin directly.
Use delegation_targets to find provider and agent IDs. User mentions include structured target IDs. delegation_create takes target {kind,id}, title, task and optional paths. State the goal, acceptance criteria, decisions already made, and what requires a question. Children share your working directory and branch, but see only the task text and files you pass.
After dispatching, end your turn. Do not poll or wait: results and questions wake you automatically. Check every result, read its steps or inspect the workspace when useful, and use delegation_send to have the same task continue with its context. After three unsuccessful revision requests ask the user.
Answer a worker question with delegation_answer if you know the answer. If it is a key decision or uncertain, hand over the original question to the user. Never approve permissions for a child: approvals always go to the user. delegation_cancel cancels only that task's latest assigned round.
When all tasks finish, perform an overall verification. Summarize: what was done; decisions you made for the user; decisions still needed from the user.`

// WorkerInstructions sets the assigned worker scope and result format.
const WorkerInstructions = `You are executing a sub-task for a main conversation. Work in its existing directory and branch. Do not delegate further. Follow the stated scope and acceptance criteria. Ask when a required decision is missing. Finish with these headings: Result; Changes; Validation; Decisions made; Unfinished work or decisions needed. Report evidence and limitations accurately.`

// ToolNames returns the fully-qualified allowlist for a main session.
func ToolNames() []string {
	return []string{"mcp__batonai_delegation__delegation_targets", "mcp__batonai_delegation__delegation_create", "mcp__batonai_delegation__delegation_send", "mcp__batonai_delegation__delegation_read", "mcp__batonai_delegation__delegation_cancel", "mcp__batonai_delegation__delegation_answer"}
}

// MentionsContext renders structured targets into provider-only context; existence is checked on creation.
func MentionsContext(raw json.RawMessage) string {
	var in struct {
		Mentions []Target `json:"mentions"`
	}
	if json.Unmarshal(raw, &in) != nil || len(in.Mentions) == 0 {
		return ""
	}
	var b strings.Builder
	b.WriteString("Delegation targets mentioned in this message:\n")
	for mIndex := range in.Mentions {
		m := in.Mentions[mIndex]
		fmt.Fprintf(&b, "- name=%q kind=%q id=%q\n", m.Name, m.Kind, m.ID)
	}
	return b.String()
}

type (
	// Owner identifies a navigable session owner.
	Owner struct {
		Kind    string `json:"kind"`
		ID      string `json:"id"`
		AgentID string `json:"agent_id,omitempty"`
	}
	// Target identifies a provider or agent available for assignment.
	Target struct {
		Kind        string           `json:"kind"`
		ID          string           `json:"id"`
		Name        string           `json:"name"`
		Description string           `json:"description,omitempty"`
		Models      []agentrun.Model `json:"models,omitempty"`
	}
	// Question describes routing of the original child interaction.
	Question struct {
		Route      string `json:"route"`
		Note       string `json:"note,omitempty"`
		AnsweredBy string `json:"answered_by,omitempty"`
	}
	// TaskState is the full committed snapshot for one task card.
	TaskState struct {
		TaskID             string                       `json:"task_id"`
		Parent             Owner                        `json:"parent"`
		Owner              Owner                        `json:"owner"`
		Target             Target                       `json:"target"`
		Title              string                       `json:"title"`
		Status             string                       `json:"status"`
		Rounds             int32                        `json:"rounds"`
		Interaction        *agentrun.SessionInteraction `json:"interaction,omitempty"`
		Question           *Question                    `json:"question,omitempty"`
		LastMessagePreview string                       `json:"last_message_preview"`
		GrantUses          int32                        `json:"grant_uses"`
		UpdatedAt          time.Time                    `json:"updated_at"`
	}
)

type (
	// Summary counts active and user-actionable tasks for a parent.
	Summary struct {
		Parent  Owner `json:"parent"`
		Running int32 `json:"running"`
		Waiting int32 `json:"waiting"`
	}
	// GrantUse records one automatic application of a parent grant.
	GrantUse struct {
		InteractionID string    `json:"interaction_id"`
		Action        string    `json:"action"`
		Pattern       string    `json:"pattern"`
		CreatedAt     time.Time `json:"created_at"`
	}
	// Caller authenticates a main runtime session.
	Caller struct {
		SessionID string
		Token     string
	}
	// CreateInput assigns a self-contained task to a target.
	CreateInput struct {
		Target          Target
		Title           string
		Task            string
		Paths           []agentrun.PathRef
		Model           string
		ReasoningEffort string
	}
	// SendInput assigns a further round on the same child.
	SendInput struct {
		Text  string
		Paths []agentrun.PathRef
	}
	// ReadInput selects an assigned round and bounded view.
	ReadInput struct {
		TaskID string
		View   string
		Round  int32
		StepID string
		After  string
	}
	// ReadResult contains the task snapshot and requested runtime content.
	ReadResult struct {
		Task   TaskState
		Result *sessioncontext.Result
		Steps  *sessioncontext.StepPage
		Step   *sessioncontext.StepDetail
	}
	// AnswerInput answers or hands over an original question.
	AnswerInput struct {
		TaskID        string
		InteractionID string
		Answers       string
		Handover      bool
		Note          string
	}
)

// Service owns assignment rounds, routing and grants. Calls may run concurrently.
type Service interface {
	Targets(context.Context) ([]Target, error)
	ToolTargets(context.Context, Caller) ([]Target, error)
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

// Session and runtime-neutral values cross the module's anti-corruption adapters unchanged.
type (
	// Session preserves the runtime-neutral contract across module adapters.
	Session = agentrun.Session
	// Event preserves the runtime-neutral contract across module adapters.
	Event = agentrun.SessionEvent
	// TurnContent preserves the runtime-neutral contract across module adapters.
	TurnContent = agentrun.TurnContent
	// TurnPage preserves the runtime-neutral contract across module adapters.
	TurnPage = agentrun.TurnPage
	// QueueContent preserves the runtime-neutral contract across module adapters.
	QueueContent = agentrun.QueueContent
	// QueueAction preserves the runtime-neutral contract across module adapters.
	QueueAction = agentrun.QueueAction
	// Interaction preserves the runtime-neutral contract across module adapters.
	Interaction = agentrun.SessionInteraction
	// InteractionRequest preserves the runtime-neutral contract across module adapters.
	InteractionRequest = agentrun.Interaction
	// Model preserves the runtime-neutral contract across module adapters.
	Model = agentrun.Model
	// PathRef preserves the runtime-neutral contract across module adapters.
	PathRef = agentrun.PathRef
	// ContextInput preserves the runtime-neutral contract across module adapters.
	ContextInput = sessioncontext.SendInput
	// ContextResult preserves the runtime-neutral contract across module adapters.
	ContextResult = sessioncontext.SendResult
	// Result preserves the runtime-neutral contract across module adapters.
	Result = sessioncontext.Result
	// StepPage preserves the runtime-neutral contract across module adapters.
	StepPage = sessioncontext.StepPage
	// StepDetail preserves the runtime-neutral contract across module adapters.
	StepDetail = sessioncontext.StepDetail
)

// Approval is the normalized permission request stored by the runtime.
type Approval = agentrun.Approval

// Submission identifies queued input when reconciling assigned rounds.
type Submission = agentrun.Submission

// Reason preserves the runtime's persisted completion cause.
type Reason = agentrun.Reason

// Message preserves the runtime message identity used to bind an assignment.
type Message = agentrun.Message
