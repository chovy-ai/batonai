// Package runtimeimpl implements the sandbox lifecycle runner and status reporting loop.
package runtimeimpl

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"sync"
	"time"

	"github.com/chovy-ai/batonai/sandboxes/internal/httpserver"
	"github.com/chovy-ai/batonai/sandboxes/internal/registry"
	"github.com/chovy-ai/batonai/sandboxes/internal/runtime"
	"github.com/chovy-ai/batonai/shared/buildinfo"
	"github.com/chovy-ai/batonai/shared/handshake"
)

const (
	wakeCheckInterval    = 5 * time.Second
	wakeJumpThreshold    = time.Minute
	stopTimeout          = 15 * time.Second
	defaultNotFoundGrace = 2 * time.Minute
)

// ServerFactory constructs the sandbox HTTP server bound to the runner controller.
type ServerFactory func(controller httpserver.Controller, routes []runtime.Route) httpserver.Server

// Options configures optional hooks and timing overrides for Runner.
type Options struct {
	Version string
	// DiskID identifies the persistent disk and is sent with Register (C27).
	DiskID        string
	StartTimeout  time.Duration
	NotFoundGrace time.Duration
	Backoff       func(attempt int) time.Duration
	OnRegistered  func(sandboxID string)
	OnServerUp    func(addr string)
}

// Runner executes the sandbox lifecycle defined in architecture §9.11.7.
type Runner struct {
	kind          runtime.Kind
	registry      registry.Client
	serverFactory ServerFactory
	logger        *slog.Logger
	opts          Options

	mu          sync.RWMutex
	sandboxID   string
	registered  bool
	kindStarted bool
	failed      bool
	failReason  string

	reportCh   chan struct{}
	shutdownCh chan struct{}
	shutOnce   sync.Once
}

var (
	_ runtime.Runner        = (*Runner)(nil)
	_ httpserver.Controller = (*Runner)(nil)
)

// New constructs a sandbox lifecycle Runner.
func New(kind runtime.Kind, reg registry.Client, serverFactory ServerFactory, logger *slog.Logger, opts Options) *Runner {
	if logger == nil {
		logger = slog.New(slog.DiscardHandler)
	}
	if opts.Version == "" {
		opts.Version = buildinfo.Version
	}
	if opts.StartTimeout <= 0 {
		opts.StartTimeout = handshake.ReadyBudget
	}
	if opts.NotFoundGrace <= 0 {
		opts.NotFoundGrace = defaultNotFoundGrace
	}
	if opts.Backoff == nil {
		opts.Backoff = registry.Backoff
	}
	return &Runner{
		kind:          kind,
		registry:      reg,
		serverFactory: serverFactory,
		logger:        logger.With("module", "runtime", "kind", kind.Name()),
		opts:          opts,
		reportCh:      make(chan struct{}, 1),
		shutdownCh:    make(chan struct{}),
	}
}

// Run executes the startup sequence, serves traffic, and shuts down gracefully on exit.
func (r *Runner) Run(ctx context.Context) error {
	srv := r.serverFactory(r, r.kind.Routes())
	if err := srv.Start(ctx); err != nil {
		return fmt.Errorf("start sandbox server: %w", err)
	}
	if r.opts.OnServerUp != nil {
		r.opts.OnServerUp(srv.Addr())
	}

	runCtx, cancel := context.WithCancel(ctx)
	defer cancel()

	var fatalMu sync.Mutex
	var fatalErr error
	setFatal := func(err error) {
		fatalMu.Lock()
		if fatalErr == nil {
			fatalErr = err
		}
		fatalMu.Unlock()
		cancel()
	}

	var wg sync.WaitGroup
	wg.Go(func() { r.registerLoop(runCtx, setFatal) })
	wg.Go(func() { r.startKind(runCtx) })
	wg.Go(func() { r.reportLoop(runCtx) })
	wg.Go(func() { r.wakeWatchLoop(runCtx) })

	select {
	case <-runCtx.Done():
	case <-r.shutdownCh:
		cancel()
	}

	// Shut down HTTP server first so an in-flight Shutdown RPC finishes cleanly, then stop kind.
	stopCtx, stopCancel := context.WithTimeout(context.WithoutCancel(ctx), stopTimeout)
	defer stopCancel()

	serverErr := srv.Close(stopCtx)
	wg.Wait()
	kindErr := r.kind.Stop(stopCtx)

	fatalMu.Lock()
	err := fatalErr
	fatalMu.Unlock()
	if err != nil {
		return err
	}
	return errors.Join(serverErr, kindErr)
}

