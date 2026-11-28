// Package runtime adapts infra/agentrun probes and model queries for the provider module.
package runtime

import (
	"context"
	"errors"
	"fmt"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/modules/provider/contract"
	bizprovider "github.com/chovy-ai/batonai/daemon/internal/modules/provider/internal/biz/provider"
)

// CatalogAdapter implements bizprovider.RuntimeProbe via infra/agentrun.
type CatalogAdapter struct {
	runtime agentrun.Service
}

var _ bizprovider.RuntimeProbe = (*CatalogAdapter)(nil)

// NewCatalogAdapter wraps an agentrun.Service for the provider catalog.
func NewCatalogAdapter(rt agentrun.Service) *CatalogAdapter {
	return &CatalogAdapter{runtime: rt}
}

// Probe reads runtime availability, reporting registered=false when the adapter is not enabled.
func (a *CatalogAdapter) Probe(ctx context.Context, provider contract.Provider) (bizprovider.ProbeResult, bool, error) {
	rt, err := a.runtime.Probe(ctx, provider)
	if errors.Is(err, agentrun.ErrUnavailable) {
		return bizprovider.ProbeResult{}, false, nil
	}
	if err != nil {
		return bizprovider.ProbeResult{}, true, fmt.Errorf("agentrun probe %s: %w", provider, err)
	}
	return bizprovider.ProbeResult{Available: rt.Available, Version: rt.Version, Reason: rt.Reason}, true, nil
}

// Models reads the provider's model catalog and attaches the provider failure code on error.
func (a *CatalogAdapter) Models(ctx context.Context, provider contract.Provider) ([]contract.Model, error) {
	models, err := a.runtime.Models(ctx, provider)
	if err != nil {
		return nil, fmt.Errorf("%w: %w", agentrun.FailureCode(err), err)
	}
	return models, nil
}

// MCPServers exposes connection summaries without forwarding native configuration or secrets.
func (a *CatalogAdapter) MCPServers(ctx context.Context, provider contract.Provider) ([]contract.RuntimeMCPServer, error) {
	values, err := a.runtime.RuntimeMCPServers(ctx, provider)
	if err != nil {
		return nil, fmt.Errorf("%w: %w", agentrun.FailureCode(err), err)
	}
	out := make([]contract.RuntimeMCPServer, 0, len(values))
	for _, value := range values {
		server := value.Server
		out = append(out, contract.RuntimeMCPServer{Name: server.Name, Command: server.Command, Args: server.Args, URL: server.URL, Path: value.Path})
	}
	return out, nil
}
