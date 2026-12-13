// Package info assembles the info module. Only the composition root imports it.
package info

import (
	"time"

	"github.com/goforj/wire"

	"github.com/chovy-ai/batonai/server/internal/core/modules/info/contract"
	"github.com/chovy-ai/batonai/server/internal/core/modules/info/internal/biz/process"
)

// Deps are the facts the composition root captures at startup.
type Deps struct {
	Version   string
	StartedAt time.Time
}

// New returns the module's contract. It starts no background work.
func New(deps Deps) contract.Service {
	return process.New(contract.Snapshot{Version: deps.Version, StartedAt: deps.StartedAt.UTC()})
}

// ProviderSet supplies the module to wire.
var ProviderSet = wire.NewSet(New)
