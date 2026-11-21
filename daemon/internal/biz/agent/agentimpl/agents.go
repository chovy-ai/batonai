package agentimpl

import (
	"context"
	"database/sql"
	"errors"
	"fmt"

	"github.com/chovy-ai/batonai/daemon/internal/biz/agent"
	"github.com/chovy-ai/batonai/daemon/internal/platform/agentrun"
	queries "github.com/chovy-ai/batonai/daemon/internal/platform/store/agent"
)

// CreateAgent validates and saves an agent and its avatar reference atomically.
func (s *Service) CreateAgent(ctx context.Context, input *agent.Input) (agent.Agent, error) {
	config := agent.Config{Settings: agentrun.Settings{PermissionMode: agentrun.PermissionModeDefault}}
	if err := s.applyAgentInput(&config, input); err != nil {
		return agent.Agent{}, err
	}
	id, err := s.newID()
	if err != nil {
		return agent.Agent{}, fmt.Errorf("assign agent ID: %w", err)
	}
	var result agent.Agent
	err = s.store.InTx(ctx, func(ctx context.Context) error {
		now := s.clock.Now().UnixMilli()
		params, err := encodeAgent(&config, id, now)
		if err != nil {
			return err
		}
		row, err := s.queries(ctx).CreateAgent(ctx, queries.CreateAgentParams{
			ID: id, Name: params.Name, Description: params.Description, Avatar: params.Avatar,
			Provider: params.Provider, Instructions: params.Instructions, Model: params.Model,
			ReasoningEffort: params.ReasoningEffort, ServiceTier: params.ServiceTier, PermissionMode: params.PermissionMode,
			CustomEnv: params.CustomEnv, CustomArgs: params.CustomArgs, McpConfig: params.McpConfig,
			ConversationStarters: params.ConversationStarters, CreatedAt: now, UpdatedAt: now,
		})
		if errors.Is(err, sql.ErrNoRows) {
			return fmt.Errorf("insert agent: %w: %w", agent.ErrAgentNameUsed, err)
		}
		if err != nil {
			return fmt.Errorf("insert agent: %w", err)
		}
		if err := s.replaceAvatar(ctx, id, "", config.Avatar); err != nil {
			return err
		}
		result, err = agentFromRow(&row)
		return err
	})
	if err != nil {
		return agent.Agent{}, fmt.Errorf("create agent: %w", err)
	}
	return result, nil
}

// UpdateAgent validates the merged definition and updates its avatar in the same transaction.
func (s *Service) UpdateAgent(ctx context.Context, id string, input *agent.Input) (agent.Agent, error) {
	return s.changeAgent(ctx, id, true, func(ctx context.Context, q *queries.Queries, row queries.Agent) (queries.Agent, error) {
		value, err := agentFromRow(&row)
		if err != nil {
			return row, err
		}
		if err := s.applyAgentInput(&value.Config, input); err != nil {
			return row, err
		}
		if value.Config.Name != row.Name {
			used, err := q.AgentNameUsed(ctx, queries.AgentNameUsedParams{Name: value.Config.Name, ID: id})
			if err != nil {
				return row, fmt.Errorf("check agent name: %w", err)
			}
			if used {
				return row, agent.ErrAgentNameUsed
			}
		}
		params, err := encodeAgent(&value.Config, id, s.clock.Now().UnixMilli())
		if err != nil {
			return row, err
		}
		if err := s.replaceAvatar(ctx, id, row.Avatar.String, value.Config.Avatar); err != nil {
			return row, err
		}
		row, err = q.UpdateAgent(ctx, params)
		if err != nil {
			return row, fmt.Errorf("save agent definition: %w", err)
		}
		return row, nil
	})
}

// ArchiveAgent hides an agent from the active list while retaining its definition and skills.
func (s *Service) ArchiveAgent(ctx context.Context, id string) (agent.Agent, error) {
	return s.setArchived(ctx, id, true)
}

// RestoreAgent returns an archived agent to the active list.
func (s *Service) RestoreAgent(ctx context.Context, id string) (agent.Agent, error) {
	return s.setArchived(ctx, id, false)
}

func (s *Service) setArchived(ctx context.Context, id string, archived bool) (agent.Agent, error) {
	return s.changeAgent(ctx, id, false, func(ctx context.Context, q *queries.Queries, row queries.Agent) (queries.Agent, error) {
		if row.ArchivedAt.Valid == archived {
			return row, nil
		}
		now := s.clock.Now().UnixMilli()
		row, err := q.SetAgentArchivedAt(ctx, queries.SetAgentArchivedAtParams{
			ID: id, UpdatedAt: now, ArchivedAt: sql.NullInt64{Int64: now, Valid: archived},
		})
		if err != nil {
			return row, fmt.Errorf("set agent archive time: %w", err)
		}
		return row, nil
	})
}

// GetAgent reads the definition and assignments from one snapshot.
func (s *Service) GetAgent(ctx context.Context, id string) (agent.Agent, error) {
	var result agent.Agent
	err := s.store.InReadTx(ctx, func(ctx context.Context) error {
		q := s.queries(ctx)
		row, err := readAgentRow(ctx, q, id)
		if err != nil {
			return err
		}
		result, err = agentWithSkills(ctx, q, &row)
		return err
	})
	if err != nil {
		return agent.Agent{}, fmt.Errorf("get agent: %w", err)
	}
	return result, nil
}

// ListAgents lists active or archived definitions by name, with their skill assignments.
func (s *Service) ListAgents(ctx context.Context, archived bool) ([]agent.Agent, error) {
	var result []agent.Agent
	err := s.store.InReadTx(ctx, func(ctx context.Context) error {
		q := s.queries(ctx)
		filter := sql.NullInt64{Int64: boolInt(archived), Valid: true}
		rows, err := q.ListAgents(ctx, filter)
		if err != nil {
			return fmt.Errorf("read agent definitions: %w", err)
		}
		links, err := q.ListAgentSkillsByArchived(ctx, filter)
		if err != nil {
			return fmt.Errorf("read agent skill assignments: %w", err)
		}
		skills := make(map[string][]agent.AttachedSkill)
		for _, link := range links {
			skills[link.AgentID] = append(skills[link.AgentID], agent.AttachedSkill{SkillID: link.SkillID, Enabled: link.Enabled != 0})
		}
		result = make([]agent.Agent, 0, len(rows))
		for i := range rows {
			value, err := agentFromRow(&rows[i])
			if err != nil {
				return err
			}
			value.Skills = skills[value.ID]
			result = append(result, value)
		}
		return nil
	})
	if err != nil {
		return nil, fmt.Errorf("list agents: %w", err)
	}
	return result, nil
}

func (s *Service) changeAgent(ctx context.Context, id string, requireActive bool, change func(context.Context, *queries.Queries, queries.Agent) (queries.Agent, error)) (agent.Agent, error) {
	var result agent.Agent
	err := s.store.InTx(ctx, func(ctx context.Context) error {
		q := s.queries(ctx)
		row, err := readAgentRow(ctx, q, id)
		if err != nil {
			return err
		}
		if requireActive && row.ArchivedAt.Valid {
			return agent.ErrAgentArchived
		}
		row, err = change(ctx, q, row)
		if err != nil {
			return err
		}
		result, err = agentWithSkills(ctx, q, &row)
		return err
	})
	if err != nil {
		return agent.Agent{}, fmt.Errorf("change agent %q: %w", id, err)
	}
	return result, nil
}
