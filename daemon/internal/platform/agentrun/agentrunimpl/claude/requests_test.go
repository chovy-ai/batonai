package claude

import (
	"log/slog"
	"testing"

	"github.com/chovy-ai/batonai/daemon/internal/infra/idgen"
	"github.com/chovy-ai/batonai/daemon/internal/platform/agentrun"
)

func TestWithdrawalResolvesGeneratedInteractionID(t *testing.T) {
	t.Parallel()
	var events []*agentrun.Event
	conn := &claudeConn{
		adapter: &Adapter{ids: idgen.UUIDv7{}}, logger: slog.New(slog.DiscardHandler),
		emit: func(ev *agentrun.Event) { events = append(events, ev) }, turn: newClaudeTurn(),
		interactions: make(map[string]*claudeRequest),
	}
	conn.dispatch([]byte(`{"type":"control_request","request_id":"provider-request","request":{"subtype":"can_use_tool","tool_name":"Bash","tool_use_id":"provider-tool","input":{"command":"pwd"}}}`))
	conn.dispatch([]byte(`{"type":"assistant","message":{"content":[{"type":"tool_use","id":"provider-tool","name":"Bash","input":{"command":"pwd"}}]}}`))
	conn.dispatch([]byte(`{"type":"control_cancel_request","request_id":"provider-request"}`))

	if len(events) != 3 {
		t.Fatalf("got %d events, want 3", len(events))
	}
	requested, resolved := events[0].Interaction, events[2].Interaction
	if requested.ID == "" || requested.ID == "provider-request" || requested.ID != resolved.ID || resolved.Status != agentrun.InteractionCancelled {
		t.Fatalf("unexpected interaction events: %+v, %+v", requested, resolved)
	}
	if requested.ItemID == "" || requested.ItemID == "provider-tool" || events[1].Item.ID != requested.ItemID {
		t.Fatalf("interaction and item refer to different IDs: %q and %q", requested.ItemID, events[1].Item.ID)
	}
}
