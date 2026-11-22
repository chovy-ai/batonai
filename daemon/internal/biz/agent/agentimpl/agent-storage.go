package agentimpl

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"strings"

	"github.com/chovy-ai/batonai/daemon/internal/biz/agent"
	"github.com/chovy-ai/batonai/daemon/internal/platform/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/platform/filestore"
	queries "github.com/chovy-ai/batonai/daemon/internal/platform/store/agent"
)

func readAgentRow(ctx context.Context, q *queries.Queries, id string) (queries.Agent, error) {
	row, err := q.GetAgent(ctx, id)
	if errors.Is(err, sql.ErrNoRows) {
		return row, fmt.Errorf("read agent %q: %w: %w", id, agent.ErrAgentNotFound, err)
	}
	if err != nil {
		return row, fmt.Errorf("read agent %q: %w", id, err)
	}
	return row, nil
}

func agentFromRow(row *queries.Agent) (agent.Agent, error) {
	value := agent.Agent{
		ID: row.ID, CreatedAt: instant(row.CreatedAt), UpdatedAt: instant(row.UpdatedAt),
		Config: agent.Config{
			Name: row.Name, Description: row.Description, Avatar: row.Avatar.String,
			Provider: agentrun.Provider(row.Provider), Instructions: row.Instructions,
			Settings: agentrun.Settings{
				Model: row.Model.String, ReasoningEffort: row.ReasoningEffort.String,
				ServiceTier: row.ServiceTier.String, PermissionMode: agentrun.PermissionMode(row.PermissionMode),
			},
		},
	}
	if row.ArchivedAt.Valid {
		value.ArchivedAt = new(instant(row.ArchivedAt.Int64))
	}
	type fieldValue struct {
		name string
		data string
		dest any
	}
	fields := []fieldValue{
		{"custom_env", row.CustomEnv, &value.Config.CustomEnv},
		{"custom_args", row.CustomArgs, &value.Config.CustomArgs},
		{"conversation_starters", row.ConversationStarters, &value.Config.ConversationStarters},
		{"disabled_runtime_skills", row.DisabledRuntimeSkills, &value.DisabledRuntimeSkills},
	}
	if row.McpConfig.Valid {
		fields = append(fields, fieldValue{"mcp_config", row.McpConfig.String, &value.Config.MCPConfig})
	}
	for _, field := range fields {
		if err := decode(field.data, field.dest); err != nil {
			return agent.Agent{}, fmt.Errorf("read agent %q %s: %w", row.ID, field.name, err)
		}
	}
	return value, nil
}

func agentWithSkills(ctx context.Context, q *queries.Queries, row *queries.Agent) (agent.Agent, error) {
	value, err := agentFromRow(row)
	if err != nil {
		return agent.Agent{}, err
	}
	links, err := q.ListAgentSkills(ctx, row.ID)
	if err != nil {
		return agent.Agent{}, fmt.Errorf("list skills attached to agent %q: %w", row.ID, err)
	}
	for _, link := range links {
		value.Skills = append(value.Skills, agent.AttachedSkill{SkillID: link.SkillID, Enabled: link.Enabled != 0})
	}
	return value, nil
}

func encodeAgent(config *agent.Config, id string, now int64) (queries.UpdateAgentParams, error) {
	result := queries.UpdateAgentParams{
		ID: id, UpdatedAt: now, Name: config.Name, Description: config.Description, Avatar: stringValue(config.Avatar),
		Provider: string(config.Provider), Instructions: config.Instructions, Model: stringValue(config.Settings.Model),
		ReasoningEffort: stringValue(config.Settings.ReasoningEffort), ServiceTier: stringValue(config.Settings.ServiceTier),
		PermissionMode: string(config.Settings.PermissionMode),
	}
	env := config.CustomEnv
	if env == nil {
		env = map[string]string{}
	}
	fields := []struct {
		name  string
		value any
		dest  *string
	}{
		{"custom_env", env, &result.CustomEnv},
		{"custom_args", append([]string{}, config.CustomArgs...), &result.CustomArgs},
		{"conversation_starters", append([]agent.ConversationStarter{}, config.ConversationStarters...), &result.ConversationStarters},
	}
	for _, field := range fields {
		data, err := encode(field.value)
		if err != nil {
			return result, fmt.Errorf("write agent %q %s: %w", id, field.name, err)
		}
		*field.dest = data
	}
	if len(config.MCPConfig.Servers) != 0 {
		data, err := encode(config.MCPConfig)
		if err != nil {
			return result, fmt.Errorf("write agent %q mcp_config: %w", id, err)
		}
		result.McpConfig = stringValue(data)
	}
	return result, nil
}

func (s *Service) replaceAvatar(ctx context.Context, id, before, after string) error {
	if before == after {
		return nil
	}
	owner := filestore.Owner{Kind: "agent", ID: id}
	if isAvatarFile(before) {
		if err := s.files.Release(ctx, owner); err != nil {
			return fmt.Errorf("release agent avatar: %w", err)
		}
	}
	if isAvatarFile(after) {
		if _, err := s.files.Get(ctx, after); err != nil {
			return fmt.Errorf("read agent avatar file: %w", err)
		}
		if err := s.files.Retain(ctx, after, owner); err != nil {
			return fmt.Errorf("retain agent avatar: %w", err)
		}
	}
	return nil
}

func isAvatarFile(avatar string) bool { return avatar != "" && !strings.HasPrefix(avatar, "emoji:") }
