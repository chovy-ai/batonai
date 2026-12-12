// Package execution implements automatic task scheduling, worktree/in-place workspace isolation,
// agentrun session orchestration, Observer callbacks, recovery, and Issue MCP tool execution.
package execution

import (
	"context"
	"slices"
	"sync"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/modules/issue/contract"
)

// Tx controls SQLite transaction boundaries and post-commit callbacks.
type Tx interface {
	InTx(ctx context.Context, fn func(context.Context) error) error
	InReadTx(ctx context.Context, fn func(context.Context) error) error
	AfterCommit(ctx context.Context, fn func(context.Context))
}

// Followup runs after the enclosing SQLite transaction commits.
type Followup func(context.Context) error

// AgentSkill is a launch skill supplied by modules/agent.
type AgentSkill struct {
	Name        string
	Description string
	Content     string
	Files       []AgentSkillFile
}

// AgentSkillFile is a supporting file inside a launch skill.
type AgentSkillFile struct {
	Path    string
	Content string
}

// AgentMCPServer configures a user-defined MCP server on an agent.
type AgentMCPServer struct {
	Command string
	Args    []string
	Env     map[string]string
	URL     string
}

// AgentConfig carries agent launch settings read from modules/agent/contract.
type AgentConfig struct {
	ID                    string
	Name                  string
	Provider              string
	Instructions          string
	Model                 string
	ReasoningEffort       string
	ServiceTier           string
	PermissionMode        string
	CustomEnv             map[string]string
	CustomArgs            []string
	MCPServers            map[string]AgentMCPServer
	DisabledRuntimeSkills []string
	MaxConcurrentTasks    int
	Archived              bool
}

// ProjectResourceInfo describes a local directory resource bound to a project.
type ProjectResourceInfo struct {
	Path          string
	Label         string
	ExecutionMode string // "worktree" or "in_place"
}

// ProjectInfo describes minimal project metadata needed during task preparation.
type ProjectInfo struct {
	ID        string
	Title     string
	Resources []ProjectResourceInfo
}

// RepoProbe describes the Git readiness of a local directory.
type RepoProbe struct {
	IsGitRepo bool
	GitRoot   string
	HasHead   bool
}

// WorktreeWorkspace describes a prepared worktree workspace.
type WorktreeWorkspace struct {
	GitRoot      string
	WorktreeRoot string
	WorkDir      string
	BranchName   string
	Reused       bool
}

// RuntimeSession is a minimal projection of an agentrun.Session.
type RuntimeSession struct {
	ID                  string
	OwnerID             string
	Provider            string
	Cwd                 string
	ActiveTurnID        string
	LastSeq             int64
	PendingInteractions int
}

// MemoryTurn holds prepared memory instructions, reminder, and writable dirs for one issue turn.
type MemoryTurn struct {
	Attached     bool
	Instructions string
	Reminder     string
	WritableDirs []string
	Commit       func(context.Context)
}

// RuntimeLaunch bundles agent settings, skills, memory dirs, and Issue MCP credentials for one turn.
type RuntimeLaunch struct {
	IssueID               string
	SessionID             string
	Provider              string
	Instructions          string
	MemoryAttached        bool
	MemoryDirs            []string
	Env                   map[string]string
	Args                  []string
	MCPServers            map[string]AgentMCPServer
	Skills                []AgentSkill
	DisabledRuntimeSkills []string
}

// RuntimeSendInput supplies text, files, paths, and launch configuration for agentrun.Send.
type RuntimeSendInput struct {
	Text                string
	Context             string
	Files               []contract.FileRef
	Paths               []contract.PathRef
	ResumesInteractions []string
	Launch              *RuntimeLaunch
}

// RuntimeSendResult is the durable outcome of opening a runtime turn.
type RuntimeSendResult struct {
	Session  RuntimeSession
	TurnID   string
	StartSeq int64
	Events   []contract.SessionEvent
	Followup Followup
}

// DetachedInteraction is an interaction answered after daemon restart.
type DetachedInteraction struct {
	ID      string
	Kind    string
	Request string
	Status  string
	Answer  string
}

// RuntimeAnswerResult is the outcome of answering an interaction.
type RuntimeAnswerResult struct {
	Events               []contract.SessionEvent
	DetachedInteractions []DetachedInteraction
	Followup             Followup
}

