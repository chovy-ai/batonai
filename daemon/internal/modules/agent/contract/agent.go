// Package contract owns user-created agent definitions, the built-in router assistant, skills, and launch hooks.
//
// Definitions are archived rather than deleted; the built-in assistant (RouterID) has a NULL
// provider, allows editing only instructions, and cannot be archived or restored. At assembly time
// module.go registers the creation hook (agent_id and provider Home) and the definition TurnSource
// (SlotDefinition) on agentconversation. All service methods may be called concurrently. Business
// failures carry the 206xxx codes below; other errors wrap their cause with context. Vocabulary:
// agent.md.
package contract

import (
	"context"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	"github.com/chovy-ai/batonai/shared/errs"
)

// RouterID is the immutable definition ID of the built-in main assistant.
const RouterID = "router"

// Retired 206xxx status codes (never reuse):
//   - 206012–206017, 206020: former agent memory codes (moved to modules/memory, prefix 216)
//   - 206018, 206019, 206021, 206022, 206025: former agent session codes (retired; sessions live in modules/agentconversation)
//   - 206023: invalid_conversation_starter (conversation starters removed)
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
	// ErrInvalidAgentDescription rejects invalid descriptions and descriptions over 255 characters.
	ErrInvalidAgentDescription = errs.New(206024, "invalid_agent_description", "invalid agent description")
)

// Provider selects the runtime used by a preset worker agent. Empty only for RouterID.
type Provider = agentrun.Provider

// Known agent providers.
const (
	ProviderClaude      Provider = agentrun.ProviderClaude
	ProviderCodex       Provider = agentrun.ProviderCodex
	ProviderAntigravity Provider = agentrun.ProviderAntigravity
	ProviderScripted    Provider = agentrun.ProviderScripted
)

// RuntimeSkill is a skill installed locally for a provider.
type RuntimeSkill = agentrun.RuntimeSkill

// Settings holds the fixed provider model settings of a preset worker definition.
// Permission mode is not stored on definitions; child sessions inherit their parent's permission.
type Settings struct {
	Model           string
	ReasoningEffort string
	ServiceTier     string
}

// SettingsPatch updates only the supplied settings; a supplied empty string clears the field.
type SettingsPatch struct {
	Model           *string
	ReasoningEffort *string
	ServiceTier     *string
}

// WithPatch applies the supplied settings fields.
func (s Settings) WithPatch(patch SettingsPatch) Settings {
	if patch.Model != nil {
		s.Model = *patch.Model
	}
	if patch.ReasoningEffort != nil {
		s.ReasoningEffort = *patch.ReasoningEffort
	}
	if patch.ServiceTier != nil {
		s.ServiceTier = *patch.ServiceTier
	}
	return s
}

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

// Config contains the editable definition of an agent. Provider is empty only for RouterID.
type Config struct {
	Name         string
	Description  string
	Avatar       string
	Provider     Provider
	Instructions string
	Settings     Settings
	CustomEnv    map[string]string
	CustomArgs   []string
	MCPConfig    MCPConfig
}

// Input applies supplied fields. Empty values clear optional settings.
// CreateAgent requires Name and Provider. UpdateAgent on RouterID accepts only Instructions.
type Input struct {
	Name         *string
	Description  *string
	Avatar       *string
	Provider     *string
	Instructions *string
	Settings     SettingsPatch
	CustomEnv    *map[string]string
	CustomArgs   *[]string
	MCPConfig    *MCPConfig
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

// Skill is a reusable skill definition with its markdown body and supporting files.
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
