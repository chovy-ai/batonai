package agent

import (
	"context"

	"connectrpc.com/connect"

	"github.com/chovy-ai/batonai/daemon/internal/app/common/reply"
	biz "github.com/chovy-ai/batonai/daemon/internal/biz/agent"
	v1 "github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1"
)

// CreateSkill saves the metadata for an empty skill.
func (h *Handler) CreateSkill(ctx context.Context, req *connect.Request[v1.CreateSkillRequest]) (*connect.Response[v1.CreateSkillResponse], error) {
	value, err := h.service.CreateSkill(ctx, biz.SkillInput{Name: req.Msg.GetName(), Description: req.Msg.GetDescription()})
	return reply.Of(ctx, &v1.CreateSkillResponse{Data: &v1.CreateSkillData{Skill: skillView(&value)}}, err), nil
}

// UpdateSkill applies changes to a skill body and files.
func (h *Handler) UpdateSkill(ctx context.Context, req *connect.Request[v1.UpdateSkillRequest]) (*connect.Response[v1.UpdateSkillResponse], error) {
	value, err := h.service.UpdateSkill(ctx, req.Msg.GetSkillId(), skillUpdate(req.Msg))
	return reply.Of(ctx, &v1.UpdateSkillResponse{Data: &v1.UpdateSkillData{Skill: skillView(&value)}}, err), nil
}

// GetSkill returns a skill with its supporting files.
func (h *Handler) GetSkill(ctx context.Context, req *connect.Request[v1.GetSkillRequest]) (*connect.Response[v1.GetSkillResponse], error) {
	value, err := h.service.GetSkill(ctx, req.Msg.GetSkillId())
	return reply.Of(ctx, &v1.GetSkillResponse{Data: &v1.GetSkillData{Skill: skillView(&value)}}, err), nil
}

// SetAgentSkills replaces the attached skill IDs.
func (h *Handler) SetAgentSkills(ctx context.Context, req *connect.Request[v1.SetAgentSkillsRequest]) (*connect.Response[v1.SetAgentSkillsResponse], error) {
	value, err := h.service.SetAgentSkills(ctx, req.Msg.GetAgentId(), req.Msg.GetSkillIds())
	return reply.Of(ctx, &v1.SetAgentSkillsResponse{Data: &v1.SetAgentSkillsData{Agent: agentView(&value)}}, err), nil
}

// SetAgentSkillEnabled updates a single attachment.
func (h *Handler) SetAgentSkillEnabled(ctx context.Context, req *connect.Request[v1.SetAgentSkillEnabledRequest]) (*connect.Response[v1.SetAgentSkillEnabledResponse], error) {
	value, err := h.service.SetAgentSkillEnabled(ctx, req.Msg.GetAgentId(), req.Msg.GetSkillId(), req.Msg.GetEnabled())
	return reply.Of(ctx, &v1.SetAgentSkillEnabledResponse{Data: &v1.SetAgentSkillEnabledData{Agent: agentView(&value)}}, err), nil
}

// SetDisabledRuntimeSkills replaces the disabled runtime skill names.
func (h *Handler) SetDisabledRuntimeSkills(ctx context.Context, req *connect.Request[v1.SetDisabledRuntimeSkillsRequest]) (*connect.Response[v1.SetDisabledRuntimeSkillsResponse], error) {
	value, err := h.service.SetDisabledRuntimeSkills(ctx, req.Msg.GetAgentId(), req.Msg.GetDisabledRuntimeSkills())
	return reply.Of(ctx, &v1.SetDisabledRuntimeSkillsResponse{Data: &v1.SetDisabledRuntimeSkillsData{Agent: agentView(&value)}}, err), nil
}

// DeleteSkill removes one skill and its attachments.
func (h *Handler) DeleteSkill(ctx context.Context, req *connect.Request[v1.DeleteSkillRequest]) (*connect.Response[v1.DeleteSkillResponse], error) {
	err := h.service.DeleteSkill(ctx, req.Msg.GetSkillId())
	return reply.Of(ctx, &v1.DeleteSkillResponse{}, err), nil
}

// ListSkills returns skills and the agents using them.
func (h *Handler) ListSkills(ctx context.Context, _ *connect.Request[v1.ListSkillsRequest]) (*connect.Response[v1.ListSkillsResponse], error) {
	values, err := h.service.ListSkills(ctx)
	out := make([]*v1.ListedSkill, 0, len(values))
	for i := range values {
		value := &values[i]
		item := &v1.ListedSkill{Skill: skillView(&value.Skill)}
		for _, agent := range value.Agents {
			item.Agents = append(item.Agents, &v1.SkillAgent{AgentId: agent.ID, Name: agent.Name})
		}
		out = append(out, item)
	}
	return reply.Of(ctx, &v1.ListSkillsResponse{Data: &v1.ListSkillsData{Skills: out}}, err), nil
}

// ListRuntimeSkills returns the provider’s installed skills.
func (h *Handler) ListRuntimeSkills(ctx context.Context, req *connect.Request[v1.ListRuntimeSkillsRequest]) (*connect.Response[v1.ListRuntimeSkillsResponse], error) {
	values, err := h.service.ListRuntimeSkills(ctx, biz.Provider(req.Msg.GetProvider()))
	out := make([]*v1.RuntimeSkill, 0, len(values))
	for _, skill := range values {
		out = append(out, &v1.RuntimeSkill{Name: skill.Name, Description: skill.Description, Path: skill.Path})
	}
	return reply.Of(ctx, &v1.ListRuntimeSkillsResponse{Data: &v1.ListRuntimeSkillsData{Skills: out}}, err), nil
}
