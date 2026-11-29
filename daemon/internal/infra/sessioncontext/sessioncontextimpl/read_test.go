package sessioncontextimpl

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"strings"
	"testing"
	"unicode/utf8"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/infra/sessioncontext"
)

type readFixture struct {
	agentrun.Service
	content agentrun.TurnContent
	pages   []agentrun.EventPage
	failure error
}

func (f *readFixture) ReadTurn(context.Context, string, string) (agentrun.TurnContent, error) {
	return f.content, f.failure
}

func (f *readFixture) ListEvents(context.Context, string, int64, int32) (agentrun.EventPage, error) {
	if len(f.pages) == 0 {
		return agentrun.EventPage{}, f.failure
	}
	page := f.pages[0]
	f.pages = f.pages[1:]
	return page, nil
}

func TestReadResultSelectsLastNonemptyAssistant(t *testing.T) {
	t.Parallel()
	fixture := &readFixture{content: agentrun.TurnContent{Turn: agentrun.Turn{Status: agentrun.TurnCompleted}, Messages: []agentrun.Message{
		{Role: agentrun.RoleAssistant, Text: "first"}, {Role: agentrun.RoleAssistant, Text: "final"}, {Role: agentrun.RoleUser, Text: "user intervention"}, {Role: agentrun.RoleAssistant, Text: "  "},
	}}}
	service := &Service{sessions: fixture}
	result, err := service.ReadResult(t.Context(), "session", "turn")
	if err != nil || result.Text != "final" || result.Status != agentrun.TurnCompleted {
		t.Fatalf("result=%+v %v", result, err)
	}
	fixture.failure = sql.ErrNoRows
	if _, err := service.ReadResult(t.Context(), "session", "missing"); !errors.Is(err, sessioncontext.ErrTurnNotFound) {
		t.Fatalf("missing=%v", err)
	}
}

func TestStepsKeepOrderAndLatestState(t *testing.T) {
	t.Parallel()
	fixture := &readFixture{content: agentrun.TurnContent{Events: []agentrun.SessionEvent{
		itemEvent(t, 1, &agentrun.Item{ID: "command", Kind: agentrun.ItemCommand, Status: agentrun.ItemInProgress, Command: "go test"}),
		itemEvent(t, 2, &agentrun.Item{ID: "nested", ParentItemID: "command", Kind: agentrun.ItemToolCall}),
		itemEvent(t, 3, &agentrun.Item{ID: "tool", Kind: agentrun.ItemToolCall, Tool: "read"}),
		itemEvent(t, 4, &agentrun.Item{ID: "command", Kind: agentrun.ItemCommand, Status: agentrun.ItemCompleted, Command: "go test", Output: "success"}),
	}}}
	service := &Service{sessions: fixture}
	first, err := service.ListSteps(t.Context(), "session", "turn", "", 1)
	if err != nil || len(first.Steps) != 1 || first.Steps[0].Status != agentrun.ItemCompleted || first.NextAfter != "command" {
		t.Fatalf("first=%+v %v", first, err)
	}
	second, err := service.ListSteps(t.Context(), "session", "turn", first.NextAfter, 1)
	if err != nil || len(second.Steps) != 1 || second.Steps[0].ID != "tool" || second.NextAfter != "" {
		t.Fatalf("second=%+v %v", second, err)
	}
	if _, err := service.ListSteps(t.Context(), "session", "turn", "unknown", 1); !errors.Is(err, sessioncontext.ErrStepNotFound) {
		t.Fatalf("cursor=%v", err)
	}
	fixture.pages = []agentrun.EventPage{{Events: []agentrun.SessionEvent{{Seq: 1, ItemID: "other", TurnID: "turn"}}, LastSeq: 4}, {Events: []agentrun.SessionEvent{{Seq: 4, ItemID: "command", TurnID: "turn"}}, LastSeq: 4}}
	detail, err := service.ReadStep(t.Context(), "session", "command")
	if err != nil || detail.Output != "success" {
		t.Fatalf("detail=%+v %v", detail, err)
	}
}

func TestBoundedTextPreservesBothEndsAndUnicode(t *testing.T) {
	t.Parallel()
	text := "head" + strings.Repeat("测试", 10000) + "tail"
	got := bounded(text, sessioncontext.MaxDetailBytes)
	if len(got) > sessioncontext.MaxDetailBytes || !utf8.ValidString(got) || !strings.HasPrefix(got, "head") || !strings.HasSuffix(got, "tail") || !strings.Contains(got, "bytes omitted") {
		t.Fatalf("bad truncation length=%d", len(got))
	}
}

func TestReadRunningStepIncludesOutputDeltas(t *testing.T) {
	t.Parallel()
	fixture := &readFixture{content: agentrun.TurnContent{Events: []agentrun.SessionEvent{
		itemEvent(t, 1, &agentrun.Item{ID: "command", Kind: agentrun.ItemCommand, Status: agentrun.ItemInProgress, Output: "started\n"}),
		{Seq: 2, Type: string(agentrun.EventItemDelta), ItemID: "command", Payload: json.RawMessage(`{"field":"output","text":"progress\n"}`)},
	}}, pages: []agentrun.EventPage{{Events: []agentrun.SessionEvent{{Seq: 1, ItemID: "command", TurnID: "turn"}}, LastSeq: 2}}}
	service := &Service{sessions: fixture}
	detail, err := service.ReadStep(t.Context(), "session", "command")
	if err != nil || detail.Output != "started\nprogress\n" || detail.Status != agentrun.ItemInProgress {
		t.Fatalf("running step=%+v %v", detail, err)
	}
}

func itemEvent(t *testing.T, seq int64, item *agentrun.Item) agentrun.SessionEvent {
	t.Helper()
	data, err := json.Marshal(item)
	if err != nil {
		t.Fatal(err)
	}
	return agentrun.SessionEvent{Seq: seq, Type: string(agentrun.EventItemCompleted), ItemID: item.ID, Payload: data}
}
