package runtime

import (
	"encoding/json"
	"errors"
	"log/slog"
	"strings"
	"sync"
	"testing"

	"github.com/chovy-ai/batonai/daemon/internal/infra/stream"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
)

type recordingHub struct {
	mu       sync.Mutex
	topics   []string
	payloads []json.RawMessage
}

func (h *recordingHub) Connect(stream.Audience) (stream.Client, error) {
	return nil, errors.ErrUnsupported
}

func (h *recordingHub) Publish(topic string, payload any) error {
	data, err := json.Marshal(payload)
	if err != nil {
		return err
	}
	h.mu.Lock()
	defer h.mu.Unlock()
	h.topics = append(h.topics, topic)
	h.payloads = append(h.payloads, data)
	return nil
}

func (h *recordingHub) PublishTo(stream.Audience, any) error { return nil }

func (h *recordingHub) Close() {}

type pushed struct {
	Type    string           `json:"type"`
	FromSeq int64            `json:"from_seq"`
	ToSeq   int64            `json:"to_seq"`
	Events  []contract.Event `json:"events"`
}

func TestEventsPushFallsBackToSeqRange(t *testing.T) {
	t.Parallel()
	hub := &recordingHub{}
	p := NewPublisher(hub, slog.New(slog.DiscardHandler))
	small := []contract.Event{{Seq: 3, Type: contract.EventTurnStarted, Payload: json.RawMessage(`{}`)}}
	large := []contract.Event{
		{Seq: 4, Type: contract.EventItemUpdated, Payload: json.RawMessage(`"` + strings.Repeat("x", MaxEventsPush) + `"`)},
		{Seq: 5, Type: contract.EventItemCompleted, Payload: json.RawMessage(`{}`)},
	}
	p.Events(t.Context(), "s1", small)
	p.Events(t.Context(), "s1", large)
	p.Events(t.Context(), "s1", nil)
	if len(hub.payloads) != 2 || hub.topics[0] != contract.TopicConversationPrefix+"s1" {
		t.Fatalf("pushes = %v", hub.topics)
	}
	var first, second pushed
	if err := json.Unmarshal(hub.payloads[0], &first); err != nil {
		t.Fatal(err)
	}
	if err := json.Unmarshal(hub.payloads[1], &second); err != nil {
		t.Fatal(err)
	}
	if first.FromSeq != 3 || first.ToSeq != 3 || len(first.Events) != 1 {
		t.Fatalf("small push = %+v", first)
	}
	if second.Type != contract.PushEvents || second.FromSeq != 0 || second.ToSeq != 5 || second.Events != nil {
		t.Fatalf("large push = %+v", second)
	}
}
