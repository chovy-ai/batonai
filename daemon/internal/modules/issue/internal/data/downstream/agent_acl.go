package downstream

import (
	"context"
	"errors"
	"fmt"
	"maps"
	"slices"

	agentcontract "github.com/chovy-ai/batonai/daemon/internal/modules/agent/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/issue/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/issue/internal/biz/board"
	"github.com/chovy-ai/batonai/daemon/internal/modules/issue/internal/biz/execution"
	bizproject "github.com/chovy-ai/batonai/daemon/internal/modules/issue/internal/biz/project"
)

// AgentACL adapts modules/agent/contract services to issue project, board, and execution ports.
type AgentACL struct {
	definitions agentcontract.DefinitionService
	skills      agentcontract.SkillService
	memory      agentcontract.MemoryService
}

var (
	_ bizproject.AgentLookup  = (*AgentACL)(nil)
	_ board.AgentLookup       = (*AgentACL)(nil)
	_ execution.AgentProvider = (*AgentACL)(nil)
)

// NewAgentACL constructs an AgentACL backed by agent contract services.
func NewAgentACL(
	definitions agentcontract.DefinitionService,
	skills agentcontract.SkillService,
	memory agentcontract.MemoryService,
) *AgentACL {
	return &AgentACL{
		definitions: definitions,
		skills:      skills,
		memory:      memory,
	}
}

// VerifyActiveAgent checks that agentID exists and is not archived for issue assignment.
func (a *AgentACL) VerifyActiveAgent(ctx context.Context, agentID string) error {
	return a.verifyActiveAgent(ctx, agentID, contract.ErrIssueAssigneeUnavailable)
}

// VerifyActiveLeadAgent checks that agentID exists and is not archived for project lead assignment.
func (a *AgentACL) VerifyActiveLeadAgent(ctx context.Context, agentID string) error {
	return a.verifyActiveAgent(ctx, agentID, contract.ErrProjectLeadUnavailable)
}

// GetAgent loads an agent's execution configuration for task preparation.
func (a *AgentACL) GetAgent(ctx context.Context, agentID string) (execution.AgentConfig, error) {
	if a.definitions == nil {
		return execution.AgentConfig{}, contract.ErrIssueAssigneeUnavailable
	}
	item, err := a.definitions.GetAgent(ctx, agentID)
	if err != nil {
		if errors.Is(err, agentcontract.ErrAgentNotFound) {
			return execution.AgentConfig{}, contract.ErrIssueAssigneeUnavailable
		}
		return execution.AgentConfig{}, fmt.Errorf("get agent %s: %w", agentID, err)
	}
	servers := make(map[string]execution.AgentMCPServer, len(item.Config.MCPConfig.Servers))
	for name, srv := range item.Config.MCPConfig.Servers {
		servers[name] = execution.AgentMCPServer{
			Command: srv.Command,
			Args:    slices.Clone(srv.Args),
			Env:     maps.Clone(srv.Env),
			URL:     srv.URL,
		}
	}
	return execution.AgentConfig{
		ID:                    item.ID,
		Name:                  item.Config.Name,
		Provider:              string(item.Config.Provider),
		Instructions:          item.Config.Instructions,
		Model:                 item.Config.Settings.Model,
		ReasoningEffort:       item.Config.Settings.ReasoningEffort,
		ServiceTier:           item.Config.Settings.ServiceTier,
		PermissionMode:        string(item.Config.Settings.PermissionMode),
		CustomEnv:             maps.Clone(item.Config.CustomEnv),
		CustomArgs:            slices.Clone(item.Config.CustomArgs),
		MCPServers:            servers,
		DisabledRuntimeSkills: slices.Clone(item.DisabledRuntimeSkills),
		MaxConcurrentTasks:    item.Config.MaxConcurrentTasks,
		Archived:              item.ArchivedAt != nil,
	}, nil
}

// SkillsForLaunch loads enabled skills attached to agentID.
func (a *AgentACL) SkillsForLaunch(ctx context.Context, agentID string) ([]execution.AgentSkill, error) {
	if a.skills == nil {
		return nil, nil
	}
	items, err := a.skills.SkillsForLaunch(ctx, agentID)
	if err != nil {
		return nil, fmt.Errorf("load launch skills for agent %s: %w", agentID, err)
	}
	out := make([]execution.AgentSkill, 0, len(items))
	for i := range items {
		sk := &items[i]
		files := make([]execution.AgentSkillFile, 0, len(sk.Files))
		for _, f := range sk.Files {
			files = append(files, execution.AgentSkillFile{Path: f.Path, Content: f.Content})
		}
		out = append(out, execution.AgentSkill{
			Name:        sk.Name,
			Description: sk.Description,
			Content:     sk.Content,
			Files:       files,
		})
	}
	return out, nil
}

// GetMemoryIndex loads the agent's current MEMORY.md index text.
func (a *AgentACL) GetMemoryIndex(ctx context.Context, agentID string) (string, error) {
	if a.memory == nil {
		return "", nil
	}
	idx, err := a.memory.GetMemoryIndex(ctx, agentID)
	if err != nil {
		return "", fmt.Errorf("load memory index for agent %s: %w", agentID, err)
	}
	return idx.Index, nil
}

func (a *AgentACL) verifyActiveAgent(ctx context.Context, agentID string, unavailableErr error) error {
	if a.definitions == nil {
		return unavailableErr
	}
	item, err := a.definitions.GetAgent(ctx, agentID)
	if err != nil {
		if errors.Is(err, agentcontract.ErrAgentNotFound) || errors.Is(err, agentcontract.ErrAgentArchived) {
			return unavailableErr
		}
		return fmt.Errorf("lookup agent %s: %w", agentID, err)
	}
	if item.ArchivedAt != nil {
		return unavailableErr
	}
	return nil
}
