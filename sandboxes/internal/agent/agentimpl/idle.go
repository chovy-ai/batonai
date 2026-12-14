// Package agentimpl implements the agent sandbox Kind, idle tracker, and daemon state monitor.
package agentimpl

import (
	"sync"
	"time"
)

const (
	// DefaultNormalIdleGrace is the delay after all work ends before reporting idle (§9.11.8).
	DefaultNormalIdleGrace = 30 * time.Second
)

type waitMode int

const (
	waitNone waitMode = iota
	waitNormal
	waitBackground
)

// WorkState captures all daemon/executor and proxy activity inputs for idle evaluation (§9.11.8).
type WorkState struct {
	ActiveStreams        int
	ActiveRPCs           int
	RunningConversations int
	RunningDelegations   int
	RunningAgentSessions int
	ActiveLogins         int
	UnackedEvents        int64
	DreamingRunning      bool
	BackgroundTasks      int
}

func (w WorkState) hasDirectWork() bool {
	return w.ActiveStreams > 0 ||
		w.ActiveRPCs > 0 ||
		w.RunningConversations > 0 ||
		w.RunningDelegations > 0 ||
		w.RunningAgentSessions > 0 ||
		w.ActiveLogins > 0 ||
		w.UnackedEvents > 0 ||
		w.DreamingRunning
}

// IdleTracker implements the three-category idle rules from architecture §9.11.8.
type IdleTracker struct {
	normalGrace     time.Duration
	backgroundGrace time.Duration
	now             func() time.Time
	onIdleChange    func(idle bool)
	beforeIdle      func() bool

	mu                sync.Mutex
	work              WorkState
	idle              bool
	backgroundExpired bool
	quietSince        time.Time
	mode              waitMode
	timer             *time.Timer
	timerGen          uint64
	stopped           bool
}

// IdleOptions configures IdleTracker timers and callbacks.
type IdleOptions struct {
	NormalGrace     time.Duration
	BackgroundGrace time.Duration
	Now             func() time.Time
	OnIdleChange    func(idle bool)
	// BeforeIdle, if non-nil, is invoked before declaring idle; returning false aborts idle.
	BeforeIdle func() bool
}

// NewIdleTracker constructs an IdleTracker starting in the busy state until grace elapses.
func NewIdleTracker(opts IdleOptions) *IdleTracker {
	if opts.NormalGrace <= 0 {
		opts.NormalGrace = DefaultNormalIdleGrace
	}
	if opts.BackgroundGrace <= 0 {
		opts.BackgroundGrace = 30 * time.Minute
	}
	if opts.Now == nil {
		opts.Now = time.Now
	}
	return &IdleTracker{
		normalGrace:     opts.NormalGrace,
		backgroundGrace: opts.BackgroundGrace,
		now:             opts.Now,
		onIdleChange:    opts.OnIdleChange,
		beforeIdle:      opts.BeforeIdle,
	}
}

// Start begins idle evaluation with the current WorkState.
func (t *IdleTracker) Start() {
	t.mu.Lock()
	if t.stopped {
		t.mu.Unlock()
		return
	}
	cb := t.evaluateLocked()
	t.mu.Unlock()
	if cb != nil {
		cb()
	}
}

// Stop cancels any pending idle timer.
func (t *IdleTracker) Stop() {
	t.mu.Lock()
	t.stopped = true
	t.cancelTimerLocked()
	t.mu.Unlock()
}

// Idle returns whether the sandbox is currently idle.
func (t *IdleTracker) Idle() bool {
	t.mu.Lock()
	defer t.mu.Unlock()
	return t.idle
}

// SetProxyActivity updates active proxied stream and RPC counts.
func (t *IdleTracker) SetProxyActivity(activeStreams, activeRPCs int) {
	t.update(func(w *WorkState) {
		w.ActiveStreams = activeStreams
		w.ActiveRPCs = activeRPCs
	})
}

// SetConversationActivity updates running conversation and background task counts.
func (t *IdleTracker) SetConversationActivity(runningConversations, backgroundTasks int) {
	t.update(func(w *WorkState) {
		w.RunningConversations = runningConversations
		w.BackgroundTasks = backgroundTasks
	})
}

// SetDelegationActivity updates running delegated subtask count.
func (t *IdleTracker) SetDelegationActivity(runningDelegations int) {
	t.update(func(w *WorkState) {
		w.RunningDelegations = runningDelegations
	})
}

// SetAgentSessionActivity updates running agent session count.
func (t *IdleTracker) SetAgentSessionActivity(runningSessions int) {
	t.update(func(w *WorkState) {
		w.RunningAgentSessions = runningSessions
	})
}

