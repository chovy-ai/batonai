package session

import (
	"strings"
	"testing"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
)

func TestPreview(t *testing.T) {
	t.Parallel()
	for _, tc := range []struct {
		text  string
		limit int
		want  string
	}{
		{"  hello \n\t world  ", 60, "hello world"},
		{"abcdef", 3, "abc"},
		{"你好世界", 2, "你好"},
		{"abc", 0, ""},
	} {
		if got := Preview(tc.text, tc.limit); got != tc.want {
			t.Errorf("Preview(%q, %d) = %q, want %q", tc.text, tc.limit, got, tc.want)
		}
	}
}

func TestInitialTitle(t *testing.T) {
	t.Parallel()
	long := strings.Repeat("字", 70)
	title, ok := InitialTitle("", contract.TitleNone, long)
	if !ok || title != strings.Repeat("字", InitialTitleRunes) {
		t.Fatalf("InitialTitle = %q, %v", title, ok)
	}
	if _, ok := InitialTitle("", contract.TitleManual, "x"); ok {
		t.Fatal("manual state must keep its title")
	}
	if _, ok := InitialTitle("child", contract.TitleNone, "x"); ok {
		t.Fatal("an existing title must be kept")
	}
}

func TestTitleEligible(t *testing.T) {
	t.Parallel()
	base := TitleCheck{TitleState: contract.TitleInitial}
	if !TitleEligible(base) {
		t.Fatal("initial idle session is eligible")
	}
	for name, check := range map[string]TitleCheck{
		"manual":   {TitleState: contract.TitleManual},
		"archived": {TitleState: contract.TitleInitial, Archived: true},
		"running":  {TitleState: contract.TitleInitial, Running: true},
		"queued":   {TitleState: contract.TitleInitial, Queued: 1},
	} {
		if TitleEligible(check) {
			t.Errorf("%s must not be eligible", name)
		}
	}
	if !TitleEligible(TitleCheck{TitleState: contract.TitleInitial, Queued: 2, Paused: true}) {
		t.Fatal("a paused queue does not block the title")
	}
}

func TestGeneratedTitle(t *testing.T) {
	t.Parallel()
	if state, title := GeneratedTitle("first", ""); state != contract.TitleFailed || title != "first" {
		t.Fatalf("empty = %q, %q", state, title)
	}
	if state, title := GeneratedTitle("first", "Better"); state != contract.TitleGenerated || title != "Better" {
		t.Fatalf("generated = %q, %q", state, title)
	}
}
