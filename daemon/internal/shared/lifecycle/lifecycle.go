// Package lifecycle starts application units in order and stops them in reverse.
package lifecycle

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"slices"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/shared/clock"
	"github.com/chovy-ai/batonai/daemon/internal/shared/safego"
)

// Starter prepares a unit before any long-lived work starts.
type Starter interface{ Starting(context.Context) error }

// StarterFunc adapts a function to the Starter interface.
type StarterFunc func(context.Context) error

// Starting calls f(ctx).
func (f StarterFunc) Starting(ctx context.Context) error { return f(ctx) }

// Runner performs long-lived work and returns when its context is canceled.
type Runner interface{ Running(context.Context) error }

// Stopper completes shutdown using the shared budget and original exit cause.
type Stopper interface {
	Stopping(ctx context.Context, cause error) error
}

// ErrStop requests a normal process exit.
var ErrStop = errors.New("lifecycle: stop requested")

// ErrStartupTimeout reports expiry of the overall startup budget.
var ErrStartupTimeout = errors.New("lifecycle: startup timed out")

// ErrForcedStop reports a second process shutdown signal.
var ErrForcedStop = errors.New("lifecycle: shutdown interrupted by a second signal")

// Unit pairs a lifecycle participant with its diagnostic name.
type Unit struct {
	Name    string
	Service any
}

// Options configures one lifecycle run. The caller owns signal delivery and readiness output.
type Options struct {
	StartBudget time.Duration
	StopBudget  time.Duration
	OnReady     func() error
	Force       <-chan struct{}
	Clock       clock.Clock // measures StartBudget and StopBudget
	Logger      *slog.Logger
}

// ExitError describes why the app exited, including units still running after its stop budget.
type ExitError struct {
	Cause      error
	Unfinished []string
	Forced     bool
}

func (e *ExitError) Error() string {
	return fmt.Sprintf("lifecycle exit: cause=%v unfinished=%v", e.Cause, e.Unfinished)
}

func (e *ExitError) Unwrap() error { return e.Cause }

type runningUnit struct {
	name string
	done <-chan struct{}
}

// Run owns the startup and shutdown sequence. A unit that fails startup is responsible for its own partial cleanup.
func Run(ctx context.Context, units []Unit, opts Options) error {
	starting, cancelStart := withBudget(ctx, opts.Clock, opts.StartBudget)
	started, pending, cause := startUnits(starting, units)
	cancelStart()

	var running []runningUnit
	if cause == nil {
		runtime, cancelRuntime := context.WithCancel(ctx)
		var results <-chan error
		running, results = startRunners(runtime, started)
		if opts.OnReady != nil && ctx.Err() == nil {
			cause = opts.OnReady()
		}
		if cause == nil {
			select {
			case <-ctx.Done():
			case cause = <-results:
			}
		}
		cancelRuntime()
	}
	if errors.Is(cause, ErrStop) || (ctx.Err() != nil && errors.Is(cause, ctx.Err())) {
		cause = nil
	}
	return stopUnits(ctx, started, running, pending, cause, opts)
}

func startUnits(ctx context.Context, units []Unit) ([]Unit, string, error) {
	for index, unit := range units {
		if err := startupError(ctx); err != nil {
			return units[:index], "", err
		}
		starter, ok := unit.Service.(Starter)
		if !ok {
			continue
		}
		result := invoke(func() error { return starter.Starting(ctx) })
		select {
		case err := <-result:
			if err != nil {
				if ctx.Err() != nil && errors.Is(err, ctx.Err()) {
					err = startupError(ctx)
				}
				return units[:index], "", fmt.Errorf("start %s: %w", unit.Name, err)
			}
		case <-ctx.Done():
			return units[:index], unit.Name, startupError(ctx)
		}
	}
	return units, "", startupError(ctx)
}

