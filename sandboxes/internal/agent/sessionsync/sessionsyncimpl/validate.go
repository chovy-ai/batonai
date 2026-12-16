package sessionsyncimpl

import (
	"encoding/json"
	"errors"
	"fmt"
	"regexp"

	executorv1 "github.com/chovy-ai/batonai/shared/gen/batonai/executor/v1"
)

// The executor runs as the agent user, so what it sends is external input (architecture §9.11.10):
// a prompt-injected agent can take it over. The limits are generous next to the executor's own
// batching (256 events and 256 KiB a batch by default; one event may be larger on its own), so a
// well-behaved executor never reaches them.
const (
	// maxExecutorMessageBytes bounds one message read from the executor.
	maxExecutorMessageBytes = 16 << 20
	maxBatchSessions        = 1024
	maxBatchEvents          = 4096
	maxIDBytes              = 256
)

// eventType is the vocabulary's event naming, `object.past_tense` in snake_case (§9.8).
var eventType = regexp.MustCompile(`^[a-z][a-z_]*\.[a-z][a-z_]*$`)

// errInvalidEvents marks a batch the executor should never have sent. The uplink session ends
// without forwarding it; nothing is acknowledged, so it is not lost if the executor was right.
var errInvalidEvents = errors.New("invalid events from executor")

// validateEvents checks a StreamEvents message before it is forwarded to the server: it must come
// from the instance the sandbox program launched, and every session and event must be well formed.
// The server still decides which conversations belong to this sandbox.
func validateEvents(msg *executorv1.StreamEventsResponse, instanceID string) error {
	if msg.GetInstanceId() != instanceID {
		return fmt.Errorf("%w: instance %q, expected %q", errInvalidEvents, msg.GetInstanceId(), instanceID)
	}
	sessions := msg.GetSessions()
	if len(sessions) > maxBatchSessions {
		return fmt.Errorf("%w: %d sessions in one batch", errInvalidEvents, len(sessions))
	}
	seen := make(map[string]struct{}, len(sessions))
	total := 0
	for _, session := range sessions {
		id := session.GetConversationId()
		if id == "" || len(id) > maxIDBytes {
			return fmt.Errorf("%w: conversation id %q", errInvalidEvents, id)
		}
		if _, dup := seen[id]; dup {
			return fmt.Errorf("%w: conversation %s twice in one batch", errInvalidEvents, id)
		}
		seen[id] = struct{}{}
		if session.GetFirstSeq() < 1 {
			return fmt.Errorf("%w: conversation %s starts at seq %d", errInvalidEvents, id, session.GetFirstSeq())
		}
		events := session.GetEvents()
		if len(events) == 0 {
			return fmt.Errorf("%w: conversation %s has no events", errInvalidEvents, id)
		}
		total += len(events)
		if total > maxBatchEvents {
			return fmt.Errorf("%w: more than %d events in one batch", errInvalidEvents, maxBatchEvents)
		}
		for i, event := range events {
			if err := validateEvent(event); err != nil {
				return fmt.Errorf("%w: conversation %s event %d: %w", errInvalidEvents, id, i, err)
			}
		}
	}
	return nil
}

func validateEvent(event *executorv1.ExecutionEvent) error {
	if !eventType.MatchString(event.GetType()) {
		return fmt.Errorf("event type %q", event.GetType())
	}
	if len(event.GetNativeSessionId()) > maxIDBytes || len(event.GetTurnId()) > maxIDBytes {
		return errors.New("identifier too long")
	}
	if payload := event.GetPayloadJson(); payload != "" && !json.Valid([]byte(payload)) {
		return errors.New("payload is not JSON")
	}
	return nil
}
