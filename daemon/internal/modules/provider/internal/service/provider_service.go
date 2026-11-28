// Package service maps the daemon provider catalog to Connect RPC.
package service

import (
	"context"
	"net/http"

	"connectrpc.com/connect"

	"github.com/chovy-ai/batonai/daemon/internal/modules/provider/contract"
	bizprovider "github.com/chovy-ai/batonai/daemon/internal/modules/provider/internal/biz/provider"
	"github.com/chovy-ai/batonai/daemon/internal/shared/rpc/reply"
	v1 "github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1"
	"github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1/daemonv1connect"
)

// ProviderService serves the provider catalog over Connect RPC.
type ProviderService struct {
	catalog *bizprovider.Catalog
}

// NewProviderService assembles the provider Connect service.
func NewProviderService(catalog *bizprovider.Catalog) *ProviderService {
	return &ProviderService{catalog: catalog}
}

// Route mounts ProviderService.
func (s *ProviderService) Route(opts ...connect.HandlerOption) (string, http.Handler) {
	return daemonv1connect.NewProviderServiceHandler(s, opts...)
}

// ListProviders returns the provider runtimes.
func (s *ProviderService) ListProviders(ctx context.Context, _ *connect.Request[v1.ListProvidersRequest]) (*connect.Response[v1.ListProvidersResponse], error) {
	values, err := s.catalog.ListProviders(ctx)
	out := make([]*v1.ProviderRuntime, 0, len(values))
	for _, value := range values {
		rt := &v1.ProviderRuntime{Provider: string(value.Provider), Available: value.Available, Version: value.Version, Command: value.Command}
		if value.Reason != "" {
			rt.Reason = new(string(value.Reason))
		}
		out = append(out, rt)
	}
	return reply.Of(ctx, &v1.ListProvidersResponse{Data: &v1.ListProvidersData{Providers: out}}, err), nil
}

// ListModels returns the queried provider's models.
func (s *ProviderService) ListModels(ctx context.Context, req *connect.Request[v1.ListModelsRequest]) (*connect.Response[v1.ListModelsResponse], error) {
	values, err := s.catalog.ListModels(ctx, contract.Provider(req.Msg.GetProvider()))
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

// ListMcpServers returns the provider's enabled global MCP connection summaries.
func (s *ProviderService) ListMcpServers(ctx context.Context, req *connect.Request[v1.ListMcpServersRequest]) (*connect.Response[v1.ListMcpServersResponse], error) {
	values, err := s.catalog.ListMCPServers(ctx, contract.Provider(req.Msg.GetProvider()))
	out := make([]*v1.ProviderMcpServer, 0, len(values))
	for _, value := range values {
		out = append(out, &v1.ProviderMcpServer{Name: value.Name, Command: value.Command, Args: value.Args, Url: value.URL, Path: value.Path})
	}
	return reply.Of(ctx, &v1.ListMcpServersResponse{Data: &v1.ListMcpServersData{Servers: out}}, err), nil
}
