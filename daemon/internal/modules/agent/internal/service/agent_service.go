// Package service exposes object-oriented Connect RPC services for the agent module.
package service

import (
	"context"
	"net/http"

	"connectrpc.com/connect"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agent/internal/biz/definition"
	"github.com/chovy-ai/batonai/daemon/internal/shared/rpc/reply"
	v1 "github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1"
	"github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1/daemonv1connect"
)

// AgentService serves local agent definition RPCs.
type AgentService struct {
	definitions *definition.AgentDefinition
}

var _ daemonv1connect.AgentServiceHandler = (*AgentService)(nil)

// NewAgentService constructs an AgentService backed by AgentDefinition.
func NewAgentService(definitions *definition.AgentDefinition) *AgentService {
	return &AgentService{definitions: definitions}
}

// Route mounts AgentService on the Connect mux.
func (s *AgentService) Route(opts ...connect.HandlerOption) (string, http.Handler) {
	return daemonv1connect.NewAgentServiceHandler(s, opts...)
}

// CreateAgent saves a local agent definition.
func (s *AgentService) CreateAgent(ctx context.Context, req *connect.Request[v1.CreateAgentRequest]) (*connect.Response[v1.CreateAgentResponse], error) {
	value, err := s.definitions.CreateAgent(ctx, agentInput(req.Msg.GetAgent()))
	return reply.Of(ctx, &v1.CreateAgentResponse{Data: &v1.CreateAgentData{Agent: agentView(&value)}}, err), nil
}

// UpdateAgent applies changes to an agent definition.
func (s *AgentService) UpdateAgent(ctx context.Context, req *connect.Request[v1.UpdateAgentRequest]) (*connect.Response[v1.UpdateAgentResponse], error) {
	value, err := s.definitions.UpdateAgent(ctx, req.Msg.GetAgentId(), agentInput(req.Msg.GetAgent()))
	return reply.Of(ctx, &v1.UpdateAgentResponse{Data: &v1.UpdateAgentData{Agent: agentView(&value)}}, err), nil
}

// ArchiveAgent moves the definition to the archived list.
func (s *AgentService) ArchiveAgent(ctx context.Context, req *connect.Request[v1.ArchiveAgentRequest]) (*connect.Response[v1.ArchiveAgentResponse], error) {
	value, err := s.definitions.ArchiveAgent(ctx, req.Msg.GetAgentId())
	return reply.Of(ctx, &v1.ArchiveAgentResponse{Data: &v1.ArchiveAgentData{Agent: agentView(&value)}}, err), nil
}

// RestoreAgent returns the definition to the active list.
func (s *AgentService) RestoreAgent(ctx context.Context, req *connect.Request[v1.RestoreAgentRequest]) (*connect.Response[v1.RestoreAgentResponse], error) {
	value, err := s.definitions.RestoreAgent(ctx, req.Msg.GetAgentId())
	return reply.Of(ctx, &v1.RestoreAgentResponse{Data: &v1.RestoreAgentData{Agent: agentView(&value)}}, err), nil
}

// GetAgent returns one definition and its attachments.
func (s *AgentService) GetAgent(ctx context.Context, req *connect.Request[v1.GetAgentRequest]) (*connect.Response[v1.GetAgentResponse], error) {
	value, err := s.definitions.GetAgent(ctx, req.Msg.GetAgentId())
	return reply.Of(ctx, &v1.GetAgentResponse{Data: &v1.GetAgentData{Agent: agentView(&value)}}, err), nil
}

// ListAgents returns active or archived definitions.
func (s *AgentService) ListAgents(ctx context.Context, req *connect.Request[v1.ListAgentsRequest]) (*connect.Response[v1.ListAgentsResponse], error) {
	values, err := s.definitions.ListAgents(ctx, req.Msg.GetArchived())
	out := make([]*v1.Agent, 0, len(values))
	for i := range values {
		out = append(out, agentView(&values[i]))
	}
	return reply.Of(ctx, &v1.ListAgentsResponse{Data: &v1.ListAgentsData{Agents: out}}, err), nil
}
