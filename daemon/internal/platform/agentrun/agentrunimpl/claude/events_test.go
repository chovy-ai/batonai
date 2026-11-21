package claude

import (
	"encoding/json"
	"log/slog"
	"strings"
	"testing"

	"github.com/chovy-ai/batonai/daemon/internal/infra/idgen"
	"github.com/chovy-ai/batonai/daemon/internal/platform/agentrun"
)

func TestToolProgressAndResult(t *testing.T) {
	t.Parallel()
	var events []*agentrun.Event
	conn := &claudeConn{
		adapter: &Adapter{ids: idgen.UUIDv7{}}, logger: slog.New(slog.DiscardHandler),
		emit: func(ev *agentrun.Event) { events = append(events, ev) }, turn: newClaudeTurn(),
	}
	conn.dispatch([]byte(`{"type":"assistant","message":{"content":[{"type":"tool_use","id":"bash","name":"Bash","input":{"command":"pwd","providerKey":true}}]}}`))
	progress := []byte(`{"type":"tool_progress","tool_use_id":"bash","elapsed_time_seconds":1.25}`)
	conn.dispatch(progress)
	conn.dispatch([]byte(`{
		"type":"user",
		"message":{"content":[{"type":"tool_result","tool_use_id":"bash","content":[{"type":"text","text":"done"},{"type":"image","source":{"media_type":"image/png","data":"AA=="}}]}]},
		"tool_use_result":{"bashEditDiff":{"files":[{"filePath":"a","hunks":[{"oldStart":1,"oldLines":1,"newStart":1,"newLines":1,"lines":["-old","+new"]}]}],"changedFiles":["a","b"],"moreFiles":1},"providerKey":42}
	}`))
	conn.dispatch(progress)

	if len(events) != 4 || events[1].Type != agentrun.EventItemUpdated {
		t.Fatalf("unexpected event count or update: %v", events)
	}
	start, update, final, image := events[0].Item, events[1].Item, events[2].Item, events[3].Item
	assertClaudeItemKeys(t, start, "item_id kind status command input")
	assertClaudeItemKeys(t, update, "item_id kind status command input elapsed_ms")
	assertClaudeItemKeys(t, final, "item_id kind status command input elapsed_ms output result changes changes_incomplete")
	assertClaudeItemKeys(t, image, "item_id kind status mime_type")
	if update.ElapsedMS == nil || *update.ElapsedMS != 1250 || start.ID != final.ID || final.Output != "done" ||
		len(*final.Changes) != 2 || !strings.Contains((*final.Changes)[0].Diff, "+new") || !final.ChangesIncomplete {
		t.Fatalf("unexpected progress or result: %+v, %+v", update, final)
	}
}

func TestEditAndFailedMCPTool(t *testing.T) {
	t.Parallel()
	var events []*agentrun.Event
	conn := &claudeConn{
		adapter: &Adapter{ids: idgen.UUIDv7{}}, logger: slog.New(slog.DiscardHandler),
		emit: func(ev *agentrun.Event) { events = append(events, ev) }, turn: newClaudeTurn(),
	}
	conn.dispatch([]byte(`{"type":"assistant","message":{"content":[{"type":"tool_use","id":"edit","name":"Edit","input":{"file_path":"a"}},{"type":"tool_use","id":"mcp","name":"mcp__docs__get","input":{"pageID":2}}]}}`))
	conn.dispatch([]byte(`{"type":"user","message":{"content":[{"type":"tool_result","tool_use_id":"edit","content":"edited"}]},"tool_use_result":{"filePath":"a","structuredPatch":[{"oldStart":1,"oldLines":1,"newStart":1,"newLines":1,"lines":["-old","+new"]}]}}`))
	conn.dispatch([]byte(`{"type":"user","message":{"content":[{"type":"tool_result","tool_use_id":"mcp","is_error":true,"content":[{"type":"text","text":"failure"},{"type":"image","source":{"media_type":"image/png","data":"invalid!"}}]}]},"tool_use_result":{"providerKey":42}}`))
	if len(events) != 4 {
		t.Fatalf("got %d events, want 4", len(events))
	}
	assertClaudeItemKeys(t, events[0].Item, "item_id kind status changes")
	assertClaudeItemKeys(t, events[1].Item, "item_id kind status tool server input")
	edit, failure := events[2].Item, events[3].Item
	assertClaudeItemKeys(t, edit, "item_id kind status changes")
	assertClaudeItemKeys(t, failure, "item_id kind status tool server input output result")
	if failure.Status != agentrun.ItemFailed || failure.Tool != "get" || failure.Server != "docs" || failure.Output != "failure" {
		t.Fatalf("unexpected tool failure: %+v", failure)
	}
}

func TestClaudeTextAndReasoningDeltas(t *testing.T) {
	t.Parallel()
	for _, block := range []string{"text", "thinking"} {
		t.Run(block, func(t *testing.T) {
			t.Parallel()
			var events []*agentrun.Event
			conn := &claudeConn{
				adapter: &Adapter{ids: idgen.UUIDv7{}}, logger: slog.New(slog.DiscardHandler),
				emit: func(ev *agentrun.Event) { events = append(events, ev) }, turn: newClaudeTurn(),
			}
			conn.onStreamEvent("native", json.RawMessage(`{"type":"content_block_start","index":0,"content_block":{"type":"`+block+`"}}`))
			conn.onStreamEvent("native", json.RawMessage(`{"type":"content_block_delta","index":0,"delta":{"`+block+`":"hello"}}`))
			conn.onStreamEvent("native", json.RawMessage(`{"type":"content_block_stop","index":0}`))
			if len(events) != 3 || events[1].Delta.Field != agentrun.DeltaText || *events[2].Item.Text != "hello" {
				t.Fatalf("unexpected stream events: %+v", events)
			}
			assertClaudeItemKeys(t, events[0].Item, "item_id kind status text")
			assertClaudeItemKeys(t, events[2].Item, "item_id kind status text")
		})
	}
}

func assertClaudeItemKeys(t *testing.T, item *agentrun.Item, keys string) {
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
