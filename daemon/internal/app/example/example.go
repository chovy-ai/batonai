// Package example supplies the reference storage use case for architecture verification.
package example

import (
	"context"
	"fmt"

	"github.com/chovy-ai/batonai/daemon/internal/biz/example"
	"github.com/chovy-ai/batonai/daemon/internal/platform/store"
)

// UseCase demonstrates app-owned transaction boundaries around calls to business contracts.
type UseCase struct {
	tx      store.TxRunner
	records example.Service
}

// New wires the reference use case without exposing a product route.
func New(tx store.TxRunner, records example.Service) *UseCase {
	return &UseCase{tx: tx, records: records}
}

// Save creates and reads a record within the same transaction.
func (u *UseCase) Save(ctx context.Context, value string) (record example.Record, err error) {
	err = u.tx.InTx(ctx, func(ctx context.Context) error {
		created, err := u.records.Create(ctx, value)
		if err != nil {
			return fmt.Errorf("create reference record: %w", err)
		}
		record, err = u.records.Get(ctx, created.ID)
		if err != nil {
			return fmt.Errorf("read reference record: %w", err)
		}
		return nil
	})
	if err != nil {
		return example.Record{}, fmt.Errorf("save reference record: %w", err)
	}
	return record, nil
}
