// Package agentimpl implements the agent sandbox Kind and its idle tracker.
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

// WorkState captures the executor and proxy activity inputs for idle evaluation (§9.11.8).
type WorkState struct {
	ActiveRPCs      int
	RunningTurns    int
	ActiveLogins    int
	UnackedEvents   int64
	BackgroundTasks int
}

func (w WorkState) hasDirectWork() bool {
	return w.ActiveRPCs > 0 ||
		w.RunningTurns > 0 ||
		w.ActiveLogins > 0 ||
		w.UnackedEvents > 0
}

// IdleTracker implements the three-category idle rules from architecture §9.11.8.
type IdleTracker struct {
	normalGrace     time.Duration
	backgroundGrace time.Duration
	now             func() time.Time
	onIdleChange    func(idle bool)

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

// SetProxyActivity updates the count of in-flight proxied RPCs.
func (t *IdleTracker) SetProxyActivity(activeRPCs int) {
	t.update(func(w *WorkState) {
		w.ActiveRPCs = activeRPCs
	})
}

// SetExecutorActivity updates workload inputs polled from ExecutorService.GetStatus (§5.3-§5.4).
func (t *IdleTracker) SetExecutorActivity(runningTurns, backgroundTasks, activeLogins int, unackedEvents int64) {
	t.update(func(w *WorkState) {
		w.RunningTurns = runningTurns
		w.BackgroundTasks = backgroundTasks
		w.ActiveLogins = activeLogins
		w.UnackedEvents = unackedEvents
	})
}

// ResetForExecutorRestart clears cached executor work state; the new instance reports afresh.
func (t *IdleTracker) ResetForExecutorRestart() {
	t.update(func(w *WorkState) {
		w.RunningTurns = 0
		w.BackgroundTasks = 0
		w.ActiveLogins = 0
		w.UnackedEvents = 0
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
