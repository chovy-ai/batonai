package clock

import (
	"testing"
	"time"
)

func TestManualFiresDueTimers(t *testing.T) {
	t.Parallel()
	start := time.Unix(1000, 0)
	m := NewManual(start)
	timer := m.NewTimer(time.Second)
	stopped := m.NewTimer(time.Second)
	called := false
	m.AfterFunc(2*time.Second, func() { called = true })
	if !stopped.Stop() {
		t.Fatal("pending timer did not stop")
	}
	m.Advance(999 * time.Millisecond)
	select {
	case <-timer.C():
		t.Fatal("timer fired early")
	default:
	}
	m.Advance(time.Millisecond)
	if got := <-timer.C(); !got.Equal(start.Add(time.Second)) {
		t.Fatalf("timer fired at %v", got)
	}
	select {
	case <-stopped.C():
		t.Fatal("stopped timer fired")
	default:
	}
	m.Advance(time.Second)
	if !called {
		t.Fatal("AfterFunc did not run")
	}
	if timer.Stop() {
		t.Fatal("fired timer reported pending")
	}
}
