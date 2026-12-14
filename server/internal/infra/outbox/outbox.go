// Package outbox provides PostgreSQL-backed transactional event publishing and background delivery.
package outbox

import (
	"context"
	"time"

	"github.com/jackc/pgx/v5"
)

// Event represents one persisted outbox task ready for asynchronous delivery (C18).
type Event struct {
	ID          string
	Topic       string
	DedupKey    string
	Payload     []byte
	Attempts    int
	AvailableAt time.Time
	CreatedAt   time.Time
}

// Handler processes one outbox event; returning an error schedules a retry with backoff.
type Handler func(ctx context.Context, ev Event) error

// Writer enqueues an outbox record inside an existing single-module repository transaction.
type Writer interface {
	EnqueueTx(ctx context.Context, tx pgx.Tx, topic, dedupKey string, payload any) error
}

// Poller dispatches due outbox records to registered handlers across replicas using SKIP LOCKED.
type Poller interface {
	Register(topic string, handler Handler)
	Run(ctx context.Context) error
}
