// Package agent defines user-created agents, skills, memory entries and managed sessions.
package agent

import (
	"context"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/platform/agentmemory"
	"github.com/chovy-ai/batonai/daemon/internal/platform/agentrun"
	"github.com/chovy-ai/batonai/shared/errs"
)

var (
	// ErrAgentNotFound reports that the agent does not exist.
	ErrAgentNotFound = errs.New(206001, "agent_not_found", "agent not found")
	// ErrAgentArchived reports that the agent is archived.
	ErrAgentArchived = errs.New(206002, "agent_archived", "agent is archived")
	// ErrAgentNameUsed reports that another agent has the requested name.
	ErrAgentNameUsed = errs.New(206003, "agent_name_used", "agent name already in use")
	// ErrSkillNotFound reports that the skill does not exist.
	ErrSkillNotFound = errs.New(206004, "skill_not_found", "skill not found")
	// ErrSkillNameUsed reports that another skill has the requested name.
	ErrSkillNameUsed = errs.New(206005, "skill_name_used", "skill name already in use")
	// ErrInvalidSkillName rejects names that cannot be used as skill directories.
	ErrInvalidSkillName = errs.New(206006, "invalid_skill_name", "invalid skill name")
	// ErrInvalidSkillPath rejects invalid or conflicting supporting file paths.
	ErrInvalidSkillPath = errs.New(206007, "invalid_skill_path", "invalid skill file path")
	// ErrInvalidAgentLaunch reports an invalid launch override.
	ErrInvalidAgentLaunch = errs.New(206008, "invalid_agent_launch", "invalid agent launch configuration")
	// ErrInvalidAgentName rejects empty or invalid agent names.
	ErrInvalidAgentName = errs.New(206009, "invalid_agent_name", "invalid agent name")
	// ErrInvalidAgentAvatar rejects malformed emoji avatars.
	ErrInvalidAgentAvatar = errs.New(206010, "invalid_agent_avatar", "invalid agent avatar")
	// ErrAgentSkillNotFound reports that the skill is missing from the agent.
	ErrAgentSkillNotFound = errs.New(206011, "agent_skill_not_found", "skill is not attached to the agent")
	// ErrInvalidConversationStarter rejects an invalid label, prompt or starter count.
	ErrInvalidConversationStarter = errs.New(206023, "invalid_conversation_starter", "invalid conversation starter")
	// ErrInvalidAgentDescription rejects invalid descriptions and descriptions over 255 characters.
	ErrInvalidAgentDescription = errs.New(206024, "invalid_agent_description", "invalid agent description")
)

// Provider selects the runtime used by an agent.
type Provider = agentrun.Provider

// SettingsPatch updates supplied provider settings.
type SettingsPatch = agentrun.SettingsPatch

// RuntimeSkill is a skill installed locally for a provider.
type RuntimeSkill = agentrun.RuntimeSkill

// MCPServer is the command or URL configuration stored under a server name in mcp_config.
type MCPServer struct {
	Command string            `json:"command,omitempty"`
	Args    []string          `json:"args,omitempty"`
	Env     map[string]string `json:"env,omitempty"`
	URL     string            `json:"url,omitempty"`
}

// MCPConfig uses the MCP configuration file's mcpServers shape.
type MCPConfig struct {
	Servers map[string]MCPServer `json:"mcpServers"`
}

// ConversationStarter pairs the displayed label with the prompt sent to the agent.
type ConversationStarter struct {
	Label  string `json:"label"`
	Prompt string `json:"prompt"`
}

// Config contains the editable definition shared by an agent's sessions.
type Config struct {
	Name                 string
	Description          string
	Avatar               string
	Provider             agentrun.Provider
	Instructions         string
	Settings             agentrun.Settings
	CustomEnv            map[string]string
	CustomArgs           []string
	MCPConfig            MCPConfig
	ConversationStarters []ConversationStarter
}

// Input applies supplied fields. Empty values clear optional settings. Create requires Name and Provider.
type Input struct {
	Name                 *string
	Description          *string
	Avatar               *string
	Provider             *string
	Instructions         *string
	Settings             SettingsPatch
	CustomEnv            *map[string]string
	CustomArgs           *[]string
	MCPConfig            *MCPConfig
	ConversationStarters *[]ConversationStarter
}

