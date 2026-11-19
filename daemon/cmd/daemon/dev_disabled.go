//go:build !dev

package main

import (
	"github.com/chovy-ai/batonai/daemon/internal/app/server"
	"github.com/chovy-ai/batonai/daemon/internal/infra/config"
	"github.com/chovy-ai/batonai/daemon/internal/infra/home"
	"github.com/chovy-ai/batonai/daemon/internal/infra/lifecycle"
	"github.com/chovy-ai/batonai/daemon/internal/platform/stream"
)

func devRoutes() []server.Route { return nil }

func devUnits(config.Values, home.Paths, stream.Hub) []lifecycle.Unit { return nil }
