// Package schedulerimpl implements the daemon's daily maintenance scheduler as a lifecycle.Runner.
package schedulerimpl

import (
	"context"
	"log/slog"
	"sync"
	"time"

	"github.com/goforj/wire"

	"github.com/chovy-ai/batonai/daemon/internal/infra/scheduler"
	"github.com/chovy-ai/batonai/daemon/internal/shared/clock"
	"github.com/chovy-ai/batonai/daemon/internal/shared/lifecycle"
	"github.com/chovy-ai/batonai/daemon/internal/shared/safego"
)

const (
	defaultDailyHour = 3
	maxSleepInterval = time.Hour
)

type dailyJob struct {
	name    string
	hour    func(context.Context) int
	fn      func(context.Context)
	lastDay string // YYYY-MM-DD local date when the scheduled daily run fired
}

// Service manages registered daily maintenance jobs across the daemon lifecycle.
type Service struct {
	clock  clock.Clock
	logger *slog.Logger

	mu   sync.Mutex
	jobs []*dailyJob
}

var (
	_ scheduler.Service = (*Service)(nil)
	_ lifecycle.Runner  = (*Service)(nil)
)

// ProviderSet wires the daily scheduler service into the daemon composition root.
var ProviderSet = wire.NewSet(New, wire.Bind(new(scheduler.Service), new(*Service)))

// New constructs a daily scheduler backed by clk.
func New(clk clock.Clock, logger *slog.Logger) *Service {
	if logger == nil {
		logger = slog.Default()
	}
	return &Service{
		clock:  clk,
		logger: logger.With("module", "scheduler"),
	}
}

// RegisterDaily adds a daily maintenance callback.
func (s *Service) RegisterDaily(name string, hour func(context.Context) int, fn func(context.Context)) {
	if fn == nil {
		return
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	s.jobs = append(s.jobs, &dailyJob{
		name: name,
		hour: hour,
		fn:   fn,
	})
}

// Running executes an immediate startup catch-up pass and then triggers registered daily jobs until ctx ends.
func (s *Service) Running(ctx context.Context) error {
	s.runStartupCatchUp(ctx)

	for {
		delay := s.nextDelay(ctx)
		timer := s.clock.NewTimer(delay)
		select {
		case <-ctx.Done():
			timer.Stop()
			return nil
		case <-timer.C():
			s.runDue(ctx)
		}
	}
}

func (s *Service) runStartupCatchUp(ctx context.Context) {
	now := s.clock.Now()
	today := now.Format("2006-01-02")
	jobs := s.snapshotJobs()
	for _, job := range jobs {
		if ctx.Err() != nil {
			return
		}
		if now.Hour() >= resolveHour(ctx, job.hour) {
			// Startup catch-up already ran at or after today's scheduled hour, so wait until tomorrow.
			s.mu.Lock()
			job.lastDay = today
			s.mu.Unlock()
		}
		s.invoke(ctx, job)
	}
}

func (s *Service) runDue(ctx context.Context) {
	now := s.clock.Now()
	today := now.Format("2006-01-02")
	jobs := s.snapshotJobs()
	for _, job := range jobs {
		if ctx.Err() != nil {
			return
		}
		targetHour := resolveHour(ctx, job.hour)
		s.mu.Lock()
		due := job.lastDay != today && now.Hour() >= targetHour
		if due {
			job.lastDay = today
		}
		s.mu.Unlock()
		if due {
			s.invoke(ctx, job)
		}
	}
}

func (s *Service) invoke(ctx context.Context, job *dailyJob) {
	defer func() {
		if recovered := recover(); recovered != nil {
			s.logger.ErrorContext(ctx, "scheduled job panicked", "job", job.name, "error", safego.Recovered(recovered))
		}
	}()
	job.fn(ctx)
}

func (s *Service) nextDelay(ctx context.Context) time.Duration {
	now := s.clock.Now()
	today := now.Format("2006-01-02")
	jobs := s.snapshotJobs()
	best := maxSleepInterval
	for _, job := range jobs {
		targetHour := resolveHour(ctx, job.hour)
		s.mu.Lock()
		ranToday := job.lastDay == today
		s.mu.Unlock()
		target := nextTriggerTime(now, targetHour, ranToday)
		wait := max(target.Sub(now), time.Second)
		if wait < best {
			best = wait
		}
	}
	return best
}

func (s *Service) snapshotJobs() []*dailyJob {
	s.mu.Lock()
	defer s.mu.Unlock()
	out := make([]*dailyJob, len(s.jobs))
	copy(out, s.jobs)
	return out
}

func resolveHour(ctx context.Context, hour func(context.Context) int) int {
	if hour == nil {
		return defaultDailyHour
	}
	h := hour(ctx)
	if h < 0 || h > 23 {
		return defaultDailyHour
	}
	return h
}

func nextTriggerTime(now time.Time, targetHour int, ranToday bool) time.Time {
	loc := now.Location()
	candidate := time.Date(now.Year(), now.Month(), now.Day(), targetHour, 0, 0, 0, loc)
	if ranToday || !candidate.After(now) {
		candidate = candidate.AddDate(0, 0, 1)
	}
	return candidate
}
