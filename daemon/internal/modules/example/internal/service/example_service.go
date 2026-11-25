// Package service exposes the object-oriented application entry point for the example module.
package service

import (
	"context"
	"fmt"

	"github.com/chovy-ai/batonai/daemon/internal/modules/example/contract"
	bizexample "github.com/chovy-ai/batonai/daemon/internal/modules/example/internal/biz/example"
)

// ExampleService delegates external calls to the example business object.
type ExampleService struct {
	records *bizexample.RecordManager
}

var _ contract.Service = (*ExampleService)(nil)

// NewExampleService constructs the reference ExampleService.
func NewExampleService(records *bizexample.RecordManager) *ExampleService {
	return &ExampleService{records: records}
}

// Create writes a record and publishes a post-commit change signal.
func (s *ExampleService) Create(ctx context.Context, value string) (contract.Record, error) {
	record, err := s.records.Create(ctx, value)
	if err != nil {
		return contract.Record{}, fmt.Errorf("example service create: %w", err)
	}
	return record, nil
}

// Get reads a record by ID.
func (s *ExampleService) Get(ctx context.Context, id string) (contract.Record, error) {
	record, err := s.records.Get(ctx, id)
	if err != nil {
		return contract.Record{}, fmt.Errorf("example service get: %w", err)
	}
	return record, nil
}

// Save creates and reads a record within the same transaction.
func (s *ExampleService) Save(ctx context.Context, value string) (contract.Record, error) {
	record, err := s.records.Save(ctx, value)
	if err != nil {
		return contract.Record{}, fmt.Errorf("example service save: %w", err)
	}
	return record, nil
}
