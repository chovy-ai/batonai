package agent

import (
	"context"

	"connectrpc.com/connect"

	"github.com/chovy-ai/batonai/daemon/internal/app/common/reply"
	v1 "github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1"
)

// CreateAgent saves a local agent definition.
func (h *Handler) CreateAgent(ctx context.Context, req *connect.Request[v1.CreateAgentRequest]) (*connect.Response[v1.CreateAgentResponse], error) {
	value, err := h.service.CreateAgent(ctx, agentInput(req.Msg.GetAgent()))
	return reply.Of(ctx, &v1.CreateAgentResponse{Data: &v1.CreateAgentData{Agent: agentView(&value)}}, err), nil
}

// UpdateAgent applies changes to an agent definition.
func (h *Handler) UpdateAgent(ctx context.Context, req *connect.Request[v1.UpdateAgentRequest]) (*connect.Response[v1.UpdateAgentResponse], error) {
	value, err := h.service.UpdateAgent(ctx, req.Msg.GetAgentId(), agentInput(req.Msg.GetAgent()))
	return reply.Of(ctx, &v1.UpdateAgentResponse{Data: &v1.UpdateAgentData{Agent: agentView(&value)}}, err), nil
}

// ArchiveAgent moves the definition to the archived list.
func (h *Handler) ArchiveAgent(ctx context.Context, req *connect.Request[v1.ArchiveAgentRequest]) (*connect.Response[v1.ArchiveAgentResponse], error) {
	value, err := h.service.ArchiveAgent(ctx, req.Msg.GetAgentId())
	return reply.Of(ctx, &v1.ArchiveAgentResponse{Data: &v1.ArchiveAgentData{Agent: agentView(&value)}}, err), nil
}

// RestoreAgent returns the definition to the active list.
func (h *Handler) RestoreAgent(ctx context.Context, req *connect.Request[v1.RestoreAgentRequest]) (*connect.Response[v1.RestoreAgentResponse], error) {
	value, err := h.service.RestoreAgent(ctx, req.Msg.GetAgentId())
	return reply.Of(ctx, &v1.RestoreAgentResponse{Data: &v1.RestoreAgentData{Agent: agentView(&value)}}, err), nil
}

// GetAgent returns one definition and its attachments.
func (h *Handler) GetAgent(ctx context.Context, req *connect.Request[v1.GetAgentRequest]) (*connect.Response[v1.GetAgentResponse], error) {
	value, err := h.service.GetAgent(ctx, req.Msg.GetAgentId())
	return reply.Of(ctx, &v1.GetAgentResponse{Data: &v1.GetAgentData{Agent: agentView(&value)}}, err), nil
}

// ListAgents returns active or archived definitions.
func (h *Handler) ListAgents(ctx context.Context, req *connect.Request[v1.ListAgentsRequest]) (*connect.Response[v1.ListAgentsResponse], error) {
	values, err := h.service.ListAgents(ctx, req.Msg.GetArchived())
	out := make([]*v1.Agent, 0, len(values))
	for i := range values {
		out = append(out, agentView(&values[i]))
	}
	return reply.Of(ctx, &v1.ListAgentsResponse{Data: &v1.ListAgentsData{Agents: out}}, err), nil
}
