// Package example implements the reference business object for transactional storage and events.
package example

import (
	"context"
	"fmt"

	"github.com/chovy-ai/batonai/daemon/internal/modules/example/contract"
	"github.com/chovy-ai/batonai/daemon/internal/shared/idgen"
)

// RecordRepo persists example records.
type RecordRepo interface {
	Create(ctx context.Context, record contract.Record) error
	Get(ctx context.Context, id string) (contract.Record, error)
}

// Transaction scopes writes and registers post-commit hooks.
type Transaction interface {
	InTx(ctx context.Context, fn func(context.Context) error) error
	AfterCommit(ctx context.Context, fn func())
}

// Notifier broadcasts committed record changes.
type Notifier interface {
	NotifyCreated(ctx context.Context, recordID string)
}

// RecordManager owns example record lifecycle rules without touching SQL or transport packages.
type RecordManager struct {
	repo     RecordRepo
	tx       Transaction
	ids      idgen.Generator
	notifier Notifier
}

// NewRecordManager constructs a RecordManager with its inverted ports.
func NewRecordManager(repo RecordRepo, tx Transaction, ids idgen.Generator, notifier Notifier) *RecordManager {
	return &RecordManager{repo: repo, tx: tx, ids: ids, notifier: notifier}
}

// Create writes a record inside a transaction and schedules a post-commit change signal.
func (m *RecordManager) Create(ctx context.Context, value string) (contract.Record, error) {
	id, err := m.ids.New()
	if err != nil {
		return contract.Record{}, fmt.Errorf("assign example ID: %w", err)
	}
	record := contract.Record{ID: id.String(), Value: value}
	err = m.tx.InTx(ctx, func(txCtx context.Context) error {
		if err := m.repo.Create(txCtx, record); err != nil {
			return fmt.Errorf("insert example record: %w", err)
		}
		m.tx.AfterCommit(txCtx, func() {
			m.notifier.NotifyCreated(txCtx, record.ID)
		})
		return nil
	})
	if err != nil {
		return contract.Record{}, fmt.Errorf("create example record: %w", err)
	}
	return record, nil
}

// Get reads a record by ID.
func (m *RecordManager) Get(ctx context.Context, id string) (contract.Record, error) {
	record, err := m.repo.Get(ctx, id)
	if err != nil {
		return contract.Record{}, fmt.Errorf("read example record: %w", err)
	}
	return record, nil
}

// Save creates and reads a record within the same transaction.
func (m *RecordManager) Save(ctx context.Context, value string) (record contract.Record, err error) {
	err = m.tx.InTx(ctx, func(txCtx context.Context) error {
		created, err := m.Create(txCtx, value)
		if err != nil {
			return fmt.Errorf("create reference record: %w", err)
		}
		record, err = m.Get(txCtx, created.ID)
		if err != nil {
			return fmt.Errorf("read reference record: %w", err)
		}
		return nil
	})
	if err != nil {
		return contract.Record{}, fmt.Errorf("save reference record: %w", err)
	}
	return record, nil
}
