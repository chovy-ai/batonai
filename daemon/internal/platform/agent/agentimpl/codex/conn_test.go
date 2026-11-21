package codex

import (
	"errors"
	"log/slog"
	"testing"

	"github.com/chovy-ai/batonai/daemon/internal/platform/agent"
)

func TestExitBeforeTurnAnnouncementKeepsEventsPaired(t *testing.T) {
	t.Parallel()
	var events []*agent.Event
	conn := &codexConn{
		logger: slog.New(slog.DiscardHandler),
		emit:   func(ev *agent.Event) { events = append(events, ev) },
		turn:   codexTurn{seq: 3, running: true},
	}
	conn.serverExited(errors.New("app-server exited"))

	if len(events) != 2 || events[0].Type != agent.EventTurnStarted || events[1].Type != agent.EventTurnCompleted ||
		events[1].TurnStatus != agent.TurnInterrupted {
		t.Fatalf("unexpected events: %+v", events)
	}
	if conn.turn.running || conn.turn.seq != 4 {
		t.Fatalf("turn was not released: %+v", conn.turn)
	}
}
