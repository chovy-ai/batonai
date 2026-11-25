// Package asyncjobqueueimpl owns daemon-scoped asynchronous work.
package asyncjobqueueimpl

import (
	"context"
	"fmt"
	"log/slog"
	"sync"

	"github.com/goforj/wire"

	"github.com/chovy-ai/batonai/daemon/internal/infra/asyncjobqueue"
	"github.com/chovy-ai/batonai/daemon/internal/shared/safego"
)

// Service implements per-key FIFO execution.
type Service struct {
	logger  *slog.Logger
	mu      sync.Mutex
	jobs    map[string][]func(context.Context) error
	slots   chan struct{}
	ctx     context.Context
	cancel  context.CancelFunc
	drained chan struct{}
}

var _ asyncjobqueue.Service = (*Service)(nil)

// ProviderSet binds the queue contract.
var ProviderSet = wire.NewSet(New, wire.Bind(new(asyncjobqueue.Service), new(*Service)))

const defaultSlots = 32

// New assembles the queue without starting work.
func New(logger *slog.Logger) *Service {
	return &Service{
		logger: logger.With("module", "asyncjobqueue"), jobs: make(map[string][]func(context.Context) error),
		slots: make(chan struct{}, defaultSlots), drained: make(chan struct{}),
	}
}

// Starting gives the queue a context that remains valid until Stopping.
func (s *Service) Starting(ctx context.Context) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.ctx, s.cancel = context.WithCancel(context.WithoutCancel(ctx))
	return nil
}

// Enqueue appends work to the key's queue and starts the worker when necessary.
func (s *Service) Enqueue(key string, fn func(context.Context) error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.ctx == nil || s.ctx.Err() != nil {
		s.logger.Warn("discard job outside daemon lifetime", "key", key)
		return
	}
	queue, exists := s.jobs[key]
	s.jobs[key] = append(queue, fn)
	if !exists {
		safego.Go(func() { s.run(s.ctx, key) }, func(recovered any) {
			s.logger.Error("job worker panicked", "key", key, "error", safego.Recovered(recovered))
			s.finish(key)
		})
	}
}

// Stopping cancels jobs, drops pending work and waits within the caller's budget.
func (s *Service) Stopping(ctx context.Context, _ error) error {
	s.mu.Lock()
	if s.ctx.Err() == nil {
		s.cancel()
		if len(s.jobs) == 0 {
			close(s.drained)
		}
	}
	s.mu.Unlock()
	select {
	case <-s.drained:
		return nil
	case <-ctx.Done():
		return fmt.Errorf("drain asynchronous jobs: %w", ctx.Err())
	}
}

func (s *Service) run(ctx context.Context, key string) {
	for {
		s.mu.Lock()
		queue := s.jobs[key]
		if len(queue) == 0 || ctx.Err() != nil {
			s.finishLocked(key)
			s.mu.Unlock()
			return
		}
		fn := queue[0]
		s.jobs[key] = queue[1:]
		s.mu.Unlock()
		select {
		case s.slots <- struct{}{}:
			if ctx.Err() == nil {
				s.execute(ctx, key, fn)
			} else {
				s.logger.WarnContext(ctx, "discard queued job", "key", key)
			}
			<-s.slots
		case <-ctx.Done():
			s.logger.WarnContext(ctx, "discard queued job", "key", key)
		}
	}
}

func (s *Service) execute(ctx context.Context, key string, fn func(context.Context) error) {
	defer func() {
		if recovered := recover(); recovered != nil {
			err := safego.Recovered(recovered)
			s.logger.ErrorContext(ctx, "job panicked", "key", key, "error", err, "stack", string(err.Stack))
		}
	}()
	if err := fn(ctx); err != nil {
		s.logger.ErrorContext(ctx, "job failed", "key", key, "error", err)
	}
}

func (s *Service) finish(key string) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.finishLocked(key)
}

func (s *Service) finishLocked(key string) {
	if count := len(s.jobs[key]); count > 0 {
		s.logger.Warn("discard queued jobs", "key", key, "count", count)
	}
	delete(s.jobs, key)
	if s.ctx.Err() != nil && len(s.jobs) == 0 {
		close(s.drained)
	}
}
