// Package clock injects time readings and timers at the daemon's state boundaries.
//
// System uses the process clock, whose readings keep Go's monotonic component so durations are
// unaffected by wall-clock jumps. Manual is a controllable clock for tests; it is safe for
// concurrent use and fires timers and AfterFunc callbacks synchronously from Advance and Set.
package clock

import (
	"sync"
	"time"
)

// Timer is a stoppable pending event. C is nil for timers created by AfterFunc.
type Timer interface {
	C() <-chan time.Time
	// Stop prevents the timer from firing and reports whether it was still pending.
	Stop() bool
}

// Clock supplies the current time and timers.
type Clock interface {
	Now() time.Time
	// NewTimer sends the current time on C once d has elapsed.
	NewTimer(d time.Duration) Timer
	// AfterFunc calls f on its own goroutine once d has elapsed.
	AfterFunc(d time.Duration, f func()) Timer
}

// System supplies the process's wall and monotonic clocks.
type System struct{}

var _ Clock = System{}

// Now returns the process time.
func (System) Now() time.Time { return time.Now() }

// NewTimer starts a process timer.
func (System) NewTimer(d time.Duration) Timer { return systemTimer{time.NewTimer(d)} }

// AfterFunc schedules f on a process timer.
func (System) AfterFunc(d time.Duration, f func()) Timer { return systemTimer{time.AfterFunc(d, f)} }

type systemTimer struct{ t *time.Timer }

func (s systemTimer) C() <-chan time.Time { return s.t.C }
func (s systemTimer) Stop() bool          { return s.t.Stop() }

// Manual is a test clock that only moves when Advance or Set is called.
type Manual struct {
	mu     sync.Mutex
	now    time.Time
	timers []*manualTimer
}

var _ Clock = (*Manual)(nil)

// NewManual returns a manual clock reading start.
func NewManual(start time.Time) *Manual { return &Manual{now: start} }

// Now returns the manual reading.
func (m *Manual) Now() time.Time {
	m.mu.Lock()
	defer m.mu.Unlock()
	return m.now
}

// NewTimer registers a timer that fires when the clock reaches now+d.
func (m *Manual) NewTimer(d time.Duration) Timer {
	return m.add(d, &manualTimer{c: make(chan time.Time, 1)})
}

// AfterFunc registers f to run when the clock reaches now+d. Unlike the system clock, f runs
// synchronously on the goroutine that advances the clock.
func (m *Manual) AfterFunc(d time.Duration, f func()) Timer {
	return m.add(d, &manualTimer{fn: f})
}

// Advance moves the clock forward and fires every timer that became due, in deadline order.
func (m *Manual) Advance(d time.Duration) { m.Set(m.Now().Add(d)) }

// Set moves the clock to t and fires every timer that became due, in deadline order.
func (m *Manual) Set(t time.Time) {
	m.mu.Lock()
	m.now = t
	var due, pending []*manualTimer
	for _, timer := range m.timers {
		if !timer.at.After(t) {
			due = append(due, timer)
		} else {
			pending = append(pending, timer)
		}
	}
	m.timers = pending
	m.mu.Unlock()
	for _, timer := range due {
		timer.fire(t)
	}
}

func (m *Manual) add(d time.Duration, timer *manualTimer) Timer {
	m.mu.Lock()
	timer.owner, timer.at = m, m.now.Add(d)
	m.timers = append(m.timers, timer)
	m.mu.Unlock()
	if d <= 0 {
		m.Set(m.Now())
	}
	return timer
}

type manualTimer struct {
	owner *Manual
	at    time.Time
	c     chan time.Time
	fn    func()
}

func (t *manualTimer) C() <-chan time.Time { return t.c }

func (t *manualTimer) Stop() bool {
	t.owner.mu.Lock()
	defer t.owner.mu.Unlock()
	for i, pending := range t.owner.timers {
		if pending == t {
			t.owner.timers = append(t.owner.timers[:i], t.owner.timers[i+1:]...)
			return true
		}
	}
	return false
}

func (t *manualTimer) fire(now time.Time) {
	if t.fn != nil {
		t.fn()
		return
	}
	t.c <- now
}
