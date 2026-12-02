package codex

import (
	"encoding/json"
	"log/slog"
	"reflect"
	"strings"
	"testing"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/shared/idgen"
)

func TestProviderResolutionDuringResponseKeepsUserStatus(t *testing.T) {
	t.Parallel()
	var events []*agentrun.Event
	request := &codexRequest{id: json.RawMessage("42"), responding: true}
	conn := &codexConn{
		requests: map[string]*codexRequest{"interaction": request},
		emit:     func(ev *agentrun.Event) { events = append(events, ev) },
	}
	conn.notify("serverRequest/resolved", json.RawMessage(`{"requestId":42}`))
	if len(events) != 0 || !request.providerResolved {
		t.Fatal("provider acknowledgement prematurely closed the interaction")
	}
	if err := conn.finishResponse("interaction", request, agentrun.InteractionApproval, agentrun.InteractionApproved, nil); err != nil {
		t.Fatal(err)
	}
	if len(events) != 1 || events[0].Interaction.Status != agentrun.InteractionApproved || len(conn.requests) != 0 {
		t.Fatalf("unexpected resolution events: %+v", events)
	}
}

func TestItemEventsShareGeneratedID(t *testing.T) {
	t.Parallel()
	var events []*agentrun.Event
	conn := &codexConn{
		adapter: &Adapter{ids: idgen.UUIDv7{}}, logger: slog.New(slog.DiscardHandler),
		emit: func(ev *agentrun.Event) { events = append(events, ev) }, itemIDs: make(map[string]string),
	}
	start := json.RawMessage(`{"item":{"type":"agentMessage","id":"provider-item"}}`)
	conn.notify("item/started", start)
	conn.notify("item/agentMessage/delta", json.RawMessage(`{"itemId":"provider-item","delta":"hello"}`))
	conn.notify("item/completed", json.RawMessage(`{"item":{"type":"agentMessage","id":"provider-item","text":"hello"}}`))

	if len(events) != 3 {
		t.Fatalf("got %d events, want 3", len(events))
	}
	id := events[0].Item.ID
	if id == "" || id == "provider-item" || events[1].Delta.ID != id || events[1].Delta.Field != agentrun.DeltaText || events[2].Item.ID != id {
		t.Fatalf("item IDs differ or expose the native reference: %q, %q, %q", id, events[1].Delta.ID, events[2].Item.ID)
	}
}

func TestProviderItemsUseFlatVocabulary(t *testing.T) {
	t.Parallel()
	tests := []struct {
		name   string
		frame  string
		want   string
		images int
	}{
		{"text", `{"type":"agentMessage","id":"native","text":"hello"}`, "item_id kind status text", 0},
		{"reasoning", `{"type":"reasoning","id":"native","summary":["first"],"content":["second"]}`, "item_id kind status text", 0},
		{"command", `{"type":"commandExecution","id":"native","command":"pwd","cwd":"/tmp","aggregatedOutput":"/tmp","exitCode":0,"durationMs":12}`, "item_id kind status command cwd output exit_code duration_ms", 0},
		{"file change", `{"type":"fileChange","id":"native","changes":[{"path":"a","kind":{"type":"update","move_path":"b"},"diff":"patch"},{"path":"c","kind":"add"},{"path":"d","kind":"other"}]}`, "item_id kind status changes", 0},
		{"MCP call", `{"type":"mcpToolCall","id":"native","tool":"show","server":"docs","arguments":{"pageID":1},"result":{"content":[{"type":"text","text":"done"},{"type":"image","mimeType":"image/png","data":"AA=="}]}}`, "item_id kind status tool server input output result", 1},
		{"failed call", `{"type":"mcpToolCall","id":"native","tool":"show","error":{"message":"tool failed"}}`, "item_id kind status tool output", 0},
		{"declined call", `{"type":"mcpToolCall","id":"native","tool":"show","status":"declined","error":{"message":"denied"}}`, "item_id kind status tool output", 0},
		{"dynamic call", `{"type":"dynamicToolCall","id":"native","tool":"show","contentItems":[{"type":"inputImage","imageUrl":"data:image/gif;base64,AA=="}]}`, "item_id kind status tool", 1},
		{"search", `{"type":"webSearch","id":"native","query":"baton","action":{"type":"search"}}`, "item_id kind status tool input result", 0},
		{"image generation", `{"type":"imageGeneration","id":"native","result":"AA=="}`, "item_id kind status mime_type", 0},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()
			var events []*agentrun.Event
			conn := &codexConn{
				adapter: &Adapter{ids: idgen.UUIDv7{}}, logger: slog.New(slog.DiscardHandler),
				emit: func(ev *agentrun.Event) { events = append(events, ev) }, itemIDs: make(map[string]string),
			}
			conn.notify("item/completed", json.RawMessage(`{"item":`+tc.frame+`}`))
			if len(events) != 1+tc.images {
				t.Fatalf("got %d items, want %d", len(events), 1+tc.images)
			}
			assertItemKeys(t, events[0].Item, tc.want)
			for _, ev := range events[1:] {
				assertItemKeys(t, ev.Item, "item_id kind status mime_type")
			}
			checkCodexItemValues(t, tc.name, events[0].Item)
		})
	}
}

