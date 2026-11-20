//go:build !dev

package main

import (
	"log/slog"

	"github.com/chovy-ai/batonai/daemon/internal/app/server"
	"github.com/chovy-ai/batonai/daemon/internal/infra/clock"
	"github.com/chovy-ai/batonai/daemon/internal/infra/config"
	"github.com/chovy-ai/batonai/daemon/internal/infra/home"
	"github.com/chovy-ai/batonai/daemon/internal/infra/idgen"
	"github.com/chovy-ai/batonai/daemon/internal/platform/agent"
	"github.com/chovy-ai/batonai/daemon/internal/platform/agent/agentimpl"
	"github.com/chovy-ai/batonai/daemon/internal/platform/agent/agentimpl/claude"
	"github.com/chovy-ai/batonai/daemon/internal/platform/agent/agentimpl/codex"
	"github.com/chovy-ai/batonai/daemon/internal/platform/process/processimpl"
)

func devRoutes() []server.Route { return nil }

// provideAdapters builds the production adapters; the scripted adapter exists only in dev builds.
func provideAdapters(cfg config.Values, _ home.Paths, procs *processimpl.Manager, clk clock.Clock, ids idgen.Generator, logger *slog.Logger) (agentimpl.Adapters, error) {
	agents := cfg.AgentSettings()
	return agentimpl.Adapters{
		agent.ProviderClaude: claude.New(procs, clk, ids, agents, logger.With("module", "agent", "provider", agent.ProviderClaude)),
		agent.ProviderCodex:  codex.New(procs, clk, ids, agents, logger.With("module", "agent", "provider", agent.ProviderCodex)),
	}, nil
}
