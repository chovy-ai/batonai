// Package infoimpl implements the process information contract.
package infoimpl

import (
	"os"
	"time"

	"github.com/goforj/wire"

	"github.com/chovy-ai/batonai/server/internal/info"
	"github.com/chovy-ai/batonai/shared/buildinfo"
)

// Service holds an immutable process snapshot.
type Service struct{ snapshot info.Snapshot }

var _ info.Service = (*Service)(nil)

// New captures process metadata without starting background work.
func New() *Service {
	return &Service{snapshot: info.Snapshot{Version: buildinfo.Version, PID: int64(os.Getpid()), StartedAt: time.Now().UTC()}}
}

// GetInfo returns the snapshot.
func (s *Service) GetInfo() info.Snapshot { return s.snapshot }

// ProviderSet binds the implementation to its contract.
var ProviderSet = wire.NewSet(New, wire.Bind(new(info.Service), new(*Service)))
