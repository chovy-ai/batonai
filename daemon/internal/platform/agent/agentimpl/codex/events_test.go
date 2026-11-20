package codex

import (
	"encoding/json"
	"log/slog"
	"testing"

	"github.com/chovy-ai/batonai/daemon/internal/infra/idgen"
	"github.com/chovy-ai/batonai/daemon/internal/platform/agent"
)

func TestProviderResolutionDuringResponseKeepsUserStatus(t *testing.T) {
	t.Parallel()
	var events []*agent.Event
	request := &codexRequest{id: json.RawMessage("42"), responding: true}
	conn := &codexConn{
		requests: map[string]*codexRequest{"interaction": request},
		emit:     func(ev *agent.Event) { events = append(events, ev) },
	}
	conn.notify("serverRequest/resolved", json.RawMessage(`{"requestId":42}`))
	if len(events) != 0 || !request.providerResolved {
		t.Fatal("provider acknowledgement prematurely closed the interaction")
	}
	if err := conn.finishResponse("interaction", request, agent.InteractionApproval, agent.InteractionApproved, nil); err != nil {
		t.Fatal(err)
	}
	if len(events) != 1 || events[0].Interaction.Status != agent.InteractionApproved || len(conn.requests) != 0 {
		t.Fatalf("unexpected resolution events: %+v", events)
	}
}

func TestItemEventsShareGeneratedID(t *testing.T) {
	t.Parallel()
	var events []*agent.Event
	conn := &codexConn{
		adapter: &Adapter{ids: idgen.UUIDv7{}}, logger: slog.New(slog.DiscardHandler),
		emit: func(ev *agent.Event) { events = append(events, ev) }, itemIDs: make(map[string]string),
	}
	start := json.RawMessage(`{"item":{"type":"agentMessage","id":"provider-item"}}`)
	conn.notify("item/started", start)
	conn.notify("item/agentMessage/delta", json.RawMessage(`{"itemId":"provider-item","delta":"hello"}`))
	conn.notify("item/completed", json.RawMessage(`{"item":{"type":"agentMessage","id":"provider-item","text":"hello"}}`))

	if len(events) != 3 {
		t.Fatalf("got %d events, want 3", len(events))
	}
	id := events[0].Item.ID
	if id == "" || id == "provider-item" || events[1].Delta.ID != id || events[2].Item.ID != id {
		t.Fatalf("item IDs differ or expose the native reference: %q, %q, %q", id, events[1].Delta.ID, events[2].Item.ID)
	}
}
