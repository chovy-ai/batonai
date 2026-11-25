package persistence

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/infra/store"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agent/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agent/internal/biz/definition"
	bizmemory "github.com/chovy-ai/batonai/daemon/internal/modules/agent/internal/biz/memory"
	bizsession "github.com/chovy-ai/batonai/daemon/internal/modules/agent/internal/biz/session"
)

// AgentRepo persists agent definitions and skill attachments in SQLite.
type AgentRepo struct {
	store store.Store
}

var (
	_ definition.AgentRepo   = (*AgentRepo)(nil)
	_ bizmemory.AgentLookup  = (*AgentRepo)(nil)
	_ bizsession.AgentLookup = (*AgentRepo)(nil)
)

// NewAgentRepo constructs an AgentRepo backed by store.Store.
func NewAgentRepo(storage store.Store) *AgentRepo {
	return &AgentRepo{store: storage}
}

// CreateAgent inserts a new agent definition row.
func (r *AgentRepo) CreateAgent(ctx context.Context, id string, cfg *contract.Config, now time.Time) (contract.Agent, error) {
	ts := now.UnixMilli()
	params, err := encodeAgent(cfg, id, ts)
	if err != nil {
		return contract.Agent{}, err
	}
	row, err := r.queries(ctx).CreateAgent(ctx, CreateAgentParams{
		ID: id, Name: params.Name, Description: params.Description, Avatar: params.Avatar,
		Provider: params.Provider, Instructions: params.Instructions, Model: params.Model,
		ReasoningEffort: params.ReasoningEffort, ServiceTier: params.ServiceTier, PermissionMode: params.PermissionMode,
		CustomEnv: params.CustomEnv, CustomArgs: params.CustomArgs, McpConfig: params.McpConfig,
		ConversationStarters: params.ConversationStarters, MaxConcurrentTasks: params.MaxConcurrentTasks,
		CreatedAt: ts, UpdatedAt: ts,
	})
	if errors.Is(err, sql.ErrNoRows) {
		return contract.Agent{}, fmt.Errorf("insert agent: %w: %w", contract.ErrAgentNameUsed, err)
	}
	if err != nil {
		return contract.Agent{}, fmt.Errorf("insert agent: %w", err)
	}
	return agentFromRow(&row)
}

// GetAgent reads one agent definition row without its attached skills.
func (r *AgentRepo) GetAgent(ctx context.Context, id string) (contract.Agent, error) {
	row, err := readAgentRow(ctx, r.queries(ctx), id)
	if err != nil {
		return contract.Agent{}, err
	}
	return agentFromRow(&row)
}

// GetAgentStatus reports whether the agent exists and whether it is archived.
func (r *AgentRepo) GetAgentStatus(ctx context.Context, id string) (bool, error) {
	row, err := readAgentRow(ctx, r.queries(ctx), id)
	if err != nil {
		return false, err
	}
	return row.ArchivedAt.Valid, nil
}

// ListAgents returns active or archived agent definitions together with their skill assignments.
func (r *AgentRepo) ListAgents(ctx context.Context, archived bool) ([]contract.Agent, error) {
	q := r.queries(ctx)
	filter := sql.NullInt64{Int64: boolInt(archived), Valid: true}
	rows, err := q.ListAgents(ctx, filter)
	if err != nil {
		return nil, fmt.Errorf("read agent definitions: %w", err)
	}
	links, err := q.ListAgentSkillsByArchived(ctx, filter)
	if err != nil {
		return nil, fmt.Errorf("read agent skill assignments: %w", err)
	}
	skills := make(map[string][]contract.AttachedSkill)
	for _, link := range links {
		skills[link.AgentID] = append(skills[link.AgentID], contract.AttachedSkill{SkillID: link.SkillID, Enabled: link.Enabled != 0})
	}
	result := make([]contract.Agent, 0, len(rows))
	for i := range rows {
		value, err := agentFromRow(&rows[i])
		if err != nil {
			return nil, err
		}
		value.Skills = skills[value.ID]
		result = append(result, value)
	}
	return result, nil
}