// TaskRepository persists issue_task rows and reads related issue/comment/activity state.
type TaskRepository interface {
	GetIssue(ctx context.Context, issueID string) (contract.Issue, error)
	GetStatus(ctx context.Context, key string) (contract.IssueStatus, error)
	NextIssueListSeq(ctx context.Context) (int64, error)
	UpdateIssue(ctx context.Context, item *contract.Issue) (contract.Issue, error)
	ListIssueFiles(ctx context.Context, issueID string) ([]contract.FileRef, error)
	ListIssueLabels(ctx context.Context, issueID string) ([]contract.IssueLabel, error)
	GetComment(ctx context.Context, commentID string) (contract.IssueComment, error)
	ListCommentFiles(ctx context.Context, commentID string) ([]contract.FileRef, error)
	ListCommentFilesByIssue(ctx context.Context, issueID string) (map[string][]contract.FileRef, error)
	ListCommentsByIssue(ctx context.Context, issueID string) ([]contract.IssueComment, error)
	CountCommentsBySourceTask(ctx context.Context, taskID string) (int, error)
	CreateActivity(ctx context.Context, item *contract.IssueActivity) (contract.IssueActivity, error)

	CreateTask(ctx context.Context, item *contract.IssueTask) (contract.IssueTask, error)
	GetTask(ctx context.Context, taskID string) (contract.IssueTask, error)
	ListTasksByIssue(ctx context.Context, issueID string) ([]contract.IssueTask, error)
	GetQueuedTaskForIssueAgent(ctx context.Context, issueID, agentID string) (contract.IssueTask, bool, error)
	GetActiveTaskForIssue(ctx context.Context, issueID string) (contract.IssueTask, bool, error)
	GetRunningTaskForTool(ctx context.Context, issueID, sessionID string) (contract.IssueTask, bool, error)
	GetTaskByTurnID(ctx context.Context, turnID string) (contract.IssueTask, bool, error)
	ListQueuedTasksByAgent(ctx context.Context, agentID string) ([]contract.IssueTask, error)
	CountActiveTasksByAgent(ctx context.Context, agentID string) (int, error)
	ListDistinctQueuedAgentIDs(ctx context.Context) ([]string, error)
	ListUnfinishedTasks(ctx context.Context) ([]contract.IssueTask, error)
	ListActiveTasksByIssue(ctx context.Context, issueID string) ([]contract.IssueTask, error)
	FindReusableSessionTask(ctx context.Context, issueID, agentID, cwd string) (contract.IssueTask, bool, error)
	ListDistinctSessionIDsByIssue(ctx context.Context, issueID string) ([]string, error)
	FindLatestSessionTaskByIssue(ctx context.Context, issueID string) (contract.IssueTask, bool, error)
	ClaimQueuedTask(ctx context.Context, taskID string) (bool, error)
	RequeuePreparingTask(ctx context.Context, taskID string) (bool, error)
	UpdateTaskCoalescedComments(ctx context.Context, taskID string, ids []string) (contract.IssueTask, error)
	MarkTaskRunning(ctx context.Context, item *contract.IssueTask) (contract.IssueTask, error)
	FinishTask(ctx context.Context, item *contract.IssueTask) (contract.IssueTask, error)
	CancelQueuedOrPreparingTasksByIssue(ctx context.Context, issueID string, endedAt time.Time) error
}

// AgentProvider reads agent definitions, skills, and prepares memory turns via downstream contracts.
type AgentProvider interface {
	GetAgent(ctx context.Context, agentID string) (AgentConfig, error)
	SkillsForLaunch(ctx context.Context, agentID string) ([]AgentSkill, error)
	PrepareMemoryTurn(ctx context.Context, sessionID, agentID, cwd string, first bool) MemoryTurn
	DeleteMemorySession(ctx context.Context, sessionID string)
}

// ProjectProvider reads project resources from the embedded project sub-domain.
type ProjectProvider interface {
	GetProject(ctx context.Context, projectID string) (ProjectInfo, error)
}

// WorktreeManager wraps infra/worktree and default issue workspace directory creation.
type WorktreeManager interface {
	Probe(ctx context.Context, dir string) (RepoProbe, error)
	Ensure(ctx context.Context, repoPath, ownerID, branchName string) (WorktreeWorkspace, error)
	Remove(ctx context.Context, repoPath, worktreePath string) error
	Inspect(ctx context.Context, worktreePath string) (contract.WorktreeStatus, error)
	EnsureIssueWorkspace(issueID string) (string, error)
	CanonicalPath(path string) (string, error)
}

