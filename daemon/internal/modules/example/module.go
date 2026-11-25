// Package example self-assembles the reference business module.
package example

import (
	"log/slog"

	"github.com/chovy-ai/batonai/daemon/internal/infra/store"
	"github.com/chovy-ai/batonai/daemon/internal/infra/stream"
	"github.com/chovy-ai/batonai/daemon/internal/modules/example/contract"
	bizexample "github.com/chovy-ai/batonai/daemon/internal/modules/example/internal/biz/example"
	"github.com/chovy-ai/batonai/daemon/internal/modules/example/internal/data/persistence"
	"github.com/chovy-ai/batonai/daemon/internal/modules/example/internal/service"
	"github.com/chovy-ai/batonai/daemon/internal/shared/idgen"
)

// Deps lists the external capabilities required to assemble the example module.
type Deps struct {
	Store  store.Store
	IDs    idgen.Generator
	Stream stream.Hub
	Logger *slog.Logger
}

// Module exposes the example module's contract surface to the composition root.
type Module struct {
	Service contract.Service
}

// New assembles the example module's data, biz, and service layers.
func New(deps Deps) *Module {
	repo := persistence.NewRepo(deps.Store, deps.Stream, deps.Logger)
	mgr := bizexample.NewRecordManager(repo, repo, deps.IDs, repo)
	svc := service.NewExampleService(mgr)
	return &Module{Service: svc}
}
