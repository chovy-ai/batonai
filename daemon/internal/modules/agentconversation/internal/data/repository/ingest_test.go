package repository

import (
	"encoding/json"
	"errors"
	"slices"
	"strings"
	"testing"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/conversation"
	db "github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/data/persistence"
)

func (h *harness) item(sessionID, itemID string) agentrun.Item {
	h.t.Helper()
	row, err := h.q().GetItem(h.t.Context(), db.GetItemParams{SessionID: sessionID, ItemID: itemID})
	if err != nil {
		h.t.Fatal(err)
	}
	var out agentrun.Item
	if err := json.Unmarshal([]byte(row.Payload), &out); err != nil {
		h.t.Fatal(err)
	}
	return out
}

func (h *harness) deltaPushes() int {
	n := 0
	for _, p := range h.hub.all() {
		data, err := json.Marshal(p.payload)
		if err != nil {
			h.t.Fatal(err)
		}
		var push struct {
			Type string `json:"type"`
		}
		if err := json.Unmarshal(data, &push); err != nil {
			h.t.Fatal(err)
		}
		if push.Type == contract.EventItemDelta {
			n++
		}
	}
	return n
}

func TestImagesStoredBeforeTransaction(t *testing.T) {
	t.Parallel()
	h := newHarness(t, 10)
	id := h.mainSession()
	h.start(id, "draw")
	h.mustEmit(id, &agentrun.Event{Type: agentrun.EventItemCompleted, Item: &agentrun.Item{
		ID: "img-1", Kind: agentrun.ItemImage, Status: agentrun.ItemCompleted, MimeType: "image/png", ImageData: []byte{1, 2, 3},
	}})
	if !slices.Equal(h.files.putInTx, []bool{false}) {
		t.Fatalf("image stored inside a write transaction: %v", h.files.putInTx)
	}
	stored := h.item(id, "img-1")
	if stored.FileID != "stored-img-1" || !h.files.isRetained(id, "stored-img-1") {
		t.Fatalf("image item = %+v", stored)
	}
}

func TestDeltasCoalesceAndFlush(t *testing.T) {
	t.Parallel()
	h := newHarness(t, 10)
	id := h.mainSession()
	h.start(id, "talk")
	h.mustEmit(id, &agentrun.Event{Type: agentrun.EventItemStarted, Item: &agentrun.Item{
		ID: "a1", Kind: agentrun.ItemAssistantText, Status: agentrun.ItemInProgress, Text: new(""),
	}})
	before := len(h.eventTypes(id))
	for _, text := range []string{"Hel", "lo"} {
		h.mustEmit(id, &agentrun.Event{Type: agentrun.EventItemDelta, Delta: &agentrun.Delta{ID: "a1", Field: agentrun.DeltaText, Text: text}})
	}
	if h.deltaPushes() != 2 || len(h.eventTypes(id)) != before {
		t.Fatalf("deltas: %d live pushes, events %v", h.deltaPushes(), h.eventTypes(id))
	}
	h.clock.Advance(conversation.FlushDelay)
	h.drain()
	if got := h.item(id, "a1"); got.Text == nil || *got.Text != "Hello" {
		t.Fatalf("flushed item = %+v", got)
	}
	if got := h.eventTypes(id); len(got) != before+1 || got[before] != contract.EventItemUpdated {
		t.Fatalf("events after flush = %v", got)
	}
	h.mustEmit(id, &agentrun.Event{Type: agentrun.EventItemDelta, Delta: &agentrun.Delta{ID: "a1", Field: agentrun.DeltaText, Text: "!"}})
	h.mustEmit(id, &agentrun.Event{Type: agentrun.EventItemCompleted, Item: &agentrun.Item{
		ID: "a1", Kind: agentrun.ItemAssistantText, Status: agentrun.ItemCompleted, Text: new("Hello!"),
	}})
	if got := h.item(id, "a1"); got.Text == nil || *got.Text != "Hello!" || got.Status != agentrun.ItemCompleted {
		t.Fatalf("completed item = %+v", got)
	}
	if got := h.eventTypes(id); !slices.Equal(got[before:], []string{contract.EventItemUpdated, contract.EventItemUpdated, contract.EventItemCompleted}) {
		t.Fatalf("pending delta not flushed before completion: %v", got[before:])
	}
	h.clock.Advance(conversation.FlushDelay)
	h.drain()
	if got := h.eventTypes(id); got[len(got)-1] != contract.EventItemCompleted {
		t.Fatalf("a flush ran after completion: %v", got)
	}
}

func TestSessionFailureRecoversWithHandoff(t *testing.T) {
	t.Parallel()
	h := newHarness(t, 10)
	id := h.mainSession()
	first := h.start(id, "remember the plan")
	h.mustEmit(id, &agentrun.Event{Type: agentrun.EventSessionUpdated, NativeRef: "ref-1"})
	h.mustEmit(id, &agentrun.Event{Type: agentrun.EventItemCompleted, Item: &agentrun.Item{
		ID: "a1", Kind: agentrun.ItemAssistantText, Status: agentrun.ItemCompleted, Text: new("plan noted"),
	}})
	h.mustEmit(id, completed(agentrun.TurnCompleted))
	h.drain()
	second := h.start(id, "continue")
	lost := h.session(id).ActiveNativeSessionID.String
	err := h.emit(id, &agentrun.Event{Type: agentrun.EventSessionFailed, Failure: &agentrun.FailureError{Reason: agentrun.FailureResumeRejected, Err: errors.New("gone")}})
	if err != nil {
		t.Fatal(err)
	}
	h.drain()
	if got := h.turn(id, second); got.Status != string(contract.TurnFailed) || got.ErrorCode.Int64 != int64(agentrun.ErrResumeRejected.Code()) {
		t.Fatalf("failed turn = %+v", got)
	}
	if native, err := h.q().GetNativeSession(t.Context(), lost); err != nil || native.Status != contract.NativeRetired {
		t.Fatalf("lost native session = %+v, %v", native, err)
	}
	if _, ok := h.runtime.Handle(lost); ok {
		t.Fatal("the failed handle is still open")
	}
	if err := h.engine.ResumeQueue(t.Context(), id); err != nil {
		t.Fatal(err)
	}
	third := h.start(id, "again")
	native, err := h.q().GetNativeSession(t.Context(), h.session(id).ActiveNativeSessionID.String)
	if err != nil || native.ID == lost || native.Reason != contract.NativeReasonRecovery {
		t.Fatalf("recovery native session = %+v, %v", native, err)
	}
	sent := h.agents.lastSend().in.Text
	if sent == "again" || !containsAll(sent, "remember the plan", "plan noted", "again") {
		t.Fatalf("recovery text = %q", sent)
	}
	if first == third {
		t.Fatal("turn IDs repeated")
	}
}

func TestCallbackFailureFailsTurn(t *testing.T) {
	t.Parallel()
	h := newHarness(t, 10)
	id := h.mainSession()
	running := h.start(id, "run")
	if err := h.emit(id, &agentrun.Event{Type: agentrun.EventItemCompleted}); err == nil {
		t.Fatal("an item event without an item was accepted")
	}
	if got := h.turn(id, running); got.Status != string(contract.TurnFailed) {
		t.Fatalf("turn after a callback failure = %+v", got)
	}
	if _, ok := h.runtime.Handle(h.session(id).ActiveNativeSessionID.String); ok {
		t.Fatal("the handle survived a callback failure")
	}
}

func containsAll(s string, parts ...string) bool {
	for _, p := range parts {
		if !strings.Contains(s, p) {
			return false
		}
	}
	return true
}
