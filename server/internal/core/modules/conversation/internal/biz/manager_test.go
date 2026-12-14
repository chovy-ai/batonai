package biz

import (
	"strings"
	"testing"

	"github.com/chovy-ai/batonai/server/internal/core/modules/conversation/contract"
)

func TestUTF16LenMatchesJS(t *testing.T) {
	t.Parallel()
	// ASCII = 1 each, CJK = 1 each, emoji surrogate pair = 2 UTF-16 code units.
	if got := utf16Len("hi你好🚀"); got != 6 {
		t.Fatalf("utf16Len = %d, want 6", got)
	}
}

func TestChooseNativeAndHandoff(t *testing.T) {
	t.Parallel()
	initial := ChooseNative(nil, "claude", "")
	if initial.Keep || initial.Retire || initial.Reason != contract.NativeReasonInitial || initial.Handoff {
		t.Fatalf("unexpected initial choice: %+v", initial)
	}

	active := &NativeRecord{ID: "n1", Provider: "claude", Status: contract.NativeStatusActive, NativeRef: "ref-1"}
	keep := ChooseNative(active, "claude", "")
	if !keep.Keep || keep.Retire {
		t.Fatalf("expected keep, got %+v", keep)
	}

	switched := ChooseNative(active, "codex", "")
	if switched.Keep || !switched.Retire || switched.Reason != contract.NativeReasonConfigChange || !switched.Handoff {
		t.Fatalf("expected config_change handoff, got %+v", switched)
	}

	if !StaleAfterRestart(&NativeRecord{Status: contract.NativeStatusPending}) {
		t.Fatal("pending without native_ref must be stale after restart")
	}
	if StaleAfterRestart(active) {
		t.Fatal("active with native_ref must not be stale")
	}
	if !LostOn(contract.CodeResumeRejected) {
		t.Fatal("202001 must trigger LostOn")
	}

	handoff := BuildHandoffContext([]HistoryLine{
		{Seq: 1, Role: "user", Text: "fix bug"},
		{Seq: 2, Role: "assistant", Text: "fixed it"},
	})
	if !strings.Contains(handoff, "fix bug") || !strings.Contains(handoff, "fixed it") {
		t.Fatalf("handoff missing history: %s", handoff)
	}
}

func TestSplitEventSegments(t *testing.T) {
	t.Parallel()
	segs := splitEventSegments(1, []contract.ExecutionEvent{
		{Type: "turn.started"},
		{Type: "item.started"},
		{Type: "item.delta"},
		{Type: "item.delta"},
		{Type: "item.updated"},
		{Type: "item.completed"},
		{Type: "turn.completed"},
	})
	if len(segs) != 3 {
		t.Fatalf("len(segs) = %d, want 3", len(segs))
	}
	if segs[0].progress || segs[0].firstSeq != 1 || len(segs[0].events) != 2 {
		t.Fatalf("seg 0 = %+v", segs[0])
	}
	if !segs[1].progress || segs[1].firstSeq != 3 || len(segs[1].events) != 3 {
		t.Fatalf("seg 1 = %+v", segs[1])
	}
	if segs[2].progress || segs[2].firstSeq != 6 || len(segs[2].events) != 2 {
		t.Fatalf("seg 2 = %+v", segs[2])
	}
}
