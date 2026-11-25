// Package file self-assembles the user-facing file business module.
package file

import (
	"log/slog"

	"github.com/chovy-ai/batonai/daemon/internal/infra/filestore"
	"github.com/chovy-ai/batonai/daemon/internal/modules/file/contract"
	bizfile "github.com/chovy-ai/batonai/daemon/internal/modules/file/internal/biz/file"
	"github.com/chovy-ai/batonai/daemon/internal/modules/file/internal/data/storage"
	"github.com/chovy-ai/batonai/daemon/internal/modules/file/internal/service"
	"github.com/chovy-ai/batonai/daemon/internal/shared/rpc/route"
)

// Deps lists the external capabilities required to assemble the file module.
type Deps struct {
	Files  filestore.Service
	Logger *slog.Logger
}

// Module exposes the file module's contract and Connect/HTTP routes to the composition root.
type Module struct {
	Service       contract.Service
	ConnectRoutes []route.Connect
	HTTPRoutes    []route.HTTP
}

// New assembles the file module's data, biz, and service layers.
func New(deps Deps) *Module {
	blobs := storage.New(deps.Files)
	mgr := bizfile.NewManager(blobs)
	svc := service.NewFileService(mgr, deps.Logger)
	return &Module{
		Service:       mgr,
		ConnectRoutes: []route.Connect{svc.Route},
		HTTPRoutes: []route.HTTP{
			{Pattern: "POST /files", Handler: svc.Upload},
			{Pattern: "GET /files/{id}", Handler: svc.Read, FileKey: true},
		},
	}
}
