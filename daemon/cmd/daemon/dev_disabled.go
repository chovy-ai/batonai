//go:build !dev

package main

import (
	"github.com/chovy-ai/batonai/daemon/internal/app/server"
	"github.com/chovy-ai/batonai/daemon/internal/infra/config"
	"github.com/chovy-ai/batonai/daemon/internal/infra/home"
	"github.com/chovy-ai/batonai/daemon/internal/platform/agent"
)

func devRoutes() []server.Route { return nil }

// selectAgentProvider has no production provider yet (decision D11).
func selectAgentProvider(config.Values, home.Paths) agent.Provider { return nil }