// AgentNameUsed checks whether another agent already uses name.
func (r *AgentRepo) AgentNameUsed(ctx context.Context, name, excludeID string) (bool, error) {
	used, err := r.queries(ctx).AgentNameUsed(ctx, AgentNameUsedParams{Name: name, ID: excludeID})
	if err != nil {
		return false, fmt.Errorf("check agent name: %w", err)
	}
	return used, nil
}

// UpdateAgent persists an updated agent definition row.
func (r *AgentRepo) UpdateAgent(ctx context.Context, id string, cfg *contract.Config, now time.Time) (contract.Agent, error) {
	params, err := encodeAgent(cfg, id, now.UnixMilli())
	if err != nil {
		return contract.Agent{}, err
	}
	row, err := r.queries(ctx).UpdateAgent(ctx, params)
	if err != nil {
		return contract.Agent{}, fmt.Errorf("save agent definition: %w", err)
	}
	return agentFromRow(&row)
}

// SetAgentArchivedAt sets or clears an agent's archive timestamp.
func (r *AgentRepo) SetAgentArchivedAt(ctx context.Context, id string, archivedAt *time.Time, now time.Time) (contract.Agent, error) {
	var archived sql.NullInt64
	if archivedAt != nil {
		archived = sql.NullInt64{Int64: archivedAt.UnixMilli(), Valid: true}
	}
	row, err := r.queries(ctx).SetAgentArchivedAt(ctx, SetAgentArchivedAtParams{
		ID: id, UpdatedAt: now.UnixMilli(), ArchivedAt: archived,
	})
	if err != nil {
		return contract.Agent{}, fmt.Errorf("set agent archive time: %w", err)
	}
	return agentFromRow(&row)
}

// SetDisabledRuntimeSkills updates an agent's excluded runtime skill names.
func (r *AgentRepo) SetDisabledRuntimeSkills(ctx context.Context, id string, names []string, now time.Time) (contract.Agent, error) {
	data, err := encodeJSON(append([]string{}, names...))
	if err != nil {
		return contract.Agent{}, fmt.Errorf("encode disabled runtime skills: %w", err)
	}
	row, err := r.queries(ctx).SetDisabledRuntimeSkills(ctx, SetDisabledRuntimeSkillsParams{
		ID: id, DisabledRuntimeSkills: data, UpdatedAt: now.UnixMilli(),
	})
	if err != nil {
		return contract.Agent{}, fmt.Errorf("save disabled runtime skills: %w", err)
	}
	return agentFromRow(&row)
}

// TouchAgent updates the agent's updated_at timestamp.
func (r *AgentRepo) TouchAgent(ctx context.Context, id string, now time.Time) (contract.Agent, error) {
	row, err := r.queries(ctx).TouchAgent(ctx, TouchAgentParams{ID: id, UpdatedAt: now.UnixMilli()})
	if err != nil {
		return contract.Agent{}, fmt.Errorf("update agent timestamp: %w", err)
	}
	return agentFromRow(&row)
}

// ListAgentSkills reads skill links attached to an agent.
func (r *AgentRepo) ListAgentSkills(ctx context.Context, agentID string) ([]contract.AttachedSkill, error) {
	links, err := r.queries(ctx).ListAgentSkills(ctx, agentID)
	if err != nil {
		return nil, fmt.Errorf("list skills attached to agent %q: %w", agentID, err)
	}
	var out []contract.AttachedSkill
	for _, link := range links {
		out = append(out, contract.AttachedSkill{SkillID: link.SkillID, Enabled: link.Enabled != 0})
	}
	return out, nil
}

// AttachSkill attaches a skill to an agent.
func (r *AgentRepo) AttachSkill(ctx context.Context, agentID, skillID string, now time.Time) error {
	if err := r.queries(ctx).AttachSkill(ctx, AttachSkillParams{
		AgentID: agentID, SkillID: skillID, CreatedAt: now.UnixMilli(),
	}); err != nil {
		return fmt.Errorf("attach skill %q: %w", skillID, err)
	}
	return nil
}

