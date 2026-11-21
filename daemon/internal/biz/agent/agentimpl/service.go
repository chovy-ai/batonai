// Package agentimpl stores agent definitions and maps them to provider launch inputs.
package agentimpl

import (
	"context"
	"database/sql"
	"encoding/json"
	"fmt"
	"log/slog"
	"time"

	"github.com/goforj/wire"

	"github.com/chovy-ai/batonai/daemon/internal/biz/agent"
	"github.com/chovy-ai/batonai/daemon/internal/infra/clock"
	"github.com/chovy-ai/batonai/daemon/internal/infra/home"
	"github.com/chovy-ai/batonai/daemon/internal/infra/idgen"
	"github.com/chovy-ai/batonai/daemon/internal/platform/agentmemory"
	"github.com/chovy-ai/batonai/daemon/internal/platform/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/platform/credential"
	"github.com/chovy-ai/batonai/daemon/internal/platform/filestore"
	"github.com/chovy-ai/batonai/daemon/internal/platform/httpserver"
	"github.com/chovy-ai/batonai/daemon/internal/platform/store"
	queries "github.com/chovy-ai/batonai/daemon/internal/platform/store/agent"
	"github.com/chovy-ai/batonai/daemon/internal/platform/stream"
)

// Service translates between the agent contract and stored definitions.
type Service struct {
	store       store.Store
	clock       clock.Clock
	ids         idgen.Generator
	files       filestore.Service
	runtime     agentrun.Service
	memory      agentmemory.Service
	credentials credential.Service
	listener    httpserver.Server
	paths       home.Paths
	stream      stream.Hub
	logger      *slog.Logger
	executable  string
}

var _ agent.Service = (*Service)(nil)

// ProviderSet binds the agent contract.
var ProviderSet = wire.NewSet(New, wire.Bind(new(agent.Service), new(*Service)))

// New assembles the agent service without I/O.
func New(storage store.Store, clk clock.Clock, ids idgen.Generator, files filestore.Service, runtime agentrun.Service,
	memory agentmemory.Service, credentials credential.Service, listener httpserver.Server, paths home.Paths, hub stream.Hub, logger *slog.Logger,
	executable string,
) *Service {
	service := &Service{
		store: storage, clock: clk, ids: ids, files: files, runtime: runtime, memory: memory, credentials: credentials,
		listener: listener, paths: paths, stream: hub, logger: logger.With("module", "agent"), executable: executable,
	}
	runtime.Observe(ownerKind, service)
	return service
}

func (s *Service) queries(ctx context.Context) *queries.Queries {
	return queries.New(s.store.DB(ctx))
}

func (s *Service) newID() (string, error) {
	id, err := s.ids.New()
	if err != nil {
		return "", fmt.Errorf("generate ID: %w", err)
	}
	return id.String(), nil
}

func stringValue(value string) sql.NullString {
	return sql.NullString{String: value, Valid: value != ""}
}

func boolInt(value bool) int64 {
	if value {
		return 1
	}
	return 0
}

func instant(value int64) time.Time { return time.UnixMilli(value).UTC() }

func encode(value any) (string, error) {
	data, err := json.Marshal(value)
	if err != nil {
		return "", fmt.Errorf("encode definition field: %w", err)
	}
	return string(data), nil
}

func decode(data string, target any) error {
	if err := json.Unmarshal([]byte(data), target); err != nil {
		return fmt.Errorf("decode definition field: %w", err)
	}
	return nil
}

func apply[T any](current *T, supplied *T) {
	if supplied != nil {
		*current = *supplied
	}
}
