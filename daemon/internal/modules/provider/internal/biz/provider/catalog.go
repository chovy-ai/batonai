// Package provider implements the provider catalog business object.
package provider

import (
	"context"
	"fmt"

	"github.com/chovy-ai/batonai/daemon/internal/modules/provider/contract"
)

// ProbeResult is the runtime availability reported by a provider adapter.
type ProbeResult struct {
	Available bool
	Version   string
	Reason    contract.RuntimeReason
}

// RuntimeProbe queries provider availability and models from the runtime adapter.
type RuntimeProbe interface {
	Probe(ctx context.Context, provider contract.Provider) (result ProbeResult, registered bool, err error)
	Models(ctx context.Context, provider contract.Provider) ([]contract.Model, error)
	MCPServers(ctx context.Context, provider contract.Provider) ([]contract.RuntimeMCPServer, error)
}

// Catalog validates provider kinds and reads provider capabilities.
type Catalog struct {
	probe RuntimeProbe
}

// NewCatalog constructs a provider catalog business object.
func NewCatalog(probe RuntimeProbe) *Catalog {
	return &Catalog{probe: probe}
}

// ListProviders returns availability for the supported providers.
func (c *Catalog) ListProviders(ctx context.Context) ([]contract.Runtime, error) {
	providers := []contract.Runtime{
		{Provider: contract.ProviderClaude, Command: "claude"},
		{Provider: contract.ProviderCodex, Command: "codex app-server"},
		{Provider: contract.ProviderAntigravity, Command: "agy acp"},
		{Provider: contract.ProviderScripted},
	}
	out := make([]contract.Runtime, 0, len(providers))
	for _, item := range providers {
		result, registered, err := c.probe.Probe(ctx, item.Provider)
		if item.Provider == contract.ProviderScripted && !registered {
			continue
		}
		if err != nil {
			return nil, fmt.Errorf("probe %s runtime: %w", item.Provider, err)
		}
		item.Available, item.Version, item.Reason = result.Available, result.Version, result.Reason
		out = append(out, item)
	}
	return out, nil
}

// ListModels returns one provider's supported model settings.
func (c *Catalog) ListModels(ctx context.Context, provider contract.Provider) ([]contract.Model, error) {
	switch provider {
	case contract.ProviderClaude, contract.ProviderCodex, contract.ProviderAntigravity, contract.ProviderScripted:
		models, err := c.probe.Models(ctx, provider)
		if err != nil {
			return nil, fmt.Errorf("list %s models: %w", provider, err)
		}
		return models, nil
	default:
		return nil, contract.ErrUnsupportedProvider
	}
}

// ListMCPServers reads enabled user-scope definitions without launching a provider or MCP process.
func (c *Catalog) ListMCPServers(ctx context.Context, provider contract.Provider) ([]contract.RuntimeMCPServer, error) {
	switch provider {
	case contract.ProviderClaude, contract.ProviderCodex, contract.ProviderAntigravity, contract.ProviderScripted:
		servers, err := c.probe.MCPServers(ctx, provider)
		if err != nil {
			return nil, fmt.Errorf("list %s MCP servers: %w", provider, err)
		}
		return servers, nil
	default:
		return nil, contract.ErrUnsupportedProvider
	}
}
