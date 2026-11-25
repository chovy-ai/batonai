// Package definition implements daemon-local agent definition management and skill binding rules.
package definition

import (
	"context"
	"fmt"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agent/contract"
	"github.com/chovy-ai/batonai/daemon/internal/shared/clock"
	"github.com/chovy-ai/batonai/daemon/internal/shared/idgen"
)

// Tx runs repository work inside a write or read transaction.
type Tx interface {
	InTx(ctx context.Context, fn func(context.Context) error) error
	InReadTx(ctx context.Context, fn func(context.Context) error) error
}

// AgentRepo persists agent definitions and skill attachment rows.
type AgentRepo interface {
	CreateAgent(ctx context.Context, id string, cfg *contract.Config, now time.Time) (contract.Agent, error)
	GetAgent(ctx context.Context, id string) (contract.Agent, error)
	ListAgents(ctx context.Context, archived bool) ([]contract.Agent, error)
	AgentNameUsed(ctx context.Context, name, excludeID string) (bool, error)
	UpdateAgent(ctx context.Context, id string, cfg *contract.Config, now time.Time) (contract.Agent, error)
	SetAgentArchivedAt(ctx context.Context, id string, archivedAt *time.Time, now time.Time) (contract.Agent, error)
	SetDisabledRuntimeSkills(ctx context.Context, id string, names []string, now time.Time) (contract.Agent, error)
	TouchAgent(ctx context.Context, id string, now time.Time) (contract.Agent, error)
	ListAgentSkills(ctx context.Context, agentID string) ([]contract.AttachedSkill, error)
	AttachSkill(ctx context.Context, agentID, skillID string, now time.Time) error
	DetachSkill(ctx context.Context, agentID, skillID string) error
	SetAgentSkillEnabled(ctx context.Context, agentID, skillID string, enabled bool) (int64, error)
}

// SkillChecker verifies that a referenced skill exists before attaching it to an agent.
type SkillChecker interface {
	SkillExists(ctx context.Context, id string) error
}

// AvatarStore manages binary avatar references owned by an agent definition.
type AvatarStore interface {
	Get(ctx context.Context, fileID string) error
	Retain(ctx context.Context, fileID, agentID string) error
	Release(ctx context.Context, agentID string) error
}

// LaunchValidator validates custom CLI launch overrides for an agent's provider.
type LaunchValidator interface {
	ValidateLaunch(provider contract.Provider, args []string, env map[string]string) error
}

// AgentDefinition enforces agent definition validation, archival rules, avatar references, and skill links.
type AgentDefinition struct {
	repo    AgentRepo
	skills  SkillChecker
	avatars AvatarStore
	launch  LaunchValidator
	tx      Tx
	clock   clock.Clock
	ids     idgen.Generator
}

var _ contract.DefinitionService = (*AgentDefinition)(nil)

// New constructs an AgentDefinition domain service.
func New(repo AgentRepo, skills SkillChecker, avatars AvatarStore, launch LaunchValidator, tx Tx, clk clock.Clock, ids idgen.Generator) *AgentDefinition {
	return &AgentDefinition{
		repo: repo, skills: skills, avatars: avatars, launch: launch, tx: tx, clock: clk, ids: ids,
	}
}

// CreateAgent validates and saves an agent and its avatar reference atomically.
func (d *AgentDefinition) CreateAgent(ctx context.Context, input *contract.Input) (contract.Agent, error) {
	cfg := contract.Config{
		Settings:           contract.Settings{PermissionMode: contract.PermissionModeDefault},
		MaxConcurrentTasks: contract.DefaultMaxConcurrentTasks,
	}
	if err := d.applyAgentInput(&cfg, input); err != nil {
		return contract.Agent{}, err
	}
	id, err := d.newID()
	if err != nil {
		return contract.Agent{}, fmt.Errorf("assign agent ID: %w", err)
	}
	var result contract.Agent
	err = d.tx.InTx(ctx, func(ctx context.Context) error {
		created, err := d.repo.CreateAgent(ctx, id, &cfg, d.clock.Now())
		if err != nil {
			return fmt.Errorf("insert agent: %w", err)
		}
		if err := d.replaceAvatar(ctx, id, "", cfg.Avatar); err != nil {
			return err
		}
		result = created
		return nil
	})
	if err != nil {
		return contract.Agent{}, fmt.Errorf("create agent: %w", err)
	}
	return result, nil
}