// Agent is a stored definition with its attached skills.
type Agent struct {
	ID                    string
	Config                Config
	Skills                []AttachedSkill
	DisabledRuntimeSkills []string
	ArchivedAt            *time.Time
	CreatedAt             time.Time
	UpdatedAt             time.Time
}

// AttachedSkill is a skill attached to an agent, including paused attachments.
type AttachedSkill struct {
	SkillID string
	Enabled bool
}

// Skill is a definition with its markdown body and supporting files.
type Skill struct {
	ID          string
	Name        string
	Description string
	Content     string
	Files       []SkillFile
	CreatedAt   time.Time
	UpdatedAt   time.Time
}

// SkillFile is content at a relative path inside the skill directory.
type SkillFile struct{ Path, Content string }

// SkillInput creates a skill with an empty body.
type SkillInput struct{ Name, Description string }

// SkillUpdate applies supplied edits. A supplied Files value replaces the set of files.
type SkillUpdate struct {
	Name        *string
	Description *string
	Content     *string
	Files       *[]SkillFile
}

// SkillAgent identifies an agent using a skill.
type SkillAgent struct{ ID, Name string }

// ListedSkill includes the agents using a skill, including paused attachments.
type ListedSkill struct {
	Skill
	Agents []SkillAgent
}

// Service reads and edits daemon-local definitions. Calls are safe for concurrent use. Writes
// participate in the caller's transaction and return coded errors for validation and conflicts.
// ListRuntimeSkills reads the provider's local skill catalog.
//
//go:generate go tool mockgen -destination=agenttest/mock.go -package=agenttest github.com/chovy-ai/batonai/daemon/internal/biz/agent Service
type Service interface {
	MemoryService
	SessionService
	CreateAgent(context.Context, *Input) (Agent, error)
	UpdateAgent(context.Context, string, *Input) (Agent, error)
	ArchiveAgent(context.Context, string) (Agent, error)
	RestoreAgent(context.Context, string) (Agent, error)
	GetAgent(context.Context, string) (Agent, error)
	ListAgents(context.Context, bool) ([]Agent, error)
	CreateSkill(context.Context, SkillInput) (Skill, error)
	UpdateSkill(context.Context, string, SkillUpdate) (Skill, error)
	DeleteSkill(context.Context, string) error
	GetSkill(context.Context, string) (Skill, error)
	ListSkills(context.Context) ([]ListedSkill, error)
	SetAgentSkills(context.Context, string, []string) (Agent, error)
	SetAgentSkillEnabled(context.Context, string, string, bool) (Agent, error)
	SetDisabledRuntimeSkills(context.Context, string, []string) (Agent, error)
	ListRuntimeSkills(context.Context, Provider) ([]RuntimeSkill, error)
}

var (
	// ErrMemoryNotFound reports a missing entry.
	ErrMemoryNotFound = errs.New(206012, "memory_not_found", "memory entry not found")
	// ErrMemoryExists reports an occupied memory path.
	ErrMemoryExists = errs.New(206013, "memory_exists", "memory entry already exists")
	// ErrMemoryConflict requires a reload before saving.
	ErrMemoryConflict = errs.New(206014, "memory_conflict", "memory entry conflict")
	// ErrMemoryTooLarge rejects oversized bodies.
	ErrMemoryTooLarge = errs.New(206015, "memory_too_large", "memory body exceeds 8KB")
	// ErrInvalidMemoryPath rejects unsupported entry paths.
	ErrInvalidMemoryPath = errs.New(206016, "invalid_memory_path", "invalid memory path")
	// ErrInvalidMemory rejects malformed entry metadata or bodies.
	ErrInvalidMemory = errs.New(206017, "invalid_memory", "invalid memory entry")
	// ErrInvalidMemoryToken rejects a bad token or a removed session.
	ErrInvalidMemoryToken = errs.New(206020, "invalid_memory_token", "invalid memory token")
)

// MemoryEntry describes a stored memory entry.
type MemoryEntry = agentmemory.Entry