// NotifyStatusChange schedules an asynchronous status report to the server.
func (r *Runner) NotifyStatusChange() {
	select {
	case r.reportCh <- struct{}{}:
	default:
	}
}

// SandboxID returns the sandbox identifier assigned by Register, or empty if unregistered.
func (r *Runner) SandboxID() string {
	r.mu.RLock()
	defer r.mu.RUnlock()
	return r.sandboxID
}

// GetStatus returns the current sandbox identity and status for SandboxService.GetStatus.
func (r *Runner) GetStatus() (sandboxID, kind, version string, status runtime.Status) {
	r.mu.RLock()
	sandboxID = r.sandboxID
	kindStarted := r.kindStarted
	failed := r.failed
	failReason := r.failReason
	r.mu.RUnlock()

	return sandboxID, r.kind.Name(), r.opts.Version, r.computeStatus(kindStarted, failed, failReason)
}

// IsReady reports whether the sandbox kind is running and ready to serve kind routes.
func (r *Runner) IsReady() bool {
	_, _, _, status := r.GetStatus()
	return status.Status == runtime.StatusRunning
}

// Drain asks the kind to stop accepting new work.
func (r *Runner) Drain(ctx context.Context) error {
	if err := r.kind.Drain(ctx); err != nil {
		return fmt.Errorf("drain kind %s: %w", r.kind.Name(), err)
	}
	r.NotifyStatusChange()
	return nil
}

// Shutdown schedules graceful process termination and returns immediately so the RPC can complete.
func (r *Runner) Shutdown(_ context.Context) error {
	r.shutOnce.Do(func() { close(r.shutdownCh) })
	return nil
}

func (r *Runner) computeStatus(kindStarted, failed bool, failReason string) runtime.Status {
	if failed {
		return runtime.Status{Status: runtime.StatusFailed, Idle: false, Reason: failReason}
	}
	if !kindStarted {
		return runtime.Status{Status: runtime.StatusStarting, Idle: false}
	}
	status := r.kind.Status()
	if status.Status == "" {
		status.Status = runtime.StatusRunning
	}
	return status
}

func (r *Runner) currentStatus() runtime.Status {
	_, _, _, status := r.GetStatus()
	return status
}

func (r *Runner) startKind(ctx context.Context) {
	startCtx, cancel := context.WithTimeout(ctx, r.opts.StartTimeout)
	defer cancel()
	if err := r.kind.Start(startCtx); err != nil {
		if ctx.Err() != nil {
			return
		}
		reason := startupFailureReason(err)
		r.logger.Error("sandbox kind start failed", "reason", reason, "error", err)
		r.mu.Lock()
		r.failed = true
		r.failReason = reason
		r.mu.Unlock()
		r.NotifyStatusChange()
		return
	}
	r.mu.Lock()
	r.kindStarted = true
	r.mu.Unlock()
	r.logger.Info("sandbox kind ready")
	r.NotifyStatusChange()
}

