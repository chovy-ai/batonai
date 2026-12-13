// Package launch implements the agent creation hook (agent_id and provider Home) and the
// definition TurnSource (instructions, skills, MCP servers, env, args, and archived Hold).
package launch

import (
	"context"
	"fmt"
	"maps"
	"path/filepath"
	"slices"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agent/contract"
)

// routerHome switches whether the built-in router assistant uses a dedicated provider Home.
// Phase 1 runs the main session in the user's own provider directory (B7).
const routerHome = false

// AgentReader loads an agent definition inside the caller's transaction.
type AgentReader interface {
	GetAgent(ctx context.Context, id string) (contract.Agent, error)
}

// SkillReader loads an agent's enabled skills and supporting files inside the caller's transaction.
type SkillReader interface {
	ListEnabledSkillsForAgent(ctx context.Context, agentID string) ([]contract.Skill, error)
}

// CreateInput is the subset of session creation inputs needed to assign AgentID and Home.
type CreateInput struct {
	Main     bool
	AgentID  string
	Provider contract.Provider
}

// CreateResult is the deterministic AgentID and provider Home for a session or native session.
type CreateResult struct {
	AgentID string
	Home    string
}

// TurnInput is the session metadata read by the definition TurnSource.
type TurnInput struct {
	AgentID   string
	Provider  contract.Provider
	Home      string
	FirstTurn bool
}

// MCPServer is one external MCP server contributed by a definition.
type MCPServer struct {
	Name    string
	Command string
	Args    []string
	Env     map[string]string
	URL     string
}

// TurnPart is the definition contribution to a turn's provider launch.
type TurnPart struct {
	Hold                  bool
	Instructions          string
	Skills                []contract.Skill
	DisabledRuntimeSkills []string
	MCPServers            []MCPServer
	Env                   map[string]string
	Args                  []string
}

// Provider computes creation hooks and definition turn parts from stored definitions and skills.
type Provider struct {
	agents  AgentReader
	skills  SkillReader
	dataDir string
}

// New constructs a Provider using dataDir (<paths.Data()>) to derive per-agent provider Homes.
func New(agents AgentReader, skills SkillReader, dataDir string) *Provider {
	return &Provider{agents: agents, skills: skills, dataDir: dataDir}
}

// Home returns the isolated provider configuration directory for an agent definition.
func (p *Provider) Home(agentID string, provider contract.Provider) string {
	return filepath.Join(p.dataDir, "agents", agentID, "home", string(provider))
}

// OnCreate assigns the deterministic AgentID and Home for a new session or native session (BL §5).
func (p *Provider) OnCreate(ctx context.Context, in CreateInput) (CreateResult, error) {
	if in.Main {
		home := ""
		if routerHome {
			home = p.Home(contract.RouterID, in.Provider)
		}
		return CreateResult{AgentID: contract.RouterID, Home: home}, nil
	}
	if in.AgentID == "" {
		return CreateResult{}, nil
	}
	def, err := p.agents.GetAgent(ctx, in.AgentID)
	if err != nil {
		return CreateResult{}, fmt.Errorf("read agent definition for session creation: %w", err)
	}
	if def.ArchivedAt != nil {
		return CreateResult{}, fmt.Errorf("create session for archived agent %q: %w", in.AgentID, contract.ErrAgentArchived)
	}
	home := p.Home(def.ID, in.Provider)
	if def.ID == contract.RouterID && !routerHome {
		home = ""
	}
	return CreateResult{AgentID: def.ID, Home: home}, nil
}

// PrepareTurn builds the definition's TurnPart from a single SQLite read snapshot (BL §6).
func (p *Provider) PrepareTurn(ctx context.Context, in TurnInput) (TurnPart, error) {
	if in.AgentID == "" {
		return TurnPart{}, nil
	}
	def, err := p.agents.GetAgent(ctx, in.AgentID)
	if err != nil {
		return TurnPart{}, fmt.Errorf("read agent definition for turn: %w", err)
	}
	if def.ID == contract.RouterID {
		return TurnPart{Instructions: def.Config.Instructions}, nil
	}
	part := TurnPart{
		Hold:                  def.ArchivedAt != nil,
		Instructions:          def.Config.Instructions,
		DisabledRuntimeSkills: slices.Clone(def.DisabledRuntimeSkills),
		MCPServers:            sortedMCPServers(def.Config.MCPConfig.Servers),
	}
	if len(def.Config.CustomEnv) > 0 {
		part.Env = maps.Clone(def.Config.CustomEnv)
	}
	if in.Provider == def.Config.Provider && len(def.Config.CustomArgs) > 0 {
		part.Args = slices.Clone(def.Config.CustomArgs)
	}
	effectiveHome := in.Home
	if effectiveHome == "" && in.FirstTurn {
		effectiveHome = p.Home(def.ID, in.Provider)
	}
	if effectiveHome != "" {
		skills, err := p.skills.ListEnabledSkillsForAgent(ctx, def.ID)
		if err != nil {
			return TurnPart{}, fmt.Errorf("read enabled skills for turn: %w", err)
		}
		part.Skills = skills
	}
	return part, nil
}

func sortedMCPServers(servers map[string]contract.MCPServer) []MCPServer {
	if len(servers) == 0 {
		return nil
	}
	names := make([]string, 0, len(servers))
	for name := range servers {
		names = append(names, name)
	}
	slices.Sort(names)
	out := make([]MCPServer, 0, len(names))
	for _, name := range names {
		srv := servers[name]
		out = append(out, MCPServer{
			Name:    name,
			Command: srv.Command,
			Args:    slices.Clone(srv.Args),
			Env:     maps.Clone(srv.Env),
			URL:     srv.URL,
		})
	}
	return out
}
