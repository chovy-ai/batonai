package claude

import (
	"errors"
	"testing"

	"github.com/chovy-ai/batonai/daemon/internal/platform/agent"
	"github.com/chovy-ai/batonai/daemon/internal/platform/agent/agentimpl/adapter"
)

func TestFailedWriteCompletesStartedTurnOnce(t *testing.T) {
	t.Parallel()
	var events []*agent.Event
	conn := &claudeConn{
		emit:   func(ev *agent.Event) { events = append(events, ev) },
		onExit: func(adapter.Conn) {}, running: true, opened: true,
	}
	conn.failStartedTurn(errors.New("broken pipe"))
	conn.failStartedTurn(errors.New("broken pipe"))
	conn.exit(adapter.ChildExit{})

	if len(events) != 2 {
		t.Fatalf("got %d events, want turn.completed and session.failed", len(events))
	}
	completed := events[0]
	if completed.Type != agent.EventTurnCompleted || completed.TurnStatus != agent.TurnFailed ||
		completed.Failure == nil || completed.Failure.Reason != agent.FailureTransport {
		t.Fatalf("unexpected turn end: %+v", completed)
	}
	if events[1].Type != agent.EventSessionFailed {
		t.Fatalf("unexpected exit event: %+v", events[1])
	}
}