func (r *Runner) registerLoop(ctx context.Context, onFatal func(error)) {
	var notFoundSince time.Time
	for attempt := 0; ; attempt++ {
		id, err := r.registry.Register(ctx, r.kind.Name(), r.opts.Version, runtime.ProtocolVersion, r.opts.DiskID)
		if err == nil {
			r.mu.Lock()
			r.sandboxID = id
			r.registered = true
			r.mu.Unlock()
			r.logger.Info("sandbox registered", "sandbox_id", id)
			if r.opts.OnRegistered != nil {
				r.opts.OnRegistered(id)
			}
			r.NotifyStatusChange()
			return
		}
		if ctx.Err() != nil {
			return
		}
		if errors.Is(err, registry.ErrRejected) {
			r.handleRejection(ctx, err, onFatal)
			return
		}
		if errors.Is(err, registry.ErrNotFound) {
			if notFoundSince.IsZero() {
				notFoundSince = time.Now()
			} else if time.Since(notFoundSince) >= r.opts.NotFoundGrace {
				r.logger.Error("sandbox record missing beyond grace window; stopping orphan process", "grace", r.opts.NotFoundGrace, "error", err)
				r.handleRejection(ctx, err, onFatal)
				return
			}
		} else {
			notFoundSince = time.Time{}
		}
		delay := r.opts.Backoff(attempt)
		r.logger.Warn("sandbox register failed; retrying", "attempt", attempt+1, "delay", delay, "error", err)
		if !sleepContext(ctx, delay) {
			return
		}
	}
}

func (r *Runner) handleRejection(ctx context.Context, err error, onFatal func(error)) {
	r.logger.Error("sandbox registration rejected by server", "error", err)
	r.mu.Lock()
	r.failed = true
	r.failReason = "registration_rejected"
	r.mu.Unlock()
	reportCtx, cancel := context.WithTimeout(ctx, 3*time.Second)
	defer cancel()
	if reportErr := r.registry.ReportStatus(reportCtx, runtime.Status{
		Status: runtime.StatusFailed,
		Idle:   false,
		Reason: "registration_rejected",
	}); reportErr != nil {
		r.logger.Warn("report rejected status failed", "error", reportErr)
	}
	onFatal(&handshake.ProcessError{Reason: handshake.RuntimeUnrecoverable, Err: err})
}

func (r *Runner) reportLoop(ctx context.Context) {
	for {
		select {
		case <-ctx.Done():
			return
		case <-r.reportCh:
			if !r.isRegistered() {
				continue
			}
			r.deliverLatestStatus(ctx)
		}
	}
}

func (r *Runner) deliverLatestStatus(ctx context.Context) {
	for attempt := 0; ; attempt++ {
		status := r.currentStatus()
		err := r.registry.ReportStatus(ctx, status)
		if err == nil {
			r.logger.Info("sandbox status reported", "status", status.Status, "idle", status.Idle, "reason", status.Reason)
			return
		}
		if ctx.Err() != nil {
			return
		}
		delay := r.opts.Backoff(attempt)
		r.logger.Warn("report sandbox status failed; retrying", "attempt", attempt+1, "delay", delay, "error", err)
		select {
		case <-ctx.Done():
			return
		case <-r.reportCh:
			// Newer status supersedes the failed attempt; retry immediately with latest state.
			attempt = -1
		case <-time.After(delay):
		}
	}
}

func (r *Runner) wakeWatchLoop(ctx context.Context) {
	ticker := time.NewTicker(wakeCheckInterval)
	defer ticker.Stop()
	lastMono := time.Now()
	lastWall := lastMono.UTC()
	for {
		select {
		case <-ctx.Done():
			return
		case now := <-ticker.C:
			wallNow := now.UTC()
			wallDelta := wallNow.Sub(lastWall)
			monoDelta := now.Sub(lastMono)
			lastMono = now
			lastWall = wallNow
			if wallDelta-monoDelta > wakeJumpThreshold {
				r.logger.Info("detected sandbox wake from sleep", "wall_jump", wallDelta-monoDelta)
				r.NotifyStatusChange()
			}
		}
	}
}

func (r *Runner) isRegistered() bool {
	r.mu.RLock()
	defer r.mu.RUnlock()
	return r.registered
}

func startupFailureReason(err error) string {
	var procErr *handshake.ProcessError
	if errors.As(err, &procErr) && procErr.Reason != "" {
		return string(procErr.Reason)
	}
	if errors.Is(err, context.DeadlineExceeded) {
		return string(handshake.StartupTimeout)
	}
	return string(handshake.RuntimeUnrecoverable)
}

func sleepContext(ctx context.Context, d time.Duration) bool {
	timer := time.NewTimer(d)
	defer timer.Stop()
	select {
	case <-ctx.Done():
		return false
	case <-timer.C:
		return true
	}
}
