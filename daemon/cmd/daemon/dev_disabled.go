//go:build !dev

package main

import (
	"log/slog"

	"github.com/chovy-ai/batonai/daemon/internal/app/server"
	"github.com/chovy-ai/batonai/daemon/internal/infra/clock"
	"github.com/chovy-ai/batonai/daemon/internal/infra/config"
	"github.com/chovy-ai/batonai/daemon/internal/infra/home"
	"github.com/chovy-ai/batonai/daemon/internal/infra/idgen"
	"github.com/chovy-ai/batonai/daemon/internal/platform/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/platform/agentrun/agentrunimpl"
	"github.com/chovy-ai/batonai/daemon/internal/platform/agentrun/agentrunimpl/claude"
	"github.com/chovy-ai/batonai/daemon/internal/platform/agentrun/agentrunimpl/codex"
	"github.com/chovy-ai/batonai/daemon/internal/platform/process/processimpl"
)

func devRoutes() []server.Route { return nil }

// provideAdapters builds the production adapters; the scripted adapter exists only in dev builds.
func provideAdapters(cfg config.Values, _ home.Paths, procs *processimpl.Manager, clk clock.Clock, ids idgen.Generator, logger *slog.Logger) (agentrunimpl.Adapters, error) {
	agents := cfg.AgentSettings()
	return agentrunimpl.Adapters{
		agentrun.ProviderClaude: claude.New(procs, clk, ids, agents.Claude, logger.With("module", "agent", "provider", agentrun.ProviderClaude)),
		agentrun.ProviderCodex:  codex.New(procs, clk, ids, agents.Codex, logger.With("module", "agent", "provider", agentrun.ProviderCodex)),
	}, nil
}
