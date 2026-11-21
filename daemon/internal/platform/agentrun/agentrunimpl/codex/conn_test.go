package codex

import (
	"errors"
	"log/slog"
	"testing"

	"github.com/chovy-ai/batonai/daemon/internal/platform/agentrun"
)

func TestExitBeforeTurnAnnouncementKeepsEventsPaired(t *testing.T) {
	t.Parallel()
	var events []*agentrun.Event
	conn := &codexConn{
		logger: slog.New(slog.DiscardHandler),
		emit:   func(ev *agentrun.Event) { events = append(events, ev) },
		turn:   codexTurn{seq: 3, running: true},
	}
	conn.serverExited(errors.New("app-server exited"))

	if len(events) != 2 || events[0].Type != agentrun.EventTurnStarted || events[1].Type != agentrun.EventTurnCompleted ||
		events[1].TurnStatus != agentrun.TurnInterrupted {
		t.Fatalf("unexpected events: %+v", events)
	}
	if conn.turn.running || conn.turn.seq != 4 {
		t.Fatalf("turn was not released: %+v", conn.turn)
	}
}
