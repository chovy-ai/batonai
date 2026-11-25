// Package provider self-assembles the provider catalog business module.
package provider

import (
	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/modules/provider/contract"
	bizprovider "github.com/chovy-ai/batonai/daemon/internal/modules/provider/internal/biz/provider"
	"github.com/chovy-ai/batonai/daemon/internal/modules/provider/internal/data/runtime"
	"github.com/chovy-ai/batonai/daemon/internal/modules/provider/internal/service"
	"github.com/chovy-ai/batonai/daemon/internal/shared/rpc/route"
)

// Deps lists the external capabilities required to assemble the provider module.
type Deps struct {
	Runtime agentrun.Service
}

// Module exposes the provider module's contract and routes to the composition root.
type Module struct {
	Service       contract.Service
	ConnectRoutes []route.Connect
}

// New assembles the provider module's data, biz, and service layers.
func New(deps Deps) *Module {
	adapter := runtime.NewCatalogAdapter(deps.Runtime)
	catalog := bizprovider.NewCatalog(adapter)
	svc := service.NewProviderService(catalog)
	return &Module{
		Service:       catalog,
		ConnectRoutes: []route.Connect{svc.Route},
	}
}
