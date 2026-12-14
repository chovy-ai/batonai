// Package outboximpl implements PostgreSQL-backed transactional outbox delivery (C18).
package outboximpl

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"sync"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/chovy-ai/batonai/server/internal/infra/outbox"
)

const (
	defaultPollInterval = 250 * time.Millisecond
	defaultBatchSize    = 16
	defaultMaxAttempts  = 8
	defaultBaseBackoff  = 500 * time.Millisecond
	defaultMaxBackoff   = 30 * time.Second
)

// Options tunes polling cadence and retry limits.
type Options struct {
	PollInterval time.Duration
	BatchSize    int
	MaxAttempts  int
	BaseBackoff  time.Duration
	MaxBackoff   time.Duration
}

// Service implements both outbox.Writer and outbox.Poller over PostgreSQL.
type Service struct {
	pool         *pgxpool.Pool
	logger       *slog.Logger
	pollInterval time.Duration
	batchSize    int
	maxAttempts  int
	baseBackoff  time.Duration
	maxBackoff   time.Duration

	mu       sync.RWMutex
	handlers map[string]outbox.Handler
}

var (
	_ outbox.Writer = (*Service)(nil)
	_ outbox.Poller = (*Service)(nil)
)

// New creates a PostgreSQL outbox Service.
func New(pool *pgxpool.Pool, logger *slog.Logger, opts Options) *Service {
	if logger == nil {
		logger = slog.New(slog.DiscardHandler)
	}
	if opts.PollInterval <= 0 {
		opts.PollInterval = defaultPollInterval
	}
	if opts.BatchSize <= 0 {
		opts.BatchSize = defaultBatchSize
	}
	if opts.MaxAttempts <= 0 {
		opts.MaxAttempts = defaultMaxAttempts
	}
	if opts.BaseBackoff <= 0 {
		opts.BaseBackoff = defaultBaseBackoff
	}
	if opts.MaxBackoff <= 0 {
		opts.MaxBackoff = defaultMaxBackoff
	}
	return &Service{
		pool:         pool,
		logger:       logger.With("module", "outbox"),
		pollInterval: opts.PollInterval,
		batchSize:    opts.BatchSize,
		maxAttempts:  opts.MaxAttempts,
		baseBackoff:  opts.BaseBackoff,
		maxBackoff:   opts.MaxBackoff,
		handlers:     make(map[string]outbox.Handler),
	}
}

// EnqueueTx writes an outbox event inside the caller's PostgreSQL transaction.
func (s *Service) EnqueueTx(ctx context.Context, tx pgx.Tx, topic, dedupKey string, payload any) error {
	raw, err := json.Marshal(payload)
	if err != nil {
		return fmt.Errorf("marshal outbox payload: %w", err)
	}
	id, err := uuid.NewV7()
	if err != nil {
		return fmt.Errorf("generate outbox id: %w", err)
	}
	var dedup *string
	if dedupKey != "" {
		dedup = &dedupKey
	}
	now := time.Now().UTC()
	_, err = tx.Exec(ctx, `
		INSERT INTO outbox.event (id, topic, dedup_key, payload, attempts, available_at, created_at)
		VALUES ($1, $2, $3, $4, 0, $5, $5)
		ON CONFLICT (topic, dedup_key) DO NOTHING
	`, id.String(), topic, dedup, raw, now)
	if err != nil {
		return fmt.Errorf("insert outbox event: %w", err)
	}
	return nil
}

// Register binds a delivery handler to a topic before Run starts.
func (s *Service) Register(topic string, handler outbox.Handler) {
	s.mu.Lock()
	s.handlers[topic] = handler
	s.mu.Unlock()
}

// Run polls due outbox rows until ctx is cancelled.
func (s *Service) Run(ctx context.Context) error {
	ticker := time.NewTicker(s.pollInterval)
	defer ticker.Stop()
	for {
		if err := s.pollOnce(ctx); err != nil && !errors.Is(err, context.Canceled) {
			s.logger.WarnContext(ctx, "poll outbox failed", "error", err)
		}
		select {
		case <-ctx.Done():
			return nil
		case <-ticker.C:
		}
	}
}

func (s *Service) pollOnce(ctx context.Context) error {
	if s.pool == nil {
		return nil
	}
	events, err := s.claimBatch(ctx)
	if err != nil {
		return err
	}
	for i := range events {
		s.deliver(ctx, &events[i])
	}
	return nil
}

