// Package agent maps the daemon agent catalog to Connect RPC.
package agent

import (
	"context"
	"net/http"

	"connectrpc.com/connect"

	"github.com/chovy-ai/batonai/daemon/internal/app/common/reply"
	biz "github.com/chovy-ai/batonai/daemon/internal/biz/agent"
	v1 "github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1"
	"github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1/daemonv1connect"
)

// Handler serves the agent catalog.
type Handler struct{ service biz.Service }

// New assembles the agent handler.
func New(service biz.Service) *Handler { return &Handler{service} }

// Route mounts AgentService.
func (h *Handler) Route(opts ...connect.HandlerOption) (string, http.Handler) {
	return daemonv1connect.NewAgentServiceHandler(h, opts...)
}

// ListAgents returns the provider runtimes.
func (h *Handler) ListAgents(ctx context.Context, _ *connect.Request[v1.ListAgentsRequest]) (*connect.Response[v1.ListAgentsResponse], error) {
	values, err := h.service.ListAgents(ctx)
	out := make([]*v1.Agent, 0, len(values))
	for _, value := range values {
		runtime := &v1.Agent{Provider: string(value.Provider), Available: value.Available, Version: value.Version}
		if value.Reason != "" {
			runtime.Reason = new(string(value.Reason))
		}
		out = append(out, runtime)
	}
	return reply.Of(ctx, &v1.ListAgentsResponse{Data: &v1.ListAgentsData{Agents: out}}, err), nil
}

// ListModels returns the queried provider's models.
func (h *Handler) ListModels(ctx context.Context, req *connect.Request[v1.ListModelsRequest]) (*connect.Response[v1.ListModelsResponse], error) {
	values, err := h.service.ListModels(ctx, biz.Provider(req.Msg.GetProvider()))
	out := make([]*v1.AgentModel, 0, len(values))
	for index := range values {
		value := &values[index]
		model := &v1.AgentModel{
			Id: value.ID, Name: value.Name, Description: value.Description, IsDefault: value.Default,
			DefaultReasoningEffort: value.DefaultReasoningEffort,
		}
		for _, effort := range value.ReasoningEfforts {
			model.ReasoningEfforts = append(model.ReasoningEfforts, &v1.ReasoningEffort{Id: effort.ID, Description: effort.Description})
		}
		for _, tier := range value.ServiceTiers {
			model.ServiceTiers = append(model.ServiceTiers, &v1.ServiceTier{Id: tier.ID, Name: tier.Name, Description: tier.Description})
		}
		out = append(out, model)
	}
	return reply.Of(ctx, &v1.ListModelsResponse{Data: &v1.ListModelsData{Models: out}}, err), nil
}
