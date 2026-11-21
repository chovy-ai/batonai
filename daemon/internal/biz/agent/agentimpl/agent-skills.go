package agentimpl

import (
	"context"
	"fmt"

	"github.com/chovy-ai/batonai/daemon/internal/biz/agent"
	"github.com/chovy-ai/batonai/daemon/internal/platform/agentrun"
	queries "github.com/chovy-ai/batonai/daemon/internal/platform/store/agent"
)

// SetAgentSkills replaces an agent's skill attachments. Retained skills keep their enabled state.
func (s *Service) SetAgentSkills(ctx context.Context, id string, skillIDs []string) (agent.Agent, error) {
	return s.changeAgent(ctx, id, true, func(ctx context.Context, q *queries.Queries, row queries.Agent) (queries.Agent, error) {
		if err := replaceAgentSkills(ctx, q, id, skillIDs, s.clock.Now().UnixMilli()); err != nil {
			return row, err
		}
		return s.touchAgent(ctx, q, id)
	})
}

func replaceAgentSkills(ctx context.Context, q *queries.Queries, id string, desired []string, now int64) error {
	links, err := q.ListAgentSkills(ctx, id)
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
		if err := q.DetachSkill(ctx, queries.DetachSkillParams{AgentID: id, SkillID: link.SkillID}); err != nil {
			return fmt.Errorf("detach skill %q: %w", link.SkillID, err)
		}
	}
	for skillID := range keep {
		if _, err := readSkillRow(ctx, q, skillID); err != nil {
			return err
		}
		if err := q.AttachSkill(ctx, queries.AttachSkillParams{AgentID: id, SkillID: skillID, CreatedAt: now}); err != nil {
			return fmt.Errorf("attach skill %q: %w", skillID, err)
		}
	}
	return nil
}

// SetAgentSkillEnabled changes one attachment without replacing other links.
func (s *Service) SetAgentSkillEnabled(ctx context.Context, id, skillID string, enabled bool) (agent.Agent, error) {
	return s.changeAgent(ctx, id, true, func(ctx context.Context, q *queries.Queries, row queries.Agent) (queries.Agent, error) {
		affected, err := q.SetAgentSkillEnabled(ctx, queries.SetAgentSkillEnabledParams{
			AgentID: id, SkillID: skillID, Enabled: boolInt(enabled),
		})
		if err != nil {
			return row, fmt.Errorf("set skill %q enabled: %w", skillID, err)
		}
		if affected == 0 {
			return row, fmt.Errorf("set skill %q enabled: %w", skillID, agent.ErrAgentSkillNotFound)
		}
		return s.touchAgent(ctx, q, id)
	})
}

// SetDisabledRuntimeSkills replaces the list of locally installed skills to exclude.
func (s *Service) SetDisabledRuntimeSkills(ctx context.Context, id string, names []string) (agent.Agent, error) {
	data, err := encode(append([]string{}, names...))
	if err != nil {
		return agent.Agent{}, fmt.Errorf("encode disabled runtime skills: %w", err)
	}
	return s.changeAgent(ctx, id, true, func(ctx context.Context, q *queries.Queries, _ queries.Agent) (queries.Agent, error) {
		row, err := q.SetDisabledRuntimeSkills(ctx, queries.SetDisabledRuntimeSkillsParams{
			ID: id, DisabledRuntimeSkills: data, UpdatedAt: s.clock.Now().UnixMilli(),
		})
		if err != nil {
			return row, fmt.Errorf("save disabled runtime skills: %w", err)
		}
		return row, nil
	})
}

func (s *Service) touchAgent(ctx context.Context, q *queries.Queries, id string) (queries.Agent, error) {
	row, err := q.TouchAgent(ctx, queries.TouchAgentParams{ID: id, UpdatedAt: s.clock.Now().UnixMilli()})
	if err != nil {
		return row, fmt.Errorf("update agent timestamp: %w", err)
	}
	return row, nil
}

// ListRuntimeSkills delegates local skill discovery to the requested provider.
func (s *Service) ListRuntimeSkills(ctx context.Context, provider agentrun.Provider) ([]agentrun.RuntimeSkill, error) {
	skills, err := s.runtime.RuntimeSkills(ctx, provider)
	if err != nil {
		return nil, fmt.Errorf("list %s runtime skills: %w: %w", provider, agentrun.FailureCode(err), err)
	}
	return skills, nil
}

// SkillsForLaunch reads the current contents of enabled attachments in one snapshot.
// It joins any existing transaction when preparing a send.
func (s *Service) SkillsForLaunch(ctx context.Context, id string) ([]agentrun.Skill, error) {
	var result []agentrun.Skill
	err := s.store.InReadTx(ctx, func(ctx context.Context) error {
		q := s.queries(ctx)
		if _, err := readAgentRow(ctx, q, id); err != nil {
			return err
		}
		rows, err := q.ListEnabledSkills(ctx, id)
		if err != nil {
			return fmt.Errorf("read enabled skills: %w", err)
		}
		files, err := q.ListEnabledSkillFiles(ctx, id)
		if err != nil {
			return fmt.Errorf("read enabled skill files: %w", err)
		}
		skillFiles := make(map[string][]agentrun.SkillFile)
		for _, file := range files {
			skillFiles[file.SkillID] = append(skillFiles[file.SkillID], agentrun.SkillFile{Path: file.Path, Content: file.Content})
		}
		result = make([]agentrun.Skill, 0, len(rows))
		for _, row := range rows {
			result = append(result, agentrun.Skill{
				Name: row.Name, Description: row.Description, Content: row.Content, Files: skillFiles[row.ID],
			})
		}
		return nil
	})
	if err != nil {
		return nil, fmt.Errorf("build launch skills for agent %q: %w", id, err)
	}
	return result, nil
}
