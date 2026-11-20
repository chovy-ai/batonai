// Package example defines a storage example with a commit-ordered change signal.
package example

import (
	"context"

	"github.com/chovy-ai/batonai/shared/errs"
)

// ErrNotFound reports an unknown example record.
var ErrNotFound = errs.New(299001, "example_not_found", "example record not found")

// Record is the stored domain value.
type Record struct {
	ID    string
	Value string
}

// Service creates and reads records. Calls may use the application's transaction context.
//
//go:generate go tool mockgen -destination=exampletest/mock.go -package=exampletest github.com/chovy-ai/batonai/daemon/internal/biz/example Service
type Service interface {
	Create(context.Context, string) (Record, error)
	Get(context.Context, string) (Record, error)
}
