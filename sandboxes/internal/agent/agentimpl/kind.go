package agentimpl

import (
	"context"
	"fmt"
	"log/slog"
	"sync"
	"time"

	"github.com/chovy-ai/batonai/sandboxes/internal/agent"
	"github.com/chovy-ai/batonai/sandboxes/internal/agent/daemonprocess"
	"github.com/chovy-ai/batonai/sandboxes/internal/agent/daemonproxy"
	"github.com/chovy-ai/batonai/sandboxes/internal/runtime"
)

// Options configures the agent Kind's dependencies and timing parameters.
type Options struct {
	Process         daemonprocess.Manager
	Proxy           daemonproxy.Proxy
	Native          daemonproxy.NativeBridge
	NormalIdleGrace time.Duration
	BackgroundGrace time.Duration
	OnStatusChange  func()
}

// Kind implements runtime.Kind for cloud agent sandboxes (§9.11.3, §9.11.6, §9.11.8).
type Kind struct {
	process daemonprocess.Manager
	proxy   daemonproxy.Proxy
	native  daemonproxy.NativeBridge
	idle    *IdleTracker
	monitor *DaemonMonitor
	logger  *slog.Logger

	mu             sync.RWMutex
	onStatusChange func()
	runCtx         context.Context
}

var _ runtime.Kind = (*Kind)(nil)

// New constructs an agent Kind.
func New(opts Options, logger *slog.Logger) *Kind {
	if logger == nil {
		logger = slog.New(slog.DiscardHandler)
	}
	k := &Kind{
		process:        opts.Process,
		proxy:          opts.Proxy,
		native:         opts.Native,
		logger:         logger.With("module", "agent"),
		onStatusChange: opts.OnStatusChange,
	}
	var monitor *DaemonMonitor
	k.idle = NewIdleTracker(IdleOptions{
		NormalGrace:     opts.NormalIdleGrace,
		BackgroundGrace: opts.BackgroundGrace,
		OnIdleChange: func(idle bool) {
			k.logger.Info("agent sandbox idle state changed", "idle", idle)
			k.notifyStatus()
		},
		BeforeIdle: func() bool {
			if monitor == nil {
				return true
			}
			k.mu.RLock()
			ctx := k.runCtx
			k.mu.RUnlock()
			if ctx == nil || ctx.Err() != nil {
				return false
			}
			// Re-check maintenance jobs (dreaming/delegation) before declaring idle.
			monitor.RefreshMaintenance(ctx)
			return true
		},
	})
	monitor = NewDaemonMonitor(opts.Process, k.idle, logger)
	k.monitor = monitor
	return k
}

// SetStatusNotifier attaches the runtime status-change callback after construction.
func (k *Kind) SetStatusNotifier(fn func()) {
	k.mu.Lock()
	k.onStatusChange = fn
	k.mu.Unlock()
}

// OnProxyActivity updates idle tracking when proxied streams or RPCs start/end.
func (k *Kind) OnProxyActivity(act daemonproxy.Activity) {
	k.idle.SetProxyActivity(act.ActiveStreams, act.ActiveRPCs)
}

// OnDaemonReady handles daemon startup and automatic restart notifications from daemonprocess.
func (k *Kind) OnDaemonReady(inst *daemonprocess.Instance) {
	k.idle.ResetForDaemonRestart()
	if k.native != nil {
		k.native.NotifyDaemonReady(inst)
	}
	if k.monitor != nil {
		k.monitor.NotifyDaemonReady()
	}
	k.notifyStatus()
}

// OnDaemonExit handles unexpected daemon exit notifications from daemonprocess.
func (k *Kind) OnDaemonExit(reason string, willRestart bool) {
	k.logger.Warn("local daemon exited", "reason", reason, "will_restart", willRestart)
	k.idle.ResetForDaemonRestart()
	k.notifyStatus()
}

// Name returns the sandbox kind identifier ("agent").
func (k *Kind) Name() string { return agent.KindName }

// Start launches the local daemon and starts background native-request and idle observers.
func (k *Kind) Start(ctx context.Context) error {
	k.mu.Lock()
	k.runCtx = context.WithoutCancel(ctx)
	k.mu.Unlock()
	if err := k.process.Start(ctx); err != nil {
		return fmt.Errorf("start local daemon: %w", err)
	}
	if k.native != nil {
		k.native.Start(ctx)
	}
	k.monitor.Start(ctx)
	k.idle.Start()
	return nil
}

// Status returns the current agent sandbox status and idle flag.
func (k *Kind) Status() runtime.Status {
	state := k.process.State()
	if !state.Running {
		return runtime.Status{
			Status: runtime.StatusFailed,
			Idle:   false,
			Reason: state.Reason,
		}
	}
	return runtime.Status{
		Status: runtime.StatusRunning,
		Idle:   k.idle.Idle(),
	}
}

// Routes returns the reverse-proxy route mounted at /agent/v1/daemon/.
func (k *Kind) Routes() []runtime.Route {
	return []runtime.Route{
		{
			Pattern:      daemonproxy.RoutePrefix,
			Handler:      k.proxy,
			RequireReady: true,
		},
	}
}

// Drain stops accepting new streams and turn-creating RPCs while allowing in-flight work to finish.
func (k *Kind) Drain(_ context.Context) error {
	k.proxy.SetDraining(true)
	return nil
}

// Stop gracefully tears down observers and the supervised daemon process.
func (k *Kind) Stop(ctx context.Context) error {
	k.idle.Stop()
	k.monitor.Stop()
	if k.native != nil {
		k.native.Stop()
	}
	if err := k.process.Stop(ctx); err != nil {
		return fmt.Errorf("stop local daemon: %w", err)
	}
	return nil
}

func (k *Kind) notifyStatus() {
	k.mu.RLock()
	fn := k.onStatusChange
	k.mu.RUnlock()
	if fn != nil {
		fn()
	}
}