// MemoryHit is a full-text search result.
type MemoryHit = agentmemory.Hit

// TrashEntry identifies a recoverable memory entry.
type TrashEntry = agentmemory.TrashEntry

// MemoryIndex contains the complete current MEMORY.md text and its absolute directory.
type MemoryIndex struct {
	Index string
	Root  string
}

// MemoryWrite supplies validated entry fields and the optional version read by an editor.
type MemoryWrite struct {
	Path, Title, Description, Body string
	Update                         bool
	ExpectedUpdatedAt              *time.Time
}

// MemoryAccess identifies an authenticated MCP session, or a local user request.
type MemoryAccess struct {
	AgentID, SessionID, Token string
	Tool                      bool
}

// MemoryService handles memory rules for both local users and session-scoped tools.
type MemoryService interface {
	GetMemoryIndex(ctx context.Context, agentID string) (MemoryIndex, error)
	WriteMemoryDocument(ctx context.Context, agentID, path, document string, expectedUpdatedAt *time.Time) (MemoryEntry, error)
	ListMemory(context.Context, MemoryAccess) ([]MemoryEntry, error)
	ReadMemory(context.Context, MemoryAccess, string) (MemoryEntry, error)
	SearchMemory(context.Context, MemoryAccess, string) ([]MemoryHit, error)
	WriteMemory(context.Context, MemoryAccess, *MemoryWrite) (MemoryEntry, error)
	DeleteMemory(context.Context, MemoryAccess, string) error
	ListTrash(context.Context, string) ([]TrashEntry, error)
	ReadTrash(context.Context, string, string) (MemoryEntry, error)
	RestoreMemory(context.Context, string, string) (MemoryEntry, error)
	ClearMemory(context.Context, string) error
}

var (
	// ErrSessionNotFound reports a missing session or a session belonging to another agent.
	ErrSessionNotFound = errs.New(206018, "agent_session_not_found", "agent session not found")
	// ErrDirectoryLocked rejects changing the directory after a session starts.
	ErrDirectoryLocked = errs.New(206019, "agent_session_directory_locked", "agent session directory is locked")
	// ErrInteractionNotPending reports that the interaction cannot accept an answer.
	ErrInteractionNotPending = errs.New(206021, "agent_session_interaction_not_pending", "interaction is no longer pending")
	// ErrInvalidAnswer reports that the answer does not match the interaction.
	ErrInvalidAnswer = errs.New(206022, "agent_session_invalid_interaction_answer", "interaction answer is invalid")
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

// SessionKey names a session in its owning agent.
type SessionKey struct{ AgentID, SessionID string }

// Session is the agent session summary and its current execution state.
type Session struct {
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

// Message is an input message recorded in the session.
type Message = agentrun.Message

// SessionEvent is a durable event in a session.
type SessionEvent = agentrun.SessionEvent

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

// SessionService owns the lazy sessions associated with an agent. Mutations
// check ownership and archival and publish only after the transaction commits.
type SessionService interface {
	CreateSession(context.Context, string, string) (Session, error)
	ListSessions(context.Context, string, bool, int64) (SessionPage, error)
	GetSession(context.Context, SessionKey) (Session, error)
	ListTurns(context.Context, SessionKey, int64, int32) (TurnPage, error)
	ListEvents(context.Context, SessionKey, int64, int32) (EventPage, error)
	UpdateSession(context.Context, SessionKey, SessionPatch) (Session, error)
	UpdateSettings(context.Context, SessionKey, SettingsPatch) (Session, error)
	SetDirectory(context.Context, SessionKey, string) (Session, error)
	DeleteSession(context.Context, SessionKey) error
	Send(context.Context, SessionKey, *SessionInput) (Turn, error)
	Steer(context.Context, SessionKey, string, *SessionInput) (Message, error)
	Interrupt(context.Context, SessionKey, string) error
	AnswerInteraction(context.Context, SessionKey, string, string, string) error
}

// TurnContent includes a turn's messages, events and interactions.
type TurnContent = agentrun.TurnContent

// SessionInteraction is a pending or resolved interaction.
type SessionInteraction = agentrun.SessionInteraction