func (s *Service) claimBatch(ctx context.Context) ([]outbox.Event, error) {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, fmt.Errorf("begin outbox claim tx: %w", err)
	}
	defer func() {
		if rbErr := tx.Rollback(ctx); rbErr != nil && !errors.Is(rbErr, pgx.ErrTxClosed) {
			s.logger.DebugContext(ctx, "rollback outbox claim tx", "error", rbErr)
		}
	}()

	now := time.Now().UTC()
	leaseUntil := now.Add(30 * time.Second)
	rows, err := tx.Query(ctx, `
		WITH claimed AS (
			SELECT id
			FROM outbox.event
			WHERE delivered_at IS NULL
			  AND failed_at IS NULL
			  AND available_at <= $1
			ORDER BY available_at ASC, created_at ASC
			LIMIT $2
			FOR UPDATE SKIP LOCKED
		)
		UPDATE outbox.event e
		SET available_at = $3
		FROM claimed
		WHERE e.id = claimed.id
		RETURNING e.id, e.topic, e.dedup_key, e.payload, e.attempts, e.available_at, e.created_at
	`, now, s.batchSize, leaseUntil)
	if err != nil {
		return nil, fmt.Errorf("claim outbox batch: %w", err)
	}
	defer rows.Close()

	var events []outbox.Event
	for rows.Next() {
		var ev outbox.Event
		var dedup *string
		if scanErr := rows.Scan(&ev.ID, &ev.Topic, &dedup, &ev.Payload, &ev.Attempts, &ev.AvailableAt, &ev.CreatedAt); scanErr != nil {
			return nil, fmt.Errorf("scan outbox event: %w", scanErr)
		}
		if dedup != nil {
			ev.DedupKey = *dedup
		}
		events = append(events, ev)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("iterate outbox batch: %w", err)
	}
	if err := tx.Commit(ctx); err != nil {
		return nil, fmt.Errorf("commit outbox claim tx: %w", err)
	}
	return events, nil
}

func (s *Service) deliver(ctx context.Context, ev *outbox.Event) {
	s.mu.RLock()
	handler := s.handlers[ev.Topic]
	s.mu.RUnlock()
	if handler == nil {
		s.logger.WarnContext(ctx, "no outbox handler registered", "topic", ev.Topic, "id", ev.ID)
		return
	}
	if err := handler(ctx, *ev); err != nil {
		s.recordFailure(ctx, ev, err)
		return
	}
	if _, err := s.pool.Exec(ctx, `UPDATE outbox.event SET delivered_at = $2 WHERE id = $1`, ev.ID, time.Now().UTC()); err != nil {
		s.logger.WarnContext(ctx, "mark outbox delivered failed", "id", ev.ID, "error", err)
	}
}

func (s *Service) recordFailure(ctx context.Context, ev *outbox.Event, cause error) {
	nextAttempt := ev.Attempts + 1
	now := time.Now().UTC()
	if nextAttempt >= s.maxAttempts {
		s.logger.ErrorContext(ctx, "outbox event exhausted retries", "topic", ev.Topic, "id", ev.ID, "attempts", nextAttempt, "error", cause)
		if _, err := s.pool.Exec(ctx, `UPDATE outbox.event SET attempts = $2, last_error = $3, failed_at = $4 WHERE id = $1`,
			ev.ID, nextAttempt, cause.Error(), now); err != nil {
			s.logger.WarnContext(ctx, "mark outbox failed", "id", ev.ID, "error", err)
		}
		return
	}
	backoff := min(s.baseBackoff<<min(nextAttempt-1, 10), s.maxBackoff)
	nextAt := now.Add(backoff)
	s.logger.WarnContext(ctx, "outbox delivery failed; scheduling retry", "topic", ev.Topic, "id", ev.ID, "attempt", nextAttempt, "next_at", nextAt, "error", cause)
	if _, err := s.pool.Exec(ctx, `UPDATE outbox.event SET attempts = $2, last_error = $3, available_at = $4 WHERE id = $1`,
		ev.ID, nextAttempt, cause.Error(), nextAt); err != nil {
		s.logger.WarnContext(ctx, "update outbox retry failed", "id", ev.ID, "error", err)
	}
}
