package agentimpl

import (
	"context"
	"fmt"
	"log/slog"
	"sync"
	"time"

	"github.com/chovy-ai/batonai/sandboxes/internal/agent"
	"github.com/chovy-ai/batonai/sandboxes/internal/agent/commandqueue"
	"github.com/chovy-ai/batonai/sandboxes/internal/agent/daemonprocess"
	"github.com/chovy-ai/batonai/sandboxes/internal/agent/daemonproxy"
	"github.com/chovy-ai/batonai/sandboxes/internal/agent/sessionsync"
	"github.com/chovy-ai/batonai/sandboxes/internal/runtime"
)

// Options configures the agent Kind's dependencies and timing parameters.
type Options struct {
	Process         daemonprocess.Manager
	Proxy           daemonproxy.Proxy
	SessionSync     sessionsync.Syncer
	Commands        commandqueue.Queue
	NormalIdleGrace time.Duration
	BackgroundGrace time.Duration
	OnStatusChange  func()
}

// Kind implements runtime.Kind for cloud agent sandboxes (§9.11.3, §9.11.6, §9.11.8).
type Kind struct {
	process     daemonprocess.Manager
	proxy       daemonproxy.Proxy
	sessionSync sessionsync.Syncer
	commands    commandqueue.Queue
	idle        *IdleTracker
	logger      *slog.Logger

	mu             sync.RWMutex
	onStatusChange func()
}

var _ runtime.Kind = (*Kind)(nil)

// New constructs an agent Kind.
func New(opts *Options, logger *slog.Logger) *Kind {
	if logger == nil {
		logger = slog.New(slog.DiscardHandler)
	}
	k := &Kind{
		process:        opts.Process,
		proxy:          opts.Proxy,
		sessionSync:    opts.SessionSync,
		commands:       opts.Commands,
		logger:         logger.With("module", "agent"),
		onStatusChange: opts.OnStatusChange,
	}
	k.idle = NewIdleTracker(IdleOptions{
		NormalGrace:     opts.NormalIdleGrace,
		BackgroundGrace: opts.BackgroundGrace,
		OnIdleChange: func(idle bool) {
			k.logger.Info("agent sandbox idle state changed", "idle", idle)
			k.notifyStatus()
		},
	})
	return k
}

// SetStatusNotifier attaches the runtime status-change callback after construction.
func (k *Kind) SetStatusNotifier(fn func()) {
	k.mu.Lock()
	k.onStatusChange = fn
	k.mu.Unlock()
}

// OnProxyActivity updates idle tracking when proxied RPCs start/end.
func (k *Kind) OnProxyActivity(act daemonproxy.Activity) {
	k.idle.SetProxyActivity(act.ActiveRPCs)
}

// OnExecutorStatus updates idle tracking from ExecutorService.GetStatus (§5.4).
func (k *Kind) OnExecutorStatus(st sessionsync.ExecutorStatus) {
	k.idle.SetExecutorActivity(st.RunningTurns, st.ActiveBackgroundTasks, st.ActiveLogins, st.UnackedEvents)
}

// OnExecutorReady handles executor startup and automatic restart notifications.
func (k *Kind) OnExecutorReady(inst *daemonprocess.Instance) {
	k.idle.ResetForExecutorRestart()
	k.sessionSync.NotifyExecutorReady(inst)
	k.commands.NotifyExecutorReady()
	k.notifyStatus()
}

// OnExecutorExit handles unexpected executor exit notifications from daemonprocess.
func (k *Kind) OnExecutorExit(reason string, willRestart bool) {
	k.logger.Warn("executor exited", "reason", reason, "will_restart", willRestart)
	k.idle.ResetForExecutorRestart()
	k.notifyStatus()
}

// Name returns the sandbox kind identifier ("agent").
func (k *Kind) Name() string { return agent.KindName }

// Start launches the executor and starts session sync, command queue and idle tracking.
func (k *Kind) Start(ctx context.Context) error {
	if err := k.process.Start(ctx); err != nil {
		return fmt.Errorf("start executor: %w", err)
	}
	k.sessionSync.Start(ctx)
	k.commands.Start(ctx)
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

// Routes returns the executor reverse-proxy route mounted at /agent/v1/daemon/ and the command
// delivery route.
func (k *Kind) Routes() []runtime.Route {
	return []runtime.Route{
		{
			Pattern:      daemonproxy.RoutePrefix,
			Handler:      k.proxy,
			RequireReady: true,
		},
		k.commands.Route(),
	}
}

// Drain stops claiming new turns and rejects turn-creating RPCs while in-flight work finishes.
func (k *Kind) Drain(_ context.Context) error {
	k.proxy.SetDraining(true)
	k.commands.SetDraining(true)
	return nil
}

// Stop gracefully tears down observers and the supervised executor process.
func (k *Kind) Stop(ctx context.Context) error {
	k.idle.Stop()
	k.commands.Stop()
	k.sessionSync.Stop()
	if err := k.process.Stop(ctx); err != nil {
		return fmt.Errorf("stop executor: %w", err)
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
