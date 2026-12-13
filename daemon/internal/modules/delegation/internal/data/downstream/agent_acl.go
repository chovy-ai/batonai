package downstream

import (
	"context"
	"errors"
	"fmt"

	agentcontract "github.com/chovy-ai/batonai/daemon/internal/modules/agent/contract"
	bizdel "github.com/chovy-ai/batonai/daemon/internal/modules/delegation/internal/biz/delegation"
)

// AgentACL reads active preset worker definitions from modules/agent (filtering out router).
type AgentACL struct {
	definitions agentcontract.DefinitionService
}

var _ bizdel.Agents = (*AgentACL)(nil)

// NewAgentACL constructs an AgentACL backed by agent.DefinitionService.
func NewAgentACL(definitions agentcontract.DefinitionService) *AgentACL {
	return &AgentACL{definitions: definitions}
}

// ListActiveWorkers returns active non-router agent definitions.
func (a *AgentACL) ListActiveWorkers(ctx context.Context) ([]bizdel.AgentSpec, error) {
	defs, err := a.definitions.ListAgents(ctx, false)
	if err != nil {
		return nil, fmt.Errorf("list active agents: %w", err)
	}
	out := make([]bizdel.AgentSpec, 0, len(defs))
	for i := range defs {
		d := &defs[i]
		if d.ID == agentcontract.RouterID {
			continue
		}
		out = append(out, agentSpecFromDef(d))
	}
	return out, nil
}

// GetAgent reads one agent definition; returns ok=false when missing.
func (a *AgentACL) GetAgent(ctx context.Context, id string) (bizdel.AgentSpec, bool, error) {
	def, err := a.definitions.GetAgent(ctx, id)
	if errors.Is(err, agentcontract.ErrAgentNotFound) {
		return bizdel.AgentSpec{}, false, nil
	}
	if err != nil {
		return bizdel.AgentSpec{}, false, fmt.Errorf("read agent %q: %w", id, err)
	}
	return agentSpecFromDef(&def), true, nil
}

func agentSpecFromDef(d *agentcontract.Agent) bizdel.AgentSpec {
	return bizdel.AgentSpec{
		ID:              d.ID,
		Name:            d.Config.Name,
		Description:     d.Config.Description,
		Provider:        string(d.Config.Provider),
		Model:           d.Config.Settings.Model,
		ReasoningEffort: d.Config.Settings.ReasoningEffort,
		ServiceTier:     d.Config.Settings.ServiceTier,
		Archived:        d.ArchivedAt != nil,
	}
}