func checkCodexItemValues(t *testing.T, name string, item *agentrun.Item) {
	t.Helper()
	switch name {
	case "file change":
		changes := *item.Changes
		if len(changes) != 3 || changes[0].Kind != agentrun.FileMove || changes[0].MovePath != "b" ||
			changes[1].Kind != agentrun.FileAdd || changes[2].Kind != agentrun.FileUpdate {
			t.Fatalf("unexpected changes: %+v", changes)
		}
	case "failed call":
		if item.Status != agentrun.ItemFailed || item.Output != "tool failed" {
			t.Fatalf("unexpected failure: %+v", item)
		}
	case "declined call":
		if item.Status != agentrun.ItemDeclined || item.Output != "denied" {
			t.Fatalf("unexpected declined tool: %+v", item)
		}
	case "search":
		if item.Tool != "WebSearch" {
			t.Fatalf("unexpected search tool: %s", item.Tool)
		}
	}
}

func assertItemKeys(t *testing.T, item *agentrun.Item, keys string) {
	t.Helper()
	if err := agentrun.ValidateItem(item); err != nil {
		t.Fatal(err)
	}
	data, err := json.Marshal(item)
	if err != nil {
		t.Fatal(err)
	}
	var fields map[string]json.RawMessage
	if err := json.Unmarshal(data, &fields); err != nil {
		t.Fatal(err)
	}
	want := strings.Fields(keys)
	if len(fields) != len(want) {
		t.Fatalf("keys in %s, want %v", data, want)
	}
	for _, key := range want {
		if fields[key] == nil {
			t.Fatalf("key %q missing in %s", key, data)
		}
	}
}

func TestCommandDeltaAndFinalOutput(t *testing.T) {
	t.Parallel()
	var events []*agentrun.Event
	conn := &codexConn{
		adapter: &Adapter{ids: idgen.UUIDv7{}}, logger: slog.New(slog.DiscardHandler),
		emit: func(ev *agentrun.Event) { events = append(events, ev) }, itemIDs: make(map[string]string),
	}
	conn.notify("item/started", json.RawMessage(`{"item":{"type":"commandExecution","id":"native","command":"pwd","cwd":"/tmp"}}`))
	conn.notify("item/commandExecution/outputDelta", json.RawMessage(`{"itemId":"native","delta":"/tmp"}`))
	conn.notify("item/completed", json.RawMessage(`{"item":{"type":"commandExecution","id":"native","exitCode":0,"durationMs":0}}`))
	if len(events) != 3 || events[1].Delta.Field != agentrun.DeltaOutput || events[2].Item.Output != "/tmp" {
		t.Fatalf("unexpected events: %+v", events)
	}
	assertItemKeys(t, events[0].Item, "item_id kind status command cwd")
	assertItemKeys(t, events[2].Item, "item_id kind status command cwd output exit_code duration_ms")
}

func TestLateCommandOutputRefreshesFinalSnapshot(t *testing.T) {
	t.Parallel()
	var events []*agentrun.Event
	conn := &codexConn{
		adapter: &Adapter{ids: idgen.UUIDv7{}}, logger: slog.New(slog.DiscardHandler),
		emit: func(ev *agentrun.Event) { events = append(events, ev) }, itemIDs: make(map[string]string),
	}
	conn.notify("item/completed", json.RawMessage(`{"item":{"type":"commandExecution","id":"native","command":"check","cwd":"/tmp","aggregatedOutput":"first\n","exitCode":1,"durationMs":25,"status":"failed"}}`))
	conn.notify("item/commandExecution/outputDelta", json.RawMessage(`{"itemId":"native","delta":"second\n"}`))
	conn.notify("item/commandExecution/outputDelta", json.RawMessage(`{"itemId":"native","delta":"third\n"}`))
	if len(events) != 3 {
		t.Fatalf("got %d events, want three snapshots", len(events))
	}
	first := events[0].Item
	if first.Output != "first\n" || events[1].Item == nil || events[1].Item.Output != "first\nsecond\n" {
		t.Fatal("late output changed an earlier snapshot or was not appended")
	}
	want := *first
	want.Output = "first\nsecond\nthird\n"
	if last := events[2]; last.Type != agentrun.EventItemCompleted || !reflect.DeepEqual(last.Item, &want) {
		t.Fatalf("late output event = %+v, want final snapshot %+v", last, want)
	}
	conn.notify("turn/completed", json.RawMessage(`{"turn":{"id":"turn","status":"completed"}}`))
	if len(conn.commandResults) != 0 {
		t.Fatal("completion must release the previous turn's command snapshots")
	}
}

func TestTerminalContinuationKeepsTheOriginalCommand(t *testing.T) {
	t.Parallel()
	var events []*agentrun.Event
	conn := &codexConn{
		adapter: &Adapter{ids: idgen.UUIDv7{}}, logger: slog.New(slog.DiscardHandler),
		emit: func(ev *agentrun.Event) { events = append(events, ev) }, itemIDs: make(map[string]string),
	}
	conn.notify("item/started", json.RawMessage(`{"item":{"type":"commandExecution","id":"original","processId":"42","command":"sleep 2; printf done","cwd":"/tmp"}}`))
	conn.notify("item/started", json.RawMessage(`{"item":{"type":"commandExecution","id":"poll","processId":"42","command":"write_stdin"}}`))
	conn.notify("item/commandExecution/outputDelta", json.RawMessage(`{"itemId":"poll","delta":"done"}`))
	conn.notify("item/completed", json.RawMessage(`{"item":{"type":"commandExecution","id":"poll","processId":"42","command":"write_stdin","exitCode":0}}`))
	if len(events) != 3 || events[1].Delta.ID != events[0].Item.ID || events[2].Item.ID != events[0].Item.ID {
		t.Fatalf("terminal continuation was split into multiple items: %+v", events)
	}
	result := events[2].Item
	if result.Command != events[0].Item.Command || result.Cwd != "/tmp" || result.Output != "done" {
		t.Fatalf("terminal result = %+v", result)
	}
}
