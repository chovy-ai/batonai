//go:build !dev

package main

import (
	"testing"

	"github.com/chovy-ai/batonai/daemon/internal/infra/config"
	"github.com/chovy-ai/batonai/daemon/internal/infra/home"
)

func TestReleaseBuildHasNoDevAdapters(t *testing.T) {
	t.Parallel()
	flags, err := config.ParseFlags(nil)
	if err != nil {
		t.Fatal(err)
	}
	cfg, err := config.Resolve(flags, "test-token", "tls", []byte(`{"dev":{"agentProvider":"scripted","scenario":"s.json"}}`))
	if err != nil {
		t.Fatal(err)
	}
	if devRoutes() != nil || selectAgentProvider(cfg, home.Paths{Root: t.TempDir()}) != nil {
		t.Fatal("release build exposes dev adapters")
	}
}
