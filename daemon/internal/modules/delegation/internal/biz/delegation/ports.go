// Package delegation orchestrates the 2-level delegation tree, rounds, wakes, question forwarding, and grants.
package delegation

import (
	"context"
	"encoding/json"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/modules/delegation/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/delegation/internal/biz/grant"
	"github.com/chovy-ai/batonai/daemon/internal/modules/delegation/internal/biz/question"
	"github.com/chovy-ai/batonai/daemon/internal/modules/delegation/internal/biz/task"
	"github.com/chovy-ai/batonai/daemon/internal/modules/delegation/internal/biz/tree"
)

// Repo is the transactional SQLite storage owned by the delegation module (4 tables).
type Repo interface {
	InsertRound(ctx context.Context, r *task.Round) error
	ListRoundsByChild(ctx context.Context, childID string) ([]task.Round, error)
	ListUnreportedRounds(ctx context.Context) ([]task.Round, error)
	ListUnreportedRoundsByChild(ctx context.Context, childID string) ([]task.Round, error)
	ListRoundsByWake(ctx context.Context, wakeSubmissionID string) ([]task.Round, error)
	ListTrackedChildIDs(ctx context.Context) ([]string, error)
	UpdateRound(ctx context.Context, r *task.Round) error
	DeleteRoundsByChild(ctx context.Context, childID string) error

	InsertQuestion(ctx context.Context, q *question.Record) error
	GetQuestion(ctx context.Context, childID, interactionID string) (question.Record, bool, error)
	ListQuestionsByChild(ctx context.Context, childID string) ([]question.Record, error)
	ListOpenQuestionsByHolder(ctx context.Context, holderID string) ([]question.Record, error)
	ListOpenQuestions(ctx context.Context) ([]question.Record, error)
	UpdateQuestionCompare(ctx context.Context, q *question.Record, expectedRoute, expectedHolder string) (bool, error)
	DeleteQuestionsByChild(ctx context.Context, childID string) error

	InsertGrant(ctx context.Context, g grant.Rule) error
	ListGrantsByRoot(ctx context.Context, rootID string) ([]grant.Rule, error)
	DeleteGrantsByRoot(ctx context.Context, rootID string) error

	InsertGrantUse(ctx context.Context, childID string, use contract.GrantUse) error
	ListGrantUsesByChild(ctx context.Context, childID string) ([]contract.GrantUse, error)
	DeleteGrantUsesByChild(ctx context.Context, childID string) error
}

// Tx manages SQLite transactions and post-commit callbacks.
type Tx interface {
	InTx(ctx context.Context, fn func(context.Context) error) error
	InReadTx(ctx context.Context, fn func(context.Context) error) error
	AfterCommit(ctx context.Context, fn func(context.Context))
}

// SessionInfo is the subset of agentconversation.Session used by delegation.
type SessionInfo struct {
	ID              string
	ParentSessionID string
	RootSessionID   string
	AgentID         string
	Provider        string
	Cwd             string
	Title           string
	PermissionMode  string
	Depth           int
	Archived        bool
	RunningTurnID   string
	CreatedAt       time.Time
}

// Node converts SessionInfo to a tree.Node.
func (s *SessionInfo) Node() tree.Node {
	return tree.Node{
		ID:            s.ID,
		ParentID:      s.ParentSessionID,
		RootID:        tree.RootOf(s.ID, s.RootSessionID),
		Depth:         s.Depth,
		AgentID:       s.AgentID,
		Cwd:           s.Cwd,
		Archived:      s.Archived,
		RunningTurnID: s.RunningTurnID,
	}
}