// DetachSkill removes one skill attachment from an agent.
func (r *AgentRepo) DetachSkill(ctx context.Context, agentID, skillID string) error {
	if err := r.queries(ctx).DetachSkill(ctx, DetachSkillParams{AgentID: agentID, SkillID: skillID}); err != nil {
		return fmt.Errorf("detach skill %q: %w", skillID, err)
	}
	return nil
}

// SetAgentSkillEnabled updates the enabled flag on an existing skill attachment.
func (r *AgentRepo) SetAgentSkillEnabled(ctx context.Context, agentID, skillID string, enabled bool) (int64, error) {
	affected, err := r.queries(ctx).SetAgentSkillEnabled(ctx, SetAgentSkillEnabledParams{
		AgentID: agentID, SkillID: skillID, Enabled: boolInt(enabled),
	})
	if err != nil {
		return 0, fmt.Errorf("set skill %q enabled: %w", skillID, err)
	}
	return affected, nil
}

func (r *AgentRepo) queries(ctx context.Context) *Queries {
	return New(r.store.DB(ctx))
}

func readAgentRow(ctx context.Context, q *Queries, id string) (Agent, error) {
	row, err := q.GetAgent(ctx, id)
	if errors.Is(err, sql.ErrNoRows) {
		return row, fmt.Errorf("read agent %q: %w: %w", id, contract.ErrAgentNotFound, err)
	}
	if err != nil {
		return row, fmt.Errorf("read agent %q: %w", id, err)
	}
	return row, nil
}

func agentFromRow(row *Agent) (contract.Agent, error) {
	value := contract.Agent{
		ID: row.ID, CreatedAt: instant(row.CreatedAt), UpdatedAt: instant(row.UpdatedAt),
		Config: contract.Config{
			Name: row.Name, Description: row.Description, Avatar: row.Avatar.String,
			Provider: contract.Provider(row.Provider), Instructions: row.Instructions,
			Settings: contract.Settings{
				Model: row.Model.String, ReasoningEffort: row.ReasoningEffort.String,
				ServiceTier: row.ServiceTier.String, PermissionMode: agentrun.PermissionMode(row.PermissionMode),
			},
			MaxConcurrentTasks: int(row.MaxConcurrentTasks),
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
		if err := decodeJSON(field.data, field.dest); err != nil {
			return contract.Agent{}, fmt.Errorf("read agent %q %s: %w", row.ID, field.name, err)
		}
	}
	return value, nil
}

func encodeAgent(cfg *contract.Config, id string, now int64) (UpdateAgentParams, error) {
	maxConcurrent := cfg.MaxConcurrentTasks
	if maxConcurrent <= 0 {
		maxConcurrent = contract.DefaultMaxConcurrentTasks
	}
	result := UpdateAgentParams{
		ID: id, UpdatedAt: now, Name: cfg.Name, Description: cfg.Description, Avatar: stringValue(cfg.Avatar),
		Provider: string(cfg.Provider), Instructions: cfg.Instructions, Model: stringValue(cfg.Settings.Model),
		ReasoningEffort: stringValue(cfg.Settings.ReasoningEffort), ServiceTier: stringValue(cfg.Settings.ServiceTier),
		PermissionMode: string(cfg.Settings.PermissionMode), MaxConcurrentTasks: int64(maxConcurrent),
	}
	env := cfg.CustomEnv
	if env == nil {
		env = map[string]string{}
	}
	fields := []struct {
		name  string
		value any
		dest  *string
	}{
		{"custom_env", env, &result.CustomEnv},
		{"custom_args", append([]string{}, cfg.CustomArgs...), &result.CustomArgs},
		{"conversation_starters", append([]contract.ConversationStarter{}, cfg.ConversationStarters...), &result.ConversationStarters},
	}
	for _, field := range fields {
		data, err := encodeJSON(field.value)
		if err != nil {
			return result, fmt.Errorf("write agent %q %s: %w", id, field.name, err)
		}
		*field.dest = data
	}
	if len(cfg.MCPConfig.Servers) != 0 {
		data, err := encodeJSON(cfg.MCPConfig)
		if err != nil {
			return result, fmt.Errorf("write agent %q mcp_config: %w", id, err)
		}
		result.McpConfig = stringValue(data)
	}
	return result, nil
}
