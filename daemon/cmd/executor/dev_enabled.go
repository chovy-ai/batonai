//go:build dev

package main

import (
	"fmt"
	"log/slog"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun/agentrunimpl"
	"github.com/chovy-ai/batonai/daemon/internal/infra/process/processimpl"
	"github.com/chovy-ai/batonai/daemon/internal/infra/providers/antigravity"
	"github.com/chovy-ai/batonai/daemon/internal/infra/providers/claude"
	"github.com/chovy-ai/batonai/daemon/internal/infra/providers/codex"
	"github.com/chovy-ai/batonai/daemon/internal/infra/providers/scripted"
	"github.com/chovy-ai/batonai/daemon/internal/shared/clock"
	"github.com/chovy-ai/batonai/daemon/internal/shared/config"
	"github.com/chovy-ai/batonai/daemon/internal/shared/home"
	"github.com/chovy-ai/batonai/daemon/internal/shared/idgen"
)

type scenarioSource struct{ home, file string }

func (s scenarioSource) Scenario() (string, string) { return s.home, s.file }

func provideAdapters(cfg config.Values, paths home.Paths, procs *processimpl.Manager, clk clock.Clock, ids idgen.Generator, logger *slog.Logger) (agentrunimpl.Adapters, error) {
	agents := cfg.AgentSettings()
	adapters := agentrunimpl.Adapters{
		agentrun.ProviderClaude:      claude.New(procs, clk, ids, agents.Claude, logger.With("module", "agent", "provider", agentrun.ProviderClaude)),
		agentrun.ProviderCodex:       codex.New(procs, clk, ids, agents.Codex, logger.With("module", "agent", "provider", agentrun.ProviderCodex)),
		agentrun.ProviderAntigravity: antigravity.New(procs, clk, ids, agents.Antigravity, logger.With("module", "agent", "provider", agentrun.ProviderAntigravity)),
	}
	settings := cfg.DevSettings()
	if settings != nil && settings.AgentProvider == "scripted" {
		src := scenarioSource{home: paths.Root, file: settings.Scenario}
		replay, err := scripted.New(src, clk, ids, logger.With("module", "agent", "provider", agentrun.ProviderScripted))
		if err != nil {
			return nil, fmt.Errorf("load scripted adapter: %w", err)
		}
		adapters[agentrun.ProviderScripted] = replay
	}
	return adapters, nil
}