// RuntimeGateway wraps infra/agentrun and infra/credential.
type RuntimeGateway interface {
	Create(ctx context.Context, issueID, agentID, provider, cwd string, cfg *AgentConfig) (RuntimeSession, error)
	Get(ctx context.Context, sessionID string) (RuntimeSession, error)
	Send(ctx context.Context, sessionID string, in *RuntimeSendInput) (RuntimeSendResult, error)
	Steer(ctx context.Context, sessionID, turnID string, text string, files []contract.FileRef, paths []contract.PathRef) error
	IsSteerRaceErr(err error) bool
	Interrupt(ctx context.Context, sessionID, turnID string) (Followup, error)
	Delete(ctx context.Context, sessionID string) (Followup, error)
	Answer(ctx context.Context, sessionID, interactionID, status, answer string) (RuntimeAnswerResult, error)
	ListTurns(ctx context.Context, sessionID string, beforeIndex int64, limit int32) (contract.TurnPage, error)
	ListEvents(ctx context.Context, sessionID string, afterSeq int64, limit int32) (contract.EventPage, error)
	ReadTurn(ctx context.Context, sessionID, turnID string) (contract.TurnContent, error)
	ReadChange(ctx context.Context, sessionID string, seq int64, index int32) (contract.FileEdit, error)
	ListRecoverable(ctx context.Context) ([]RuntimeSession, error)
	Recover(ctx context.Context, sessionID string) ([]contract.SessionEvent, error)
	VerifyToolToken(issueID, sessionID, token string) bool
	DaemonRestartedCode() int32
}

// FileResolver looks up local disk paths for filestore IDs (for Issue MCP and prompts).
type FileResolver interface {
	LocalPath(ctx context.Context, fileID string) (string, error)
}

// JobQueue dispatches background work via infra/asyncjobqueue.
type JobQueue interface {
	Enqueue(key string, fn func(context.Context) error)
}

// EventPublisher emits real-time issue, task, activity, and task-event notifications.
type EventPublisher interface {
	PublishIssueUpdated(ctx context.Context, listSeq int64, item *contract.Issue)
	PublishActivityCreated(ctx context.Context, item *contract.IssueActivity)
	PublishTaskUpdated(ctx context.Context, item *contract.IssueTask)
	PublishTaskEvents(ctx context.Context, taskID string, events []contract.SessionEvent)
}

// BoardPort exposes narrow board operations needed by Issue MCP tools.
type BoardPort interface {
	GetIssue(ctx context.Context, issueID string) (contract.Issue, error)
	UpdateIssue(ctx context.Context, issueID string, patch *contract.UpdateIssuePatch) (contract.Issue, error)
	ListSubIssues(ctx context.Context, parentIssueID string) ([]contract.Issue, error)
	AncestryDepth(ctx context.Context, issueID string) (int, error)
	CreateIssue(ctx context.Context, input *contract.CreateIssueInput) (contract.Issue, error)
}

// CommentPort exposes narrow comment operations needed by Observer fallback and Issue MCP tools.
type CommentPort interface {
	ListRecentComments(ctx context.Context, issueID string, limit int) ([]contract.IssueComment, error)
	CreateComment(ctx context.Context, input *contract.CreateCommentInput) (contract.IssueComment, error)
	CreateSystemOrAgentCommentInTx(ctx context.Context, input *contract.CreateCommentInput) (contract.IssueComment, error)
}

type inPlaceSlot struct {
	holderTaskID string
	waiters      map[string]struct{}
}

// inPlaceLockTable serializes concurrent in_place tasks targeting the same canonical directory
// and records waiting agent IDs so they are woken as soon as the holder releases the slot.
type inPlaceLockTable struct {
	mu     sync.Mutex
	byPath map[string]*inPlaceSlot
	byTask map[string]string
}

func newInPlaceLockTable() *inPlaceLockTable {
	return &inPlaceLockTable{
		byPath: make(map[string]*inPlaceSlot),
		byTask: make(map[string]string),
	}
}

func (l *inPlaceLockTable) tryAcquire(realPath, taskID, agentID string) bool {
	l.mu.Lock()
	defer l.mu.Unlock()
	slot, busy := l.byPath[realPath]
	if !busy {
		l.byPath[realPath] = &inPlaceSlot{
			holderTaskID: taskID,
			waiters:      make(map[string]struct{}),
		}
		l.byTask[taskID] = realPath
		return true
	}
	if slot.holderTaskID == taskID {
		return true
	}
	if agentID != "" {
		slot.waiters[agentID] = struct{}{}
	}
	return false
}

func (l *inPlaceLockTable) releaseForTask(taskID string) []string {
	l.mu.Lock()
	defer l.mu.Unlock()
	realPath, ok := l.byTask[taskID]
	if !ok {
		return nil
	}
	delete(l.byTask, taskID)
	slot, exists := l.byPath[realPath]
	if !exists || slot.holderTaskID != taskID {
		return nil
	}
	delete(l.byPath, realPath)
	if len(slot.waiters) == 0 {
		return nil
	}
	waiters := make([]string, 0, len(slot.waiters))
	for agentID := range slot.waiters {
		waiters = append(waiters, agentID)
	}
	slices.Sort(waiters)
	return waiters
}