// UpdateAgent validates the merged definition and updates its avatar in the same transaction.
func (d *AgentDefinition) UpdateAgent(ctx context.Context, id string, input *contract.Input) (contract.Agent, error) {
	return d.changeAgent(ctx, id, true, func(ctx context.Context, current contract.Agent) (contract.Agent, error) {
		beforeName := current.Config.Name
		beforeAvatar := current.Config.Avatar
		if err := d.applyAgentInput(&current.Config, input); err != nil {
			return current, err
		}
		if current.Config.Name != beforeName {
			used, err := d.repo.AgentNameUsed(ctx, current.Config.Name, id)
			if err != nil {
				return current, fmt.Errorf("check agent name: %w", err)
			}
			if used {
				return current, contract.ErrAgentNameUsed
			}
		}
		if err := d.replaceAvatar(ctx, id, beforeAvatar, current.Config.Avatar); err != nil {
			return current, err
		}
		updated, err := d.repo.UpdateAgent(ctx, id, &current.Config, d.clock.Now())
		if err != nil {
			return current, fmt.Errorf("save agent definition: %w", err)
		}
		return updated, nil
	})
}

// ArchiveAgent hides an agent from the active list while retaining its definition and skills.
func (d *AgentDefinition) ArchiveAgent(ctx context.Context, id string) (contract.Agent, error) {
	return d.setArchived(ctx, id, true)
}

// RestoreAgent returns an archived agent to the active list.
func (d *AgentDefinition) RestoreAgent(ctx context.Context, id string) (contract.Agent, error) {
	return d.setArchived(ctx, id, false)
}

// GetAgent reads the definition and assignments from one snapshot.
func (d *AgentDefinition) GetAgent(ctx context.Context, id string) (contract.Agent, error) {
	var result contract.Agent
	err := d.tx.InReadTx(ctx, func(ctx context.Context) error {
		value, err := d.repo.GetAgent(ctx, id)
		if err != nil {
			return fmt.Errorf("read agent %q: %w", id, err)
		}
		links, err := d.repo.ListAgentSkills(ctx, id)
		if err != nil {
			return fmt.Errorf("list skills attached to agent %q: %w", id, err)
		}
		value.Skills = links
		result = value
		return nil
	})
	if err != nil {
		return contract.Agent{}, fmt.Errorf("get agent: %w", err)
	}
	return result, nil
}

// ListAgents lists active or archived definitions by name, with their skill assignments.
func (d *AgentDefinition) ListAgents(ctx context.Context, archived bool) ([]contract.Agent, error) {
	var result []contract.Agent
	err := d.tx.InReadTx(ctx, func(ctx context.Context) error {
		agents, err := d.repo.ListAgents(ctx, archived)
		if err != nil {
			return fmt.Errorf("read agent definitions: %w", err)
		}
		result = agents
		return nil
	})
	if err != nil {
		return nil, fmt.Errorf("list agents: %w", err)
	}
	return result, nil
}

// SetAgentSkills replaces an agent's skill attachments. Retained skills keep their enabled state.
func (d *AgentDefinition) SetAgentSkills(ctx context.Context, id string, skillIDs []string) (contract.Agent, error) {
	return d.changeAgent(ctx, id, true, func(ctx context.Context, current contract.Agent) (contract.Agent, error) {
		now := d.clock.Now()
		if err := d.replaceAgentSkills(ctx, id, skillIDs, now); err != nil {
			return current, err
		}
		updated, err := d.repo.TouchAgent(ctx, id, now)
		if err != nil {
			return current, fmt.Errorf("update agent timestamp: %w", err)
		}
		return updated, nil
	})
}

// SetAgentSkillEnabled changes one attachment without replacing other links.
func (d *AgentDefinition) SetAgentSkillEnabled(ctx context.Context, id, skillID string, enabled bool) (contract.Agent, error) {
	return d.changeAgent(ctx, id, true, func(ctx context.Context, current contract.Agent) (contract.Agent, error) {
		affected, err := d.repo.SetAgentSkillEnabled(ctx, id, skillID, enabled)
		if err != nil {
			return current, fmt.Errorf("set skill %q enabled: %w", skillID, err)
		}
		if affected == 0 {
			return current, fmt.Errorf("set skill %q enabled: %w", skillID, contract.ErrAgentSkillNotFound)
		}
		updated, err := d.repo.TouchAgent(ctx, id, d.clock.Now())
		if err != nil {
			return current, fmt.Errorf("update agent timestamp: %w", err)
		}
		return updated, nil
	})
}

