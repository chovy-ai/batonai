package service

import (
	"context"
	"net/http"

	"connectrpc.com/connect"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agent/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agent/internal/biz/definition"
	bizskill "github.com/chovy-ai/batonai/daemon/internal/modules/agent/internal/biz/skill"
	"github.com/chovy-ai/batonai/daemon/internal/shared/rpc/reply"
	v1 "github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1"
	"github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1/daemonv1connect"
)

// SkillService serves reusable skill catalog and agent skill-binding RPCs.
type SkillService struct {
	skills      *bizskill.Catalog
	definitions *definition.AgentDefinition
}

var _ daemonv1connect.SkillServiceHandler = (*SkillService)(nil)

// NewSkillService constructs a SkillService backed by skill.Catalog and AgentDefinition.
func NewSkillService(skills *bizskill.Catalog, definitions *definition.AgentDefinition) *SkillService {
	return &SkillService{skills: skills, definitions: definitions}
}

// Route mounts SkillService on the Connect mux.
func (s *SkillService) Route(opts ...connect.HandlerOption) (string, http.Handler) {
	return daemonv1connect.NewSkillServiceHandler(s, opts...)
}

// CreateSkill saves the metadata for an empty skill.
func (s *SkillService) CreateSkill(ctx context.Context, req *connect.Request[v1.CreateSkillRequest]) (*connect.Response[v1.CreateSkillResponse], error) {
	value, err := s.skills.CreateSkill(ctx, contract.SkillInput{Name: req.Msg.GetName(), Description: req.Msg.GetDescription()})
	return reply.Of(ctx, &v1.CreateSkillResponse{Data: &v1.CreateSkillData{Skill: skillView(&value)}}, err), nil
}

// UpdateSkill applies changes to a skill body and files.
func (s *SkillService) UpdateSkill(ctx context.Context, req *connect.Request[v1.UpdateSkillRequest]) (*connect.Response[v1.UpdateSkillResponse], error) {
	value, err := s.skills.UpdateSkill(ctx, req.Msg.GetSkillId(), skillUpdate(req.Msg))
	return reply.Of(ctx, &v1.UpdateSkillResponse{Data: &v1.UpdateSkillData{Skill: skillView(&value)}}, err), nil
}

// GetSkill returns a skill with its supporting files.
func (s *SkillService) GetSkill(ctx context.Context, req *connect.Request[v1.GetSkillRequest]) (*connect.Response[v1.GetSkillResponse], error) {
	value, err := s.skills.GetSkill(ctx, req.Msg.GetSkillId())
	return reply.Of(ctx, &v1.GetSkillResponse{Data: &v1.GetSkillData{Skill: skillView(&value)}}, err), nil
}

// SetAgentSkills replaces the attached skill IDs.
func (s *SkillService) SetAgentSkills(ctx context.Context, req *connect.Request[v1.SetAgentSkillsRequest]) (*connect.Response[v1.SetAgentSkillsResponse], error) {
	value, err := s.definitions.SetAgentSkills(ctx, req.Msg.GetAgentId(), req.Msg.GetSkillIds())
	return reply.Of(ctx, &v1.SetAgentSkillsResponse{Data: &v1.SetAgentSkillsData{Agent: agentView(&value)}}, err), nil
}

// SetAgentSkillEnabled updates a single attachment.
func (s *SkillService) SetAgentSkillEnabled(ctx context.Context, req *connect.Request[v1.SetAgentSkillEnabledRequest]) (*connect.Response[v1.SetAgentSkillEnabledResponse], error) {
	value, err := s.definitions.SetAgentSkillEnabled(ctx, req.Msg.GetAgentId(), req.Msg.GetSkillId(), req.Msg.GetEnabled())
	return reply.Of(ctx, &v1.SetAgentSkillEnabledResponse{Data: &v1.SetAgentSkillEnabledData{Agent: agentView(&value)}}, err), nil
}

// SetDisabledRuntimeSkills replaces the disabled runtime skill names.
func (s *SkillService) SetDisabledRuntimeSkills(ctx context.Context, req *connect.Request[v1.SetDisabledRuntimeSkillsRequest]) (*connect.Response[v1.SetDisabledRuntimeSkillsResponse], error) {
	value, err := s.definitions.SetDisabledRuntimeSkills(ctx, req.Msg.GetAgentId(), req.Msg.GetDisabledRuntimeSkills())
	return reply.Of(ctx, &v1.SetDisabledRuntimeSkillsResponse{Data: &v1.SetDisabledRuntimeSkillsData{Agent: agentView(&value)}}, err), nil
}

// DeleteSkill removes one skill and its attachments.
func (s *SkillService) DeleteSkill(ctx context.Context, req *connect.Request[v1.DeleteSkillRequest]) (*connect.Response[v1.DeleteSkillResponse], error) {
	err := s.skills.DeleteSkill(ctx, req.Msg.GetSkillId())
	return reply.Of(ctx, &v1.DeleteSkillResponse{}, err), nil
}

// ListSkills returns skills and the agents using them.
func (s *SkillService) ListSkills(ctx context.Context, _ *connect.Request[v1.ListSkillsRequest]) (*connect.Response[v1.ListSkillsResponse], error) {
	values, err := s.skills.ListSkills(ctx)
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

// ListRuntimeSkills returns the provider's installed skills.
func (s *SkillService) ListRuntimeSkills(ctx context.Context, req *connect.Request[v1.ListRuntimeSkillsRequest]) (*connect.Response[v1.ListRuntimeSkillsResponse], error) {
	values, err := s.skills.ListRuntimeSkills(ctx, contract.Provider(req.Msg.GetProvider()))
	out := make([]*v1.RuntimeSkill, 0, len(values))
	for _, skill := range values {
		out = append(out, &v1.RuntimeSkill{Name: skill.Name, Description: skill.Description, Path: skill.Path})
	}
	return reply.Of(ctx, &v1.ListRuntimeSkillsResponse{Data: &v1.ListRuntimeSkillsData{Skills: out}}, err), nil
}
