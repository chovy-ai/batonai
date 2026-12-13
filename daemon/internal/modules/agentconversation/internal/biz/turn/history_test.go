package turn

import (
	"strings"
	"testing"
)

func TestBuildHistory(t *testing.T) {
	t.Parallel()
	lines := []Line{}
	for i := range 22 {
		role := RoleUser
		if i%2 == 1 {
			role = RoleAssistant
		}
		lines = append(lines, Line{Seq: int64(22 - i), Role: role, Text: string(rune('a' + i))})
	}
	got := BuildHistory(lines)
	if !got.Omitted || len(got.Messages) != HistoryMessageLimit {
		t.Fatalf("history = %d messages, omitted=%v", len(got.Messages), got.Omitted)
	}
	// Seq 3 (text "t") is the oldest kept; seq 22 (text "a") is the newest.
	if got.Messages[0].Text != "t" || got.Messages[len(got.Messages)-1].Text != "a" {
		t.Fatalf("order = %q ... %q", got.Messages[0].Text, got.Messages[len(got.Messages)-1].Text)
	}
	long := BuildHistory([]Line{{Seq: 1, Role: RoleUser, Text: "x" + strings.Repeat("界", HistoryTextLimit)}})
	if long.Omitted || !long.Messages[0].Truncated || long.Messages[0].Text != strings.Repeat("界", HistoryTextLimit) {
		t.Fatalf("truncation = %+v", long.Messages[0].Truncated)
	}
	if empty := BuildHistory(nil); empty.Messages == nil || empty.Omitted {
		t.Fatalf("empty = %+v", empty)
	}
}

func TestReferencePrefix(t *testing.T) {
	t.Parallel()
	if got := ReferenceTargets([]string{"a", "b", "a"}); len(got) != 2 || got[0] != "a" || got[1] != "b" {
		t.Fatalf("targets = %v", got)
	}
	if prefix, err := ReferencePrefix(nil); err != nil || prefix != "" {
		t.Fatalf("empty prefix = %q, %v", prefix, err)
	}
	history := BuildHistory([]Line{{Seq: 1, Role: RoleUser, Text: "hello"}})
	prefix, err := ReferencePrefix([]Referenced{{SessionID: "a", Title: "A", History: &history}, {SessionID: "gone", Unavailable: true}})
	if err != nil {
		t.Fatal(err)
	}
	want := `[{"session_id":"a","title":"A","history":{"messages":[{"role":"user","text":"hello"}]}},{"session_id":"gone","unavailable":true}]`
	if !strings.Contains(prefix, want) || !strings.HasSuffix(prefix, "\n\nCurrent user request:\n") {
		t.Fatalf("prefix = %q", prefix)
	}
}

func TestHandoffContext(t *testing.T) {
	t.Parallel()
	if text, err := HandoffContext(&History{}); err != nil || text != "" {
		t.Fatalf("empty handoff = %q, %v", text, err)
	}
	history := BuildHistory([]Line{{Seq: 1, Role: RoleUser, Text: "hi"}, {Seq: 2, Role: RoleAssistant, Text: "hello"}})
	text, err := HandoffContext(&history)
	if err != nil || !strings.Contains(text, `{"role":"assistant","text":"hello"}`) {
		t.Fatalf("handoff = %q, %v", text, err)
	}
}
