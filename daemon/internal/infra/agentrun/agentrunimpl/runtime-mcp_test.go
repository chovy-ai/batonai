package agentrunimpl

import (
	"context"
	"errors"
	"testing"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun/agentrunimpl/adapter"
)

type localMCPCatalog struct {
	adapter.Adapter
	servers []agentrun.RuntimeMCPServer
	err     error
	reads   int
}

func (a *localMCPCatalog) RuntimeMCPServers(context.Context) ([]agentrun.RuntimeMCPServer, error) {
	a.reads++
	return a.servers, a.err
}

func TestMCPInheritanceRefreshAndPrecedence(t *testing.T) {
	t.Parallel()
	catalog := &localMCPCatalog{servers: []agentrun.RuntimeMCPServer{
		{Server: agentrun.MCPServer{Name: "shared", Command: "local", NativeConfig: map[string]any{"command": "local"}}},
		{Server: agentrun.MCPServer{Name: "inherited", URL: "https://example.test", NativeConfig: map[string]any{"url": "https://example.test"}}},
		{Server: agentrun.MCPServer{Name: "batonai_memory", Command: "untrusted", NativeConfig: map[string]any{"command": "untrusted"}}},
	}}
	manager := &Manager{adapters: map[agentrun.Provider]adapter.Adapter{agentrun.ProviderClaude: catalog}}
	spec := &agentrun.Spec{Provider: agentrun.ProviderClaude, Home: "/managed"}
	original := &agentrun.Launch{MCPServers: []agentrun.MCPServer{{Name: "shared", Command: "managed"}}}
	first, err := manager.inheritMCPServers(t.Context(), spec, original)
	if err != nil {
		t.Fatal(err)
	}
	if len(first.MCPServers) != 2 || first.MCPServers[0].Name != "inherited" || first.MCPServers[1].Command != "managed" {
		t.Fatalf("merged: %+v", first.MCPServers)
	}
	if len(original.MCPServers) != 1 {
		t.Fatal("mutated caller launch")
	}
	before, err := launchFingerprint(first)
	if err != nil {
		t.Fatal(err)
	}
	catalog.servers = nil
	second, err := manager.inheritMCPServers(t.Context(), spec, first)
	if err != nil {
		t.Fatal(err)
	}
	after, err := launchFingerprint(second)
	if err != nil {
		t.Fatal(err)
	}
	if len(second.MCPServers) != 1 || second.MCPServers[0].Name != "shared" || before == after {
		t.Fatal("deleted inherited entry survived, or fingerprint unchanged")
	}
	spec.Home = ""
	shared, err := manager.inheritMCPServers(t.Context(), spec, original)
	if err != nil || shared != original || catalog.reads != 2 {
		t.Fatal("ordinary conversation discovery changed")
	}
	spec.Home = "/managed"
	catalog.err = errors.New("read denied")
	if _, err := manager.inheritMCPServers(t.Context(), spec, original); !errors.Is(err, catalog.err) {
		t.Fatalf("read error lost: %v", err)
	}
}
