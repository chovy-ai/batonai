//go:build !dev

package main

import (
	"log/slog"
	"testing"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/shared/clock"
	"github.com/chovy-ai/batonai/daemon/internal/shared/config"
	"github.com/chovy-ai/batonai/daemon/internal/shared/home"
	"github.com/chovy-ai/batonai/daemon/internal/shared/idgen"
)

func TestReleaseBuildHasNoDevAdapters(t *testing.T) {
	t.Parallel()
	flags, err := config.ParseFlags(nil)
	if err != nil {
		t.Fatal(err)
	}
	cfg, err := config.Resolve(flags, "test-token", "tls", []byte(`{"dev":{"agent_provider":"scripted","scenario":"s.json"}}`))
	if err != nil {
		t.Fatal(err)
	}
	adapters, err := provideAdapters(cfg, home.Paths{Root: t.TempDir()}, nil, clock.System{}, idgen.UUIDv7{}, slog.New(slog.DiscardHandler))
	if err != nil {
		t.Fatal(err)
	}
	if _, scripted := adapters[agentrun.ProviderScripted]; devRoutes() != nil || scripted {
		t.Fatal("release build exposes dev adapters")
	}
}
