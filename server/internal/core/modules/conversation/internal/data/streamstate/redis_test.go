package streamstate

import (
	"encoding/json"
	"testing"

	"github.com/chovy-ai/batonai/server/internal/core/modules/conversation/internal/biz"
)

func TestMemoryStoreProgressUTF16AndKeepStreamed(t *testing.T) {
	t.Parallel()
	st := NewMemory()
	ctx := t.Context()

	// Append two deltas including a surrogate-pair emoji ("🚀" = 2 UTF-16 code units).
	res, err := st.ApplyProgressSegment(ctx, "c1", "inst-1", 0, []biz.ProgressApplyInput{
		{Seq: 1, EventType: "item.delta", ItemID: "i1", Field: "text", Delta: "hi🚀", DeltaUTF16: 4},
		{Seq: 2, EventType: "item.delta", ItemID: "i1", Field: "text", Delta: "!", DeltaUTF16: 1},
		// item.updated with empty text must keep accumulated streamed text (keepStreamed).
		{Seq: 3, EventType: "item.updated", ItemID: "i1", ItemJSON: `{"id":"i1","kind":"assistant_text","status":"in_progress"}`, HasText: false},
	})
	if err != nil {
		t.Fatalf("ApplyProgressSegment: %v", err)
	}
	if res.Rejected || res.AckedSeq != 3 || len(res.Pushes) != 3 {
		t.Fatalf("unexpected result: %+v", res)
	}
	if res.Pushes[0].Offset != 0 || res.Pushes[1].Offset != 4 {
		t.Fatalf("utf16 offsets = (%d, %d), want (0, 4)", res.Pushes[0].Offset, res.Pushes[1].Offset)
	}
	var replaced map[string]any
	if err := json.Unmarshal([]byte(res.Pushes[2].ItemJSON), &replaced); err != nil {
		t.Fatalf("decode replace push: %v", err)
	}
	if replaced["text"] != "hi🚀!" {
		t.Fatalf("keepStreamed failed: replaced text = %v, want hi🚀!", replaced["text"])
	}

	// Duplicate seq <= 3 must be skipped idempotently.
	dup, err := st.ApplyProgressSegment(ctx, "c1", "inst-1", 0, []biz.ProgressApplyInput{
		{Seq: 2, EventType: "item.delta", ItemID: "i1", Field: "text", Delta: "dup", DeltaUTF16: 3},
		{Seq: 3, EventType: "item.delta", ItemID: "i1", Field: "text", Delta: "dup", DeltaUTF16: 3},
	})
	if err != nil || dup.Rejected || dup.AckedSeq != 3 || len(dup.Pushes) != 0 {
		t.Fatalf("duplicate segment not skipped cleanly: %+v, err=%v", dup, err)
	}

	// Gap (seq 5 when acked is 3) must be rejected without advancing cursor.
	gap, err := st.ApplyProgressSegment(ctx, "c1", "inst-1", 0, []biz.ProgressApplyInput{
		{Seq: 5, EventType: "item.delta", ItemID: "i1", Field: "text", Delta: "gap", DeltaUTF16: 3},
	})
	if err != nil || !gap.Rejected || gap.AckedSeq != 3 {
		t.Fatalf("expected gap rejection at 3, got %+v err=%v", gap, err)
	}

	// AdvanceCursorFloor moves the cursor forward cleanly (eviction floor).
	if err := st.AdvanceCursorFloor(ctx, "c1", "inst-1", 10); err != nil {
		t.Fatalf("AdvanceCursorFloor: %v", err)
	}
	got, err := st.GetAckedSeq(ctx, "c1", "inst-1")
	if err != nil || got != 10 {
		t.Fatalf("GetAckedSeq = %d err=%v, want 10", got, err)
	}
}
