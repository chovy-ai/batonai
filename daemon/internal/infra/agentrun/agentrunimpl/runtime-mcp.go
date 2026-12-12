package agentrunimpl

import (
	"context"
	"fmt"
	"maps"
	"slices"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun/agentrunimpl/adapter"
	"github.com/chovy-ai/batonai/daemon/internal/infra/store"
)

// RuntimeMCPServers reads global configuration without starting provider processes.
func (s *Sessions) RuntimeMCPServers(ctx context.Context, provider agentrun.Provider) ([]agentrun.RuntimeMCPServer, error) {
	if store.InWriteTx(ctx) {
		return nil, fmt.Errorf("list runtime MCP servers: %w", store.ErrInWriteTx)
	}
	servers, err := s.runtime.RuntimeMCPServers(ctx, provider)
	if err != nil {
		return nil, fmt.Errorf("list %s runtime MCP servers: %w", provider, err)
	}
	return servers, nil
}

// RuntimeMCPServers returns a stable catalog from the provider's user configuration.
func (m *Manager) RuntimeMCPServers(ctx context.Context, provider agentrun.Provider) ([]agentrun.RuntimeMCPServer, error) {
	if store.InWriteTx(ctx) {
		return nil, fmt.Errorf("read runtime MCP configuration: %w", store.ErrInWriteTx)
	}
	a, err := m.adapter(provider)
	if err != nil {
		return nil, err
	}
	if catalog, ok := a.(adapter.RuntimeMCPServerLister); ok {
		servers, err := catalog.RuntimeMCPServers(ctx)
		if err != nil {
			return nil, fmt.Errorf("read %s runtime MCP servers: %w", provider, err)
		}
		out := make([]agentrun.RuntimeMCPServer, 0, len(servers))
		for _, item := range servers {
			switch item.Server.Name {
			case "batonai_memory", "batonai_issue", "batonai_delegation":
				// Reserved tools are always supplied by BatonAI, never inherited.
			default:
				out = append(out, item)
			}
		}
		return out, nil
	}
	return nil, nil
}

// inheritMCPServers runs outside the durable write transaction, before fingerprinting.
// Only managed homes opt in; ordinary conversations retain their provider's discovery.
func (m *Manager) inheritMCPServers(ctx context.Context, spec *agentrun.Spec, launch *agentrun.Launch) (*agentrun.Launch, error) {
	if spec.Home == "" || launch == nil || launch.IsolateMCP {
		return launch, nil
	}
	inherited, err := m.RuntimeMCPServers(ctx, spec.Provider)
	if err != nil {
		return nil, err
	}
	servers := make(map[string]agentrun.MCPServer, len(inherited)+len(launch.MCPServers))
	for _, item := range inherited {
		servers[item.Server.Name] = item.Server
	}
	for _, server := range launch.MCPServers {
		// A resumed/forked spec may carry yesterday's inherited entries. Re-read them.
		if server.NativeConfig == nil {
			servers[server.Name] = server
		}
	}
	result := *launch
	result.MCPServers = make([]agentrun.MCPServer, 0, len(servers))
	for _, name := range slices.Sorted(maps.Keys(servers)) {
		result.MCPServers = append(result.MCPServers, servers[name])
	}
	return &result, nil
}
