package list

import (
	"errors"
	"math"
	"testing"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	"github.com/chovy-ai/batonai/shared/errs"
)

func TestSegments(t *testing.T) {
	t.Parallel()
	for name, want := range map[string]Segment{
		contract.SegmentPinned:   {Pinned: true},
		contract.SegmentRecent:   {},
		contract.SegmentArchived: {Archived: true},
	} {
		got, err := SegmentOf(name)
		if err != nil || got != want {
			t.Fatalf("SegmentOf(%q) = %+v, %v", name, got, err)
		}
		if SegmentFor(got.Archived, got.Pinned) != name {
			t.Fatalf("SegmentFor(%+v) != %q", got, name)
		}
	}
	if _, err := SegmentOf(""); !errors.Is(err, errs.ErrInvalidArgument) {
		t.Fatalf("empty segment error = %v", err)
	}
	if SegmentFor(true, true) != contract.SegmentArchived {
		t.Fatal("archived wins over pinned")
	}
}

func TestLimit(t *testing.T) {
	t.Parallel()
	for in, want := range map[int32]int32{0: 50, 1: 1, 200: 200, 201: 200} {
		if got, err := Limit(in); err != nil || got != want {
			t.Fatalf("Limit(%d) = %d, %v", in, got, err)
		}
	}
	if _, err := Limit(-1); !errors.Is(err, errs.ErrInvalidArgument) {
		t.Fatalf("negative limit error = %v", err)
	}
}

func TestCursor(t *testing.T) {
	t.Parallel()
	first, err := Decode(contract.SegmentRecent, "")
	if err != nil || first != (Cursor{SentAt: math.MaxInt64}) {
		t.Fatalf("first page = %+v, %v", first, err)
	}
	c := Cursor{SentAt: 1700000000123, ID: "id|with|bars"}
	text := Encode(contract.SegmentPinned, c)
	got, err := Decode(contract.SegmentPinned, text)
	if err != nil || got != c {
		t.Fatalf("round trip = %+v, %v", got, err)
	}
	for _, bad := range []struct{ scope, text string }{
		{contract.SegmentRecent, text},
		{ScopeSearch, text},
		{contract.SegmentPinned, "!!"},
		{contract.SegmentPinned, Encode(contract.SegmentPinned, Cursor{SentAt: 1})},
	} {
		if _, err := Decode(bad.scope, bad.text); !errors.Is(err, errs.ErrInvalidArgument) {
			t.Fatalf("Decode(%q, %q) error = %v", bad.scope, bad.text, err)
		}
	}
}

func TestPage(t *testing.T) {
	t.Parallel()
	key := func(c *Cursor) Cursor { return *c }
	rows := []Cursor{{3, "c"}, {2, "b"}, {1, "a"}}
	kept, next := Page(rows, 2, ScopeSearch, key)
	if len(kept) != 2 || next == "" {
		t.Fatalf("page = %v, %q", kept, next)
	}
	if after, err := Decode(ScopeSearch, next); err != nil || after != (Cursor{2, "b"}) {
		t.Fatalf("next = %+v, %v", after, err)
	}
	if kept, next := Page(rows, 3, ScopeSearch, key); len(kept) != 3 || next != "" {
		t.Fatalf("last page = %v, %q", kept, next)
	}
}
