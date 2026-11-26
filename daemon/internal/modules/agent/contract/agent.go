// Package contract defines user-created agents, skills, memory entries and managed sessions.
package contract

import (
	"context"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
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

// Known agent providers.
const (
	ProviderClaude      Provider = agentrun.ProviderClaude
	ProviderCodex       Provider = agentrun.ProviderCodex
	ProviderAntigravity Provider = agentrun.ProviderAntigravity
	ProviderScripted    Provider = agentrun.ProviderScripted
)

// PermissionModeDefault is the default permission mode for newly created agents.
const PermissionModeDefault = agentrun.PermissionModeFullAccess

// Default and valid bounds for per-agent concurrent task execution.
const (
	DefaultMaxConcurrentTasks = 6
	MinMaxConcurrentTasks     = 1
	MaxMaxConcurrentTasks     = 32
)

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
	Provider             Provider
	Instructions         string
	Settings             Settings
	CustomEnv            map[string]string
	CustomArgs           []string
	MCPConfig            MCPConfig
	ConversationStarters []ConversationStarter
	MaxConcurrentTasks   int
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
	MaxConcurrentTasks   *int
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

// DefinitionService manages daemon-local agent definitions and their skill attachments.
type DefinitionService interface {
	CreateAgent(context.Context, *Input) (Agent, error)
	UpdateAgent(context.Context, string, *Input) (Agent, error)
	ArchiveAgent(context.Context, string) (Agent, error)
	RestoreAgent(context.Context, string) (Agent, error)
	GetAgent(context.Context, string) (Agent, error)
	ListAgents(context.Context, bool) ([]Agent, error)
	SetAgentSkills(context.Context, string, []string) (Agent, error)
	SetAgentSkillEnabled(context.Context, string, string, bool) (Agent, error)
	SetDisabledRuntimeSkills(context.Context, string, []string) (Agent, error)
}

// SkillService manages reusable skill definitions and runtime skill discovery.
type SkillService interface {
	CreateSkill(context.Context, SkillInput) (Skill, error)
	UpdateSkill(context.Context, string, SkillUpdate) (Skill, error)
	DeleteSkill(context.Context, string) error
	GetSkill(context.Context, string) (Skill, error)
	ListSkills(context.Context) ([]ListedSkill, error)
	ListRuntimeSkills(context.Context, Provider) ([]RuntimeSkill, error)
	SkillsForLaunch(context.Context, string) ([]Skill, error)
}
