// Package provider maps the daemon provider catalog to Connect RPC.
package provider

import (
	"context"
	"net/http"

	"connectrpc.com/connect"

	"github.com/chovy-ai/batonai/daemon/internal/app/common/reply"
	biz "github.com/chovy-ai/batonai/daemon/internal/biz/provider"
	v1 "github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1"
	"github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1/daemonv1connect"
)

// Handler serves the provider catalog.
type Handler struct{ service biz.Service }

// New assembles the agent handler.
func New(service biz.Service) *Handler { return &Handler{service} }

// Route mounts ProviderService.
func (h *Handler) Route(opts ...connect.HandlerOption) (string, http.Handler) {
	return daemonv1connect.NewProviderServiceHandler(h, opts...)
}

// ListProviders returns the provider runtimes.
func (h *Handler) ListProviders(ctx context.Context, _ *connect.Request[v1.ListProvidersRequest]) (*connect.Response[v1.ListProvidersResponse], error) {
	values, err := h.service.ListProviders(ctx)
	out := make([]*v1.ProviderRuntime, 0, len(values))
	for _, value := range values {
		runtime := &v1.ProviderRuntime{Provider: string(value.Provider), Available: value.Available, Version: value.Version, Command: value.Command}
		if value.Reason != "" {
			runtime.Reason = new(string(value.Reason))
		}
		out = append(out, runtime)
	}
	return reply.Of(ctx, &v1.ListProvidersResponse{Data: &v1.ListProvidersData{Providers: out}}, err), nil
}

// ListModels returns the queried provider's models.
func (h *Handler) ListModels(ctx context.Context, req *connect.Request[v1.ListModelsRequest]) (*connect.Response[v1.ListModelsResponse], error) {
	values, err := h.service.ListModels(ctx, biz.Provider(req.Msg.GetProvider()))
	out := make([]*v1.ProviderModel, 0, len(values))
	for index := range values {
		value := &values[index]
		model := &v1.ProviderModel{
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
