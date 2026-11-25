package lifecycle

import (
	"context"
	"errors"
	"log/slog"
	"slices"
	"testing"
	"testing/synctest"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/shared/clock"
)

type fixture struct {
	start func(context.Context) error
	run   func(context.Context) error
	stop  func(context.Context, error) error
}

func (f fixture) Starting(ctx context.Context) error {
	if f.start != nil {
		return f.start(ctx)
	}
	return nil
}

func (f fixture) Running(ctx context.Context) error {
	if f.run != nil {
		return f.run(ctx)
	}
	<-ctx.Done()
	return ctx.Err()
}

func (f fixture) Stopping(ctx context.Context, cause error) error {
	if f.stop != nil {
		return f.stop(ctx, cause)
	}
	return nil
}

func options() Options {
	return Options{StartBudget: 25 * time.Second, StopBudget: 8 * time.Second, Clock: clock.System{}, Logger: slog.New(slog.DiscardHandler)}
}

func TestStartupFailureStopsCompletedUnitsInReverse(t *testing.T) {
	t.Parallel()
	failure := errors.New("startup failure")
	synctest.Test(t, func(t *testing.T) {
		var events []string
		newUnit := func(name string, cause error) Unit {
			return Unit{name, fixture{
				start: func(context.Context) error { events = append(events, "start "+name); return cause },
				stop: func(_ context.Context, err error) error {
					if !errors.Is(err, failure) {
						t.Errorf("stop cause %v, want %v", err, failure)
					}
					events = append(events, "stop "+name)
					return nil
				},
			}}
		}
		opts := options()
		opts.OnReady = func() error { t.Error("failed startup reached ready"); return nil }
		err := Run(t.Context(), []Unit{newUnit("first", nil), newUnit("second", nil), newUnit("failed", failure)}, opts)
		want := []string{"start first", "start second", "start failed", "stop second", "stop first"}
		if !errors.Is(err, failure) || !slices.Equal(events, want) {
			t.Fatalf("exit %v, events %v, want %v", err, events, want)
		}
	})
}

func TestRunningOutcomes(t *testing.T) {
	t.Parallel()
	for _, tc := range []struct {
		name string
		run  func(context.Context) error
		want bool
	}{
		{"early return", func(context.Context) error { return nil }, true},
		{"panic", func(context.Context) error { panic("broken runner") }, true},
		{"stop request", func(context.Context) error { return ErrStop }, false},
	} {
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()
			synctest.Test(t, func(t *testing.T) {
				var cause error
				startRunning := make(chan struct{})
				opts := options()
				opts.OnReady = func() error { close(startRunning); return nil }
				err := Run(t.Context(), []Unit{{"worker", fixture{
					run: func(ctx context.Context) error { <-startRunning; return tc.run(ctx) },
					stop: func(_ context.Context, err error) error {
						cause = err
						return nil
					},
				}}}, opts)
				if (err != nil) != tc.want || (cause != nil) != tc.want {
					t.Fatalf("exit %v, stop cause %v, want failure %t", err, cause, tc.want)
				}
			})
		})
	}
}

func TestStopBudgetAndSecondSignal(t *testing.T) {
	t.Parallel()
	for _, force := range []bool{false, true} {
		name := "budget"
		if force {
			name = "second signal"
		}
		t.Run(name, func(t *testing.T) {
			t.Parallel()
			testStopBudget(t, force)
		})
	}
}

func testStopBudget(t *testing.T, force bool) {
	t.Helper()
	synctest.Test(t, func(t *testing.T) {
		ctx, cancel := context.WithCancel(t.Context())
		defer cancel()
		forced := make(chan struct{})
		release := make(chan struct{})
		opts := options()
		opts.Force = forced
		opts.OnReady = func() error { cancel(); return nil }
		units := []Unit{
			{"first", fixture{stop: func(context.Context, error) error {
				t.Error("stop budget exhausted before reaching first unit")
				return nil
			}}},
			{"blocked", fixture{stop: func(context.Context, error) error {
				if force {
					close(forced)
				}
				<-release
				return nil
			}}},
		}
		start := time.Now()
		err := Run(ctx, units, opts)
		close(release)
		var result *ExitError
		if !errors.As(err, &result) || !slices.Equal(result.Unfinished, []string{"blocked", "first"}) || result.Forced != force {
			t.Fatalf("unexpected shutdown result: %v", err)
		}
		if force && !errors.Is(err, ErrForcedStop) {
			t.Fatalf("unexpected second signal result: %v", err)
		}
		if !force && time.Since(start) != opts.StopBudget {
			t.Fatalf("elapsed %v, want %v", time.Since(start), opts.StopBudget)
		}
	})
}

func TestStartupUsesOneBudget(t *testing.T) {
	t.Parallel()
	synctest.Test(t, func(t *testing.T) {
		opts := options()
		release := make(chan struct{})
		start := time.Now()
		err := Run(t.Context(), []Unit{{"slow", fixture{start: func(context.Context) error { <-release; return nil }}}}, opts)
		close(release)
		var result *ExitError
		if !errors.As(err, &result) || !errors.Is(err, ErrStartupTimeout) || !slices.Equal(result.Unfinished, []string{"slow"}) {
			t.Fatalf("unexpected startup result: %v", err)
		}
		if elapsed := time.Since(start); elapsed != opts.StartBudget {
			t.Fatalf("elapsed %v, want %v", elapsed, opts.StartBudget)
		}
	})
}
