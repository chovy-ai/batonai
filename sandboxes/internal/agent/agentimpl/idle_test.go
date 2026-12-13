package agentimpl_test

import (
	"testing"
	"time"

	"github.com/chovy-ai/batonai/sandboxes/internal/agent/agentimpl"
)

func TestIdleTrackerNormalAndDirectWork(t *testing.T) {
	t.Parallel()

	changes := make(chan bool, 16)
	tracker := agentimpl.NewIdleTracker(agentimpl.IdleOptions{
		NormalGrace:     35 * time.Millisecond,
		BackgroundGrace: 150 * time.Millisecond,
		OnIdleChange:    func(idle bool) { changes <- idle },
	})
	t.Cleanup(tracker.Stop)

	// Start with an active stream -> must stay busy.
	tracker.SetProxyActivity(1, 0)
	tracker.Start()
	expectNoChange(t, changes, 60*time.Millisecond)
	if tracker.Idle() {
		t.Fatal("sandbox should not be idle with active stream")
	}

	// End stream -> should become idle after NormalGrace.
	tracker.SetProxyActivity(0, 0)
	expectIdle(t, changes, true)

	// Running conversation -> immediately busy again.
	tracker.SetConversationActivity(1, 0)
	expectIdle(t, changes, false)

	// Conversation ends, but delegation is running -> must stay busy.
	tracker.SetDelegationActivity(1)
	tracker.SetConversationActivity(0, 0)
	expectNoChange(t, changes, 60*time.Millisecond)

	// Delegation ends, but memory dreaming is running -> must stay busy.
	tracker.SetDreamingRunning(true)
	tracker.SetDelegationActivity(0)
	expectNoChange(t, changes, 60*time.Millisecond)

	// Dreaming finishes -> becomes idle after NormalGrace.
	tracker.SetDreamingRunning(false)
	expectIdle(t, changes, true)
}

func TestIdleTrackerBackgroundGraceAndReset(t *testing.T) {
	t.Parallel()

	changes := make(chan bool, 16)
	tracker := agentimpl.NewIdleTracker(agentimpl.IdleOptions{
		NormalGrace:     30 * time.Millisecond,
		BackgroundGrace: 120 * time.Millisecond,
		OnIdleChange:    func(idle bool) { changes <- idle },
	})
	t.Cleanup(tracker.Stop)

	// Only a background task remains -> must wait BackgroundGrace, NOT NormalGrace (§9.11.8).
	tracker.SetConversationActivity(0, 1)
	tracker.Start()
	expectNoChange(t, changes, 60*time.Millisecond)
	if tracker.Idle() {
		t.Fatal("background task should wait BackgroundGrace before idle")
	}

	// Direct work arrives during wait -> timer must reset (§9.11.8 rule 2).
	tracker.SetProxyActivity(0, 1)
	tracker.SetProxyActivity(0, 0)
	expectNoChange(t, changes, 70*time.Millisecond)

	// After full BackgroundGrace from reset -> becomes idle even though background task still exists.
	expectIdle(t, changes, true)
	if !tracker.Idle() {
		t.Fatal("expected idle after background grace elapsed")
	}

	// Redundant background update while already idle must not flicker back to busy.
	tracker.SetConversationActivity(0, 1)
	expectNoChange(t, changes, 40*time.Millisecond)
}

func expectIdle(t *testing.T, ch <-chan bool, want bool) {
	t.Helper()
	timer := time.NewTimer(2 * time.Second)
	defer timer.Stop()
	select {
	case got := <-ch:
		if got != want {
			t.Fatalf("got idle=%v, want %v", got, want)
		}
	case <-timer.C:
		t.Fatalf("timed out waiting for idle=%v", want)
	}
}

func expectNoChange(t *testing.T, ch <-chan bool, wait time.Duration) {
	t.Helper()
	timer := time.NewTimer(wait)
	defer timer.Stop()
	select {
	case got := <-ch:
		t.Fatalf("unexpected idle transition to %v", got)
	case <-timer.C:
	}
}
