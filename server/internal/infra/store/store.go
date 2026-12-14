// Package store owns the PostgreSQL connection pool and single-module repository transactions.
package store

import (
	"context"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

// Config configures the PostgreSQL connection pool.
type Config struct {
	DSN             string
	MaxConns        int32
	MinConns        int32
	MaxConnLifetime time.Duration
	MaxConnIdleTime time.Duration
}

// Service provides pooled PostgreSQL access and repository-scoped transactions.
// Only a module's internal/data layer, module.go and cmd/ may import this package (GO-SRV-08).
type Service interface {
	Pool() *pgxpool.Pool
	InTx(ctx context.Context, fn func(ctx context.Context, tx pgx.Tx) error) error
	Close()
}
