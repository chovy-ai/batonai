package provider_test

import (
	"context"
	"errors"
	"testing"

	"github.com/chovy-ai/batonai/daemon/internal/modules/provider/contract"
	bizprovider "github.com/chovy-ai/batonai/daemon/internal/modules/provider/internal/biz/provider"
)

type stubProbe struct {
	results    map[contract.Provider]bizprovider.ProbeResult
	registered map[contract.Provider]bool
	models     map[contract.Provider][]contract.Model
	probeErr   error
	modelsErr  error
}

func (s *stubProbe) Probe(_ context.Context, provider contract.Provider) (bizprovider.ProbeResult, bool, error) {
	if !s.registered[provider] {
		return bizprovider.ProbeResult{}, false, nil
	}
	if s.probeErr != nil {
		return bizprovider.ProbeResult{}, true, s.probeErr
	}
	return s.results[provider], true, nil
}

func (s *stubProbe) Models(_ context.Context, provider contract.Provider) ([]contract.Model, error) {
	if s.modelsErr != nil {
		return nil, s.modelsErr
	}
	return s.models[provider], nil
}

func TestCatalogListProvidersSkipsUnregisteredScripted(t *testing.T) {
	t.Parallel()
	probe := &stubProbe{
		registered: map[contract.Provider]bool{
			contract.ProviderClaude:      true,
			contract.ProviderCodex:       true,
			contract.ProviderAntigravity: true,
		},
		results: map[contract.Provider]bizprovider.ProbeResult{
			contract.ProviderClaude:      {Available: true, Version: "1.0"},
			contract.ProviderCodex:       {Available: false, Reason: "not_installed"},
			contract.ProviderAntigravity: {Available: true, Version: "1.5.0"},
		},
	}
	catalog := bizprovider.NewCatalog(probe)

	got, err := catalog.ListProviders(t.Context())
	if err != nil {
		t.Fatalf("ListProviders: %v", err)
	}
	if len(got) != 3 {
		t.Fatalf("expected 3 providers, got %d (%+v)", len(got), got)
	}
	if got[0].Provider != contract.ProviderClaude || !got[0].Available || got[0].Command != "claude" {
		t.Fatalf("unexpected claude entry: %+v", got[0])
	}
	if got[1].Provider != contract.ProviderCodex || got[1].Available || got[1].Command != "codex app-server" {
		t.Fatalf("unexpected codex entry: %+v", got[1])
	}
	if got[2].Provider != contract.ProviderAntigravity || !got[2].Available || got[2].Command != "agy acp" {
		t.Fatalf("unexpected antigravity entry: %+v", got[2])
	}
}

func TestCatalogListModelsRejectsUnknownProvider(t *testing.T) {
	t.Parallel()
	probe := &stubProbe{
		models: map[contract.Provider][]contract.Model{
			contract.ProviderClaude: {{ID: "claude-opus", Name: "Opus"}},
		},
	}
	catalog := bizprovider.NewCatalog(probe)

	if _, err := catalog.ListModels(t.Context(), "unknown"); !errors.Is(err, contract.ErrUnsupportedProvider) {
		t.Fatalf("ListModels unknown = %v, want %v", err, contract.ErrUnsupportedProvider)
	}
	models, err := catalog.ListModels(t.Context(), contract.ProviderClaude)
	if err != nil || len(models) != 1 || models[0].ID != "claude-opus" {
		t.Fatalf("ListModels claude = %+v, %v", models, err)
	}
}

func (s *stubProbe) MCPServers(context.Context, contract.Provider) ([]contract.RuntimeMCPServer, error) {
	if s.modelsErr != nil {
		return nil, s.modelsErr
	}
	return []contract.RuntimeMCPServer{{Name: "local", Command: "node", Path: "/fixture/config"}}, nil
}

func TestCatalogMCPServers(t *testing.T) {
	t.Parallel()
	cause := errors.New("unreadable config")
	probe := &stubProbe{}
	catalog := bizprovider.NewCatalog(probe)
	if _, err := catalog.ListMCPServers(t.Context(), "unknown"); !errors.Is(err, contract.ErrUnsupportedProvider) {
		t.Fatalf("unknown provider: %v", err)
	}
	servers, err := catalog.ListMCPServers(t.Context(), contract.ProviderClaude)
	if err != nil || len(servers) != 1 || servers[0].Name != "local" {
		t.Fatalf("catalog: %+v, %v", servers, err)
	}
	probe.modelsErr = cause
	if _, err := catalog.ListMCPServers(t.Context(), contract.ProviderCodex); !errors.Is(err, cause) {
		t.Fatalf("lost read failure: %v", err)
	}
}
