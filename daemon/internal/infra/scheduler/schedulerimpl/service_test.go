package schedulerimpl

import (
	"context"
	"log/slog"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/shared/clock"
)

type fakeTimer struct {
	ch      chan time.Time
	stopped atomic.Bool
}

func (t *fakeTimer) C() <-chan time.Time { return t.ch }
func (t *fakeTimer) Stop() bool          { return !t.stopped.Swap(true) }

type fakeClock struct {
	mu     sync.Mutex
	now    time.Time
	timers []*fakeTimer
	waitCh chan struct{}
}

func newFakeClock(start time.Time) *fakeClock {
	return &fakeClock{now: start, waitCh: make(chan struct{}, 16)}
}

func (c *fakeClock) Now() time.Time {
	c.mu.Lock()
	defer c.mu.Unlock()
	return c.now
}

func (c *fakeClock) NewTimer(_ time.Duration) clock.Timer {
	c.mu.Lock()
	t := &fakeTimer{ch: make(chan time.Time, 1)}
	c.timers = append(c.timers, t)
	c.mu.Unlock()
	select {
	case c.waitCh <- struct{}{}:
	default:
	}
	return t
}

func (c *fakeClock) AfterFunc(_ time.Duration, _ func()) clock.Timer {
	return &fakeTimer{ch: make(chan time.Time, 1)}
}

func (c *fakeClock) advanceTo(t time.Time) {
	c.mu.Lock()
	c.now = t
	timers := c.timers
	c.timers = nil
	c.mu.Unlock()
	for _, timer := range timers {
		if !timer.stopped.Load() {
			timer.ch <- t
		}
	}
}

func TestDailySchedulerStartupAndTrigger(t *testing.T) {
	t.Parallel()
	loc := time.FixedZone("CST", 8*3600)
	clk := newFakeClock(time.Date(2026, 12, 12, 2, 0, 0, 0, loc))
	svc := New(clk, slog.New(slog.DiscardHandler))

	fired := make(chan struct{}, 4)
	svc.RegisterDaily("dreaming", func(context.Context) int { return 3 }, func(context.Context) {
		fired <- struct{}{}
	})

	ctx, cancel := context.WithCancel(t.Context())
	done := make(chan error, 1)
	go func() {
		done <- svc.Running(ctx)
	}()
	defer func() {
		cancel()
		if err := <-done; err != nil {
			t.Fatalf("Running returned error: %v", err)
		}
	}()

	// Startup catch-up runs immediately.
	select {
	case <-fired:
	case <-time.After(time.Second):
		t.Fatal("expected immediate startup catch-up run")
	}

	// Wait until the loop arms its timer.
	select {
	case <-clk.waitCh:
	case <-time.After(time.Second):
		t.Fatal("expected timer registration")
	}

	// Advance to 03:00 on the same day -> should fire scheduled run.
	clk.advanceTo(time.Date(2026, 12, 12, 3, 0, 0, 0, loc))
	select {
	case <-fired:
	case <-time.After(time.Second):
		t.Fatal("expected scheduled 03:00 run")
	}

	// Wait for next timer, advance to 04:00 same day -> must NOT fire again today.
	select {
	case <-clk.waitCh:
	case <-time.After(time.Second):
		t.Fatal("expected second timer registration")
	}
	clk.advanceTo(time.Date(2026, 12, 12, 4, 0, 0, 0, loc))
	select {
	case <-clk.waitCh:
	case <-time.After(time.Second):
		t.Fatal("expected third timer registration")
	}
	select {
	case <-fired:
		t.Fatal("unexpected duplicate run on the same day")
	default:
	}

	// Advance to next day 03:00 -> fires again.
	clk.advanceTo(time.Date(2026, 12, 13, 3, 0, 0, 0, loc))
	select {
	case <-fired:
	case <-time.After(time.Second):
		t.Fatal("expected next-day 03:00 run")
	}
}