// SetDreamingRunning updates whether scheduled memory maintenance is running.
func (t *IdleTracker) SetDreamingRunning(running bool) {
	t.update(func(w *WorkState) {
		w.DreamingRunning = running
	})
}

// SetExecutorActivity updates workload inputs polled from ExecutorService.GetStatus (§5.3-§5.4).
func (t *IdleTracker) SetExecutorActivity(runningTurns, backgroundTasks, activeLogins int, unackedEvents int64) {
	t.update(func(w *WorkState) {
		w.RunningConversations = runningTurns
		w.BackgroundTasks = backgroundTasks
		w.ActiveLogins = activeLogins
		w.UnackedEvents = unackedEvents
	})
}

// ResetForDaemonRestart clears cached daemon work state and marks the sandbox busy.
func (t *IdleTracker) ResetForDaemonRestart() {
	t.update(func(w *WorkState) {
		w.RunningConversations = 0
		w.RunningDelegations = 0
		w.RunningAgentSessions = 0
		w.ActiveLogins = 0
		w.UnackedEvents = 0
		w.DreamingRunning = false
		w.BackgroundTasks = 0
	})
}

func (t *IdleTracker) update(mutate func(*WorkState)) {
	t.mu.Lock()
	mutate(&t.work)
	if t.stopped {
		t.mu.Unlock()
		return
	}
	cb := t.evaluateLocked()
	t.mu.Unlock()
	if cb != nil {
		cb()
	}
}

func (t *IdleTracker) evaluateLocked() func() {
	if t.work.hasDirectWork() {
		t.cancelTimerLocked()
		t.quietSince = time.Time{}
		t.backgroundExpired = false
		if t.idle {
			t.idle = false
			return t.notifyCallback(false)
		}
		return nil
	}

	if t.work.BackgroundTasks == 0 {
		t.backgroundExpired = false
		if t.idle {
			return nil
		}
		return t.scheduleGraceLocked(waitNormal, t.normalGrace)
	}

	// Only background tasks remain (category 3).
	if t.backgroundExpired {
		return nil
	}
	if t.idle {
		// New background task started while previously idle without direct work; wait grace again.
		t.idle = false
		t.quietSince = t.now()
		if cb := t.scheduleGraceLocked(waitBackground, t.backgroundGrace); cb != nil {
			return cb
		}
		return t.notifyCallback(false)
	}
	return t.scheduleGraceLocked(waitBackground, t.backgroundGrace)
}

func (t *IdleTracker) scheduleGraceLocked(mode waitMode, grace time.Duration) func() {
	now := t.now()
	if t.quietSince.IsZero() {
		t.quietSince = now
	}
	elapsed := now.Sub(t.quietSince)
	remaining := grace - elapsed
	if remaining <= 0 {
		t.cancelTimerLocked()
		t.idle = true
		t.backgroundExpired = mode == waitBackground
		return t.notifyCallback(true)
	}
	if t.mode == mode && t.timer != nil {
		return nil
	}
	t.cancelTimerLocked()
	t.mode = mode
	t.timerGen++
	gen := t.timerGen
	t.timer = time.AfterFunc(remaining, func() {
		t.onTimer(gen, mode)
	})
	return nil
}

func (t *IdleTracker) onTimer(gen uint64, mode waitMode) {
	if t.beforeIdle != nil && !t.beforeIdle() {
		return
	}
	t.mu.Lock()
	if t.stopped || t.timerGen != gen || t.work.hasDirectWork() {
		t.mu.Unlock()
		return
	}
	if mode == waitNormal && t.work.BackgroundTasks > 0 {
		cb := t.evaluateLocked()
		t.mu.Unlock()
		if cb != nil {
			cb()
		}
		return
	}
	t.timer = nil
	t.mode = waitNone
	if t.idle {
		t.mu.Unlock()
		return
	}
	t.idle = true
	t.backgroundExpired = t.work.BackgroundTasks > 0
	cb := t.notifyCallback(true)
	t.mu.Unlock()
	if cb != nil {
		cb()
	}
}

func (t *IdleTracker) cancelTimerLocked() {
	if t.timer != nil {
		t.timer.Stop()
		t.timer = nil
	}
	t.mode = waitNone
	t.timerGen++
}

func (t *IdleTracker) notifyCallback(idle bool) func() {
	if t.onIdleChange == nil {
		return nil
	}
	fn := t.onIdleChange
	return func() { fn(idle) }
}
