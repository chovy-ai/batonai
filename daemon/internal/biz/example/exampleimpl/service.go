// Package exampleimpl implements the reference module's storage and commit flow.
package exampleimpl

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"log/slog"

	"github.com/goforj/wire"

	"github.com/chovy-ai/batonai/daemon/internal/biz/example"
	"github.com/chovy-ai/batonai/daemon/internal/infra/idgen"
	"github.com/chovy-ai/batonai/daemon/internal/platform/store"
	queries "github.com/chovy-ai/batonai/daemon/internal/platform/store/example"
	"github.com/chovy-ai/batonai/daemon/internal/platform/stream"
)

// Service translates between the module's domain record and generated query types.
type Service struct {
	store  store.Store
	ids    idgen.Generator
	stream stream.Hub
	logger *slog.Logger
}

var _ example.Service = (*Service)(nil)

// ProviderSet binds the reference business contract.
var ProviderSet = wire.NewSet(New, wire.Bind(new(example.Service), new(*Service)))

// New assembles the reference business service.
func New(storage store.Store, ids idgen.Generator, hub stream.Hub, logger *slog.Logger) *Service {
	return &Service{store: storage, ids: ids, stream: hub, logger: logger.With("module", "example")}
}

// Create writes a record and publishes a topic change after commit.
func (s *Service) Create(ctx context.Context, value string) (example.Record, error) {
	id, err := s.ids.New()
	if err != nil {
		return example.Record{}, fmt.Errorf("assign example ID: %w", err)
	}
	record := example.Record{ID: id.String(), Value: value}
	err = s.store.InTx(ctx, func(ctx context.Context) error {
		if err := queries.New(s.store.DB(ctx)).Create(ctx, queries.CreateParams{ID: record.ID, Value: record.Value}); err != nil {
			return fmt.Errorf("insert example record: %w", err)
		}
		s.store.AfterCommit(ctx, func() {
			if err := s.stream.Publish("example", nil); err != nil {
				s.logger.WarnContext(ctx, "publish example change failed", "record_id", record.ID, "error", err)
			}
		})
		return nil
	})
	if err != nil {
		return example.Record{}, fmt.Errorf("create example record: %w", err)
	}
	return record, nil
}

// Get reads and maps one record.
func (s *Service) Get(ctx context.Context, id string) (example.Record, error) {
	row, err := queries.New(s.store.DB(ctx)).Get(ctx, id)
	if errors.Is(err, sql.ErrNoRows) {
		return example.Record{}, fmt.Errorf("read example record: %w: %w", example.ErrNotFound.With("id", id), err)
	}
	if err != nil {
		return example.Record{}, fmt.Errorf("read example record: %w", err)
	}
	return example.Record{ID: row.ID, Value: row.Value}, nil
}
