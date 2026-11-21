package claude

import (
	"errors"
	"testing"

	"github.com/chovy-ai/batonai/daemon/internal/platform/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/platform/agentrun/agentrunimpl/adapter"
)

func TestFailedWriteCompletesStartedTurnOnce(t *testing.T) {
	t.Parallel()
	var events []*agentrun.Event
	conn := &claudeConn{
		emit:   func(ev *agentrun.Event) { events = append(events, ev) },
		onExit: func(adapter.Conn) {}, running: true, opened: true,
	}
	conn.failStartedTurn(errors.New("broken pipe"))
	conn.failStartedTurn(errors.New("broken pipe"))
	conn.exit(adapter.ChildExit{})

	if len(events) != 2 {
		t.Fatalf("got %d events, want turn.completed and session.failed", len(events))
	}
	completed := events[0]
	if completed.Type != agentrun.EventTurnCompleted || completed.TurnStatus != agentrun.TurnFailed ||
		completed.Failure == nil || completed.Failure.Reason != agentrun.FailureTransport {
		t.Fatalf("unexpected turn end: %+v", completed)
	}
	if events[1].Type != agentrun.EventSessionFailed {
		t.Fatalf("unexpected exit event: %+v", events[1])
	}
}