// withBudget cancels the returned context with cause context.DeadlineExceeded once budget elapses on clk.
func withBudget(ctx context.Context, clk clock.Clock, budget time.Duration) (context.Context, func()) {
	ctx, cancel := context.WithCancelCause(ctx)
	timer := clk.AfterFunc(budget, func() { cancel(context.DeadlineExceeded) })
	return ctx, func() {
		timer.Stop()
		cancel(context.Canceled)
	}
}

func startupError(ctx context.Context) error {
	if ctx.Err() != nil && errors.Is(context.Cause(ctx), context.DeadlineExceeded) {
		return ErrStartupTimeout
	}
	if ctx.Err() != nil {
		return fmt.Errorf("wait for daemon startup: %w", ctx.Err())
	}
	return nil
}

func startRunners(ctx context.Context, units []Unit) ([]runningUnit, <-chan error) {
	results := make(chan error, len(units))
	var running []runningUnit
	for _, unit := range units {
		runner, ok := unit.Service.(Runner)
		if !ok {
			continue
		}
		launched, done := make(chan struct{}), make(chan struct{})
		running = append(running, runningUnit{unit.Name, done})
		safego.Go(func() {
			defer close(done)
			close(launched)
			if err := runner.Running(ctx); ctx.Err() == nil {
				if err == nil {
					err = errors.New("returned before shutdown")
				}
				results <- fmt.Errorf("run %s: %w", unit.Name, err)
			}
		}, func(recovered any) {
			results <- fmt.Errorf("run %s: %w", unit.Name, safego.Recovered(recovered))
		})
		<-launched
	}
	return running, results
}

func stopUnits(ctx context.Context, units []Unit, running []runningUnit, pending string, cause error, opts Options) error {
	ctx, cancel := withBudget(context.WithoutCancel(ctx), opts.Clock, opts.StopBudget)
	defer cancel()
	exit := &ExitError{Cause: cause}
	if pending != "" {
		exit.Unfinished = append(exit.Unfinished, pending)
	}
	stopInReverse(ctx, units, exit, opts)
	waitRunners(ctx, running, exit, opts.Force)
	if exit.Forced {
		exit.Cause = ErrForcedStop
	}
	if exit.Cause != nil || len(exit.Unfinished) != 0 {
		return exit
	}
	return nil
}

func stopInReverse(ctx context.Context, units []Unit, exit *ExitError, opts Options) {
	for _, unit := range slices.Backward(units) {
		stopper, ok := unit.Service.(Stopper)
		if !ok {
			continue
		}
		if ctx.Err() != nil || forced(opts.Force) {
			exit.Unfinished = append(exit.Unfinished, unit.Name)
			continue
		}
		cause := exit.Cause
		result := invoke(func() error { return stopper.Stopping(ctx, cause) })
		select {
		case err := <-result:
			if err != nil {
				opts.Logger.ErrorContext(ctx, "stop lifecycle unit failed", "unit", unit.Name, "error", err)
			}
		case <-ctx.Done():
			exit.Unfinished = append(exit.Unfinished, unit.Name)
		case <-opts.Force:
			exit.Unfinished = append(exit.Unfinished, unit.Name)
		}
	}
}

func waitRunners(ctx context.Context, running []runningUnit, exit *ExitError, force <-chan struct{}) {
	for _, unit := range running {
		select {
		case <-unit.done:
			continue
		default:
		}
		select {
		case <-unit.done:
		case <-ctx.Done():
			exit.addUnfinished(unit.name)
		case <-force:
			exit.addUnfinished(unit.name)
		}
	}
	exit.Forced = forced(force)
}

func (e *ExitError) addUnfinished(name string) {
	if !slices.Contains(e.Unfinished, name) {
		e.Unfinished = append(e.Unfinished, name)
	}
}

func forced(signal <-chan struct{}) bool {
	select {
	case <-signal:
		return true
	default:
		return false
	}
}

func invoke(fn func() error) <-chan error {
	result := make(chan error, 1)
	safego.Go(func() { result <- fn() }, func(recovered any) { result <- safego.Recovered(recovered) })
	return result
}
