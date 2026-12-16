package sessionsyncimpl

import (
	"errors"
	"strings"
	"testing"

	executorv1 "github.com/chovy-ai/batonai/shared/gen/batonai/executor/v1"
)

func TestValidateEvents(t *testing.T) {
	t.Parallel()
	event := func(typ, payload string) *executorv1.ExecutionEvent {
		return &executorv1.ExecutionEvent{NativeSessionId: "n", TurnId: "t", Type: typ, PayloadJson: payload}
	}
	session := func(id string, first int64, events ...*executorv1.ExecutionEvent) *executorv1.SessionEvents {
		return &executorv1.SessionEvents{ConversationId: id, FirstSeq: first, Events: events}
	}
	ok := event("item.delta", `{"text":"hi"}`)
	tooMany := make([]*executorv1.ExecutionEvent, maxBatchEvents+1)
	for i := range tooMany {
		tooMany[i] = ok
	}
	tests := []struct {
		name     string
		instance string
		sessions []*executorv1.SessionEvents
		valid    bool
	}{
		{"valid", "inst-1", []*executorv1.SessionEvents{session("c1", 1, ok, event("background_task.changed", "")), session("c2", 7, ok)}, true},
		{"other instance", "inst-2", []*executorv1.SessionEvents{session("c1", 1, ok)}, false},
		{"empty conversation", "inst-1", []*executorv1.SessionEvents{session("", 1, ok)}, false},
		{"long conversation", "inst-1", []*executorv1.SessionEvents{session(strings.Repeat("c", maxIDBytes+1), 1, ok)}, false},
		{"duplicate conversation", "inst-1", []*executorv1.SessionEvents{session("c1", 1, ok), session("c1", 2, ok)}, false},
		{"seq zero", "inst-1", []*executorv1.SessionEvents{session("c1", 0, ok)}, false},
		{"no events", "inst-1", []*executorv1.SessionEvents{session("c1", 1)}, false},
		{"too many events", "inst-1", []*executorv1.SessionEvents{session("c1", 1, tooMany...)}, false},
		{"bad type", "inst-1", []*executorv1.SessionEvents{session("c1", 1, event("Turn Started", ""))}, false},
		{"bad payload", "inst-1", []*executorv1.SessionEvents{session("c1", 1, event("turn.started", "{"))}, false},
	}
	for _, test := range tests {
		t.Run(test.name, func(t *testing.T) {
			t.Parallel()
			msg := &executorv1.StreamEventsResponse{InstanceId: test.instance, Sessions: test.sessions}
			err := validateEvents(msg, "inst-1")
			if test.valid && err != nil {
				t.Fatalf("validateEvents: %v", err)
			}
			if !test.valid && !errors.Is(err, errInvalidEvents) {
				t.Fatalf("validateEvents = %v, want errInvalidEvents", err)
			}
		})
	}
}
