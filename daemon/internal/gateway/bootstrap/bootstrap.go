// Package bootstrap executes the ordered lifecycle list assembled by the daemon.
package bootstrap

import (
	"context"
	"fmt"
	"log/slog"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/shared/clock"
	"github.com/chovy-ai/batonai/daemon/internal/shared/lifecycle"
)

// Application owns the unit list of a single daemon.
type Application struct {
	units  []lifecycle.Unit
	clock  clock.Clock
	logger *slog.Logger
}

// New assembles a lifecycle without starting it.
func New(units []lifecycle.Unit, clock clock.Clock, logger *slog.Logger) *Application {
	return &Application{units: units, clock: clock, logger: logger.With("module", "lifecycle")}
}

// Run starts serving and stops on cancellation, a unit failure, or a forced exit.
func (a *Application) Run(ctx context.Context, force <-chan struct{}, ready func() error) error {
	// Leave headroom inside the parent process limits in architecture §9.3.8.
	if err := lifecycle.Run(ctx, a.units, lifecycle.Options{
		StartBudget: 25 * time.Second,
		StopBudget:  8 * time.Second,
		OnReady:     ready,
		Force:       force,
		Clock:       a.clock,
		Logger:      a.logger,
	}); err != nil {
		return fmt.Errorf("run daemon lifecycle: %w", err)
	}
	return nil
}