// SetDisabledRuntimeSkills replaces the list of locally installed skills to exclude.
func (d *AgentDefinition) SetDisabledRuntimeSkills(ctx context.Context, id string, names []string) (contract.Agent, error) {
	copied := append([]string{}, names...)
	return d.changeAgent(ctx, id, true, func(ctx context.Context, _ contract.Agent) (contract.Agent, error) {
		updated, err := d.repo.SetDisabledRuntimeSkills(ctx, id, copied, d.clock.Now())
		if err != nil {
			return contract.Agent{}, fmt.Errorf("save disabled runtime skills: %w", err)
		}
		return updated, nil
	})
}

func (d *AgentDefinition) setArchived(ctx context.Context, id string, archived bool) (contract.Agent, error) {
	return d.changeAgent(ctx, id, false, func(ctx context.Context, current contract.Agent) (contract.Agent, error) {
		if (current.ArchivedAt != nil) == archived {
			return current, nil
		}
		now := d.clock.Now()
		var archivedAt *time.Time
		if archived {
			archivedAt = &now
		}
		updated, err := d.repo.SetAgentArchivedAt(ctx, id, archivedAt, now)
		if err != nil {
			return current, fmt.Errorf("set agent archive time: %w", err)
		}
		return updated, nil
	})
}

func (d *AgentDefinition) changeAgent(
	ctx context.Context,
	id string,
	requireActive bool,
	change func(context.Context, contract.Agent) (contract.Agent, error),
) (contract.Agent, error) {
	var result contract.Agent
	err := d.tx.InTx(ctx, func(ctx context.Context) error {
		current, err := d.repo.GetAgent(ctx, id)
		if err != nil {
			return fmt.Errorf("read agent %q: %w", id, err)
		}
		if requireActive && current.ArchivedAt != nil {
			return contract.ErrAgentArchived
		}
		updated, err := change(ctx, current)
		if err != nil {
			return err
		}
		links, err := d.repo.ListAgentSkills(ctx, id)
		if err != nil {
			return fmt.Errorf("list skills attached to agent %q: %w", id, err)
		}
		updated.Skills = links
		result = updated
		return nil
	})
	if err != nil {
		return contract.Agent{}, fmt.Errorf("change agent %q: %w", id, err)
	}
	return result, nil
}

func (d *AgentDefinition) replaceAgentSkills(ctx context.Context, id string, desired []string, now time.Time) error {
	links, err := d.repo.ListAgentSkills(ctx, id)
	if err != nil {
		return fmt.Errorf("read agent skill assignments: %w", err)
	}
	keep := make(map[string]bool, len(desired))
	for _, skillID := range desired {
		keep[skillID] = true
	}
	for _, link := range links {
		if keep[link.SkillID] {
			delete(keep, link.SkillID)
			continue
		}
		if err := d.repo.DetachSkill(ctx, id, link.SkillID); err != nil {
			return fmt.Errorf("detach skill %q: %w", link.SkillID, err)
		}
	}
	for skillID := range keep {
		if err := d.skills.SkillExists(ctx, skillID); err != nil {
			return fmt.Errorf("verify skill %q: %w", skillID, err)
		}
		if err := d.repo.AttachSkill(ctx, id, skillID, now); err != nil {
			return fmt.Errorf("attach skill %q: %w", skillID, err)
		}
	}
	return nil
}

func (d *AgentDefinition) replaceAvatar(ctx context.Context, id, before, after string) error {
	if before == after {
		return nil
	}
	if isAvatarFile(before) {
		if err := d.avatars.Release(ctx, id); err != nil {
			return fmt.Errorf("release agent avatar: %w", err)
		}
	}
	if isAvatarFile(after) {
		if err := d.avatars.Get(ctx, after); err != nil {
			return fmt.Errorf("read agent avatar file: %w", err)
		}
		if err := d.avatars.Retain(ctx, after, id); err != nil {
			return fmt.Errorf("retain agent avatar: %w", err)
		}
	}
	return nil
}

func (d *AgentDefinition) newID() (string, error) {
	id, err := d.ids.New()
	if err != nil {
		return "", fmt.Errorf("generate ID: %w", err)
	}
	return id.String(), nil
}