// SessionState is the wake and routing state of a session.
type SessionState struct {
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

// ParentQuestionState converts SessionState to question.ParentState.
func (s *SessionState) ParentQuestionState() question.ParentState {
	return question.ParentState{
		RootArchived:         s.RootArchived,
		Running:              s.Running,
		QueuePaused:          s.QueuePaused,
		InterruptedByRestart: s.InterruptedByRestart,
	}
}

// ChildCreateSpec specifies a child session created inside a delegation transaction.
type ChildCreateSpec struct {
	ID              string
	ParentSessionID string
	RootSessionID   string
	AgentID         string
	Provider        string
	Cwd             string
	Title           string
	Model           string
	ReasoningEffort string
	ServiceTier     string
	PermissionMode  string
}

// SendSpec submits a message to a session via agentconversation.
type SendSpec struct {
	Text           string
	Paths          []contract.PathRef
	Kind           string
	Context        string
	HoldForRestart bool
}

// SendOutcome identifies the created submission and optional opened turn.
type SendOutcome struct {
	SubmissionID string
	TurnID       string
}

// TurnInfo is a minimal view of one persisted turn.
type TurnInfo struct {
	ID            string
	Index         int64
	Status        string
	ReasonCode    int32
	UpdatedAt     time.Time
	SubmissionIDs []string
	FirstMsgText  string
}

// EventInfo is one committed session event observed post-commit.
type EventInfo struct {
	Seq     int64
	TurnID  string
	Type    string
	Payload json.RawMessage
}

// TurnInputInfo is the session/submission data passed into PrepareTurn.
type TurnInputInfo struct {
	SessionID       string
	ParentSessionID string
	RootSessionID   string
	Depth           int
	Compact         bool
	Mentions        []tree.TargetMention
}

// TurnOutput is delegation's contribution to SlotDelegation.
type TurnOutput struct {
	Instructions string
	Context      string
	IncludeTools bool
}

// Sessions adapts agentconversation's contracts for delegation.
type Sessions interface {
	VerifyToken(ctx context.Context, sessionID, token string) error
	Get(ctx context.Context, id string) (SessionInfo, bool, error)
	GetMany(ctx context.Context, ids []string) ([]SessionInfo, error)
	ChildSessions(ctx context.Context, parentID string) ([]SessionInfo, error)
	RecentChildCwds(ctx context.Context, limit int) ([]string, error)
	State(ctx context.Context, id string) (SessionState, bool, error)
	ListInteractions(ctx context.Context, sessionID string, pendingOnly bool) ([]contract.Interaction, error)
	ListTurns(ctx context.Context, sessionID string, beforeIndex int64, limit int32) ([]TurnInfo, bool, error)
	QueuedSubmissionIDs(ctx context.Context, sessionID string) (ids []string, revision int64, err error)

	ReadResult(ctx context.Context, sessionID, turnID string) (contract.Result, error)
	ListSteps(ctx context.Context, sessionID, turnID, after string, limit int32) (contract.StepPage, error)
	ReadStep(ctx context.Context, sessionID, itemID string) (contract.StepDetail, error)

	CreateChild(ctx context.Context, spec *ChildCreateSpec) error
	AddChildEntry(ctx context.Context, parentID, childID string) error
	Send(ctx context.Context, sessionID string, spec *SendSpec) (SendOutcome, error)
	Amend(ctx context.Context, sessionID, submissionID string, spec *SendSpec) (bool, error)
	Withdraw(ctx context.Context, sessionID, submissionID string) (bool, error)
	RemoveQueued(ctx context.Context, sessionID, submissionID string, revision int64) error
	ResumeQueue(ctx context.Context, sessionID string) error
	CancelChild(ctx context.Context, parentID, childID, turnID string) error
	DeleteChild(ctx context.Context, childID string) error
	AnswerInteraction(ctx context.Context, sessionID, interactionID, status, answerJSON string) error
}

// AgentSpec is the subset of an agent definition needed by delegation.
type AgentSpec struct {
	ID              string
	Name            string
	Description     string
	Provider        string
	Model           string
	ReasoningEffort string
	ServiceTier     string
	Archived        bool
}

// Agents reads agent definitions without depending on agent internals.
type Agents interface {
	ListActiveWorkers(ctx context.Context) ([]AgentSpec, error)
	GetAgent(ctx context.Context, id string) (AgentSpec, bool, error)
}

// ProviderSpec describes an installed provider and its models.
type ProviderSpec struct {
	ID        string
	Name      string
	Available bool
	Models    []contract.Model
}

// Providers reads installed providers and model catalogs.
type Providers interface {
	ListProviders(ctx context.Context) ([]ProviderSpec, error)
	ListModels(ctx context.Context, provider string) ([]contract.Model, error)
}

// Jobs serializes async post-commit notifications by key (parent session ID).
type Jobs interface {
	Enqueue(key string, fn func(context.Context) error)
}

// Publisher pushes committed TaskState updates over the daemon stream.
type Publisher interface {
	Publish(ctx context.Context, state *contract.TaskState)
}
