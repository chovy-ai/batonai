package session

import (
	"encoding/json"
	"errors"
	"testing"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	"github.com/chovy-ai/batonai/shared/errs"
)

func TestApplyPatchRename(t *testing.T) {
	t.Parallel()
	s := Summary{Main: true, Title: "same", TitleState: contract.TitleInitial}
	out, err := ApplyPatch(&s, contract.ConversationPatch{Title: new("same")})
	if err != nil || out.Event != nil || s.TitleState != contract.TitleManual {
		t.Fatalf("unchanged rename = %+v, %v, state %q", out, err, s.TitleState)
	}
	out, err = ApplyPatch(&s, contract.ConversationPatch{Title: new("new")})
	if err != nil || out.Event == nil || *out.Event.Title != "new" || s.Title != "new" {
		t.Fatalf("rename = %+v, %v", out, err)
	}
}

func TestApplyPatchArchiveClearsPin(t *testing.T) {
	t.Parallel()
	s := Summary{Main: true, Pinned: true}
	out, err := ApplyPatch(&s, contract.ConversationPatch{Archived: new(true)})
	if err != nil || !s.Archived || s.Pinned || out.Unarchived {
		t.Fatalf("archive = %+v, %v, row %+v", out, err, s)
	}
	if out.Event == nil || !*out.Event.Archived || *out.Event.Pinned {
		t.Fatalf("archive event = %+v", out.Event)
	}
	if _, err := ApplyPatch(&s, contract.ConversationPatch{Pinned: new(true)}); !errors.Is(err, errs.ErrInvalidArgument) {
		t.Fatalf("pin archived error = %v", err)
	}
	out, err = ApplyPatch(&s, contract.ConversationPatch{Archived: new(false), Pinned: new(true)})
	if err != nil || !out.Unarchived || !s.Pinned || s.Archived {
		t.Fatalf("unarchive and pin = %+v, %v, row %+v", out, err, s)
	}
	if out, err := ApplyPatch(&s, contract.ConversationPatch{Pinned: new(true)}); err != nil || out.Event != nil {
		t.Fatalf("unchanged pin emitted %+v", out.Event)
	}
}

func TestApplyPatchRejectsChild(t *testing.T) {
	t.Parallel()
	s := Summary{}
	if _, err := ApplyPatch(&s, contract.ConversationPatch{Title: new("x")}); !errors.Is(err, contract.ErrDelegationDeleteNotAllowed) {
		t.Fatalf("child patch error = %v", err)
	}
}

func completion(t *testing.T, seq int64, turnID string, status contract.TurnStatus) *CompletionEvent {
	t.Helper()
	payload, err := json.Marshal(contract.Turn{ID: turnID, Status: status})
	if err != nil {
		t.Fatal(err)
	}
	return &CompletionEvent{Seq: seq, TurnID: turnID, Type: contract.EventTurnCompleted, Payload: payload}
}

func TestMarkRead(t *testing.T) {
	t.Parallel()
	s := Summary{Main: true, CompletionSeq: 9, ReadCompletionSeq: 3}
	shown := contract.CompletionPosition{TurnID: "t2", Seq: 9}
	moved, err := MarkRead(&s, shown, completion(t, 9, "t2", contract.TurnCompleted))
	if err != nil || !moved || s.ReadCompletionSeq != 9 {
		t.Fatalf("MarkRead = %v, %v, read %d", moved, err, s.ReadCompletionSeq)
	}
	if moved, err := MarkRead(&s, contract.CompletionPosition{TurnID: "t1", Seq: 5}, completion(t, 5, "t1", contract.TurnCompleted)); err != nil || moved {
		t.Fatalf("older mark = %v, %v", moved, err)
	}
	for name, tc := range map[string]struct {
		shown contract.CompletionPosition
		event *CompletionEvent
	}{
		"future":      {contract.CompletionPosition{TurnID: "t3", Seq: 10}, completion(t, 10, "t3", contract.TurnCompleted)},
		"purged":      {shown, nil},
		"other turn":  {shown, completion(t, 9, "t1", contract.TurnCompleted)},
		"failed turn": {shown, completion(t, 9, "t2", contract.TurnFailed)},
		"no turn":     {contract.CompletionPosition{Seq: 9}, completion(t, 9, "", contract.TurnCompleted)},
	} {
		if _, err := MarkRead(&s, tc.shown, tc.event); !errors.Is(err, errs.ErrInvalidArgument) {
			t.Errorf("%s error = %v", name, err)
		}
	}
	current := Summary{Main: true, CompletedTurnID: "t2", CompletionSeq: 9, ReadCompletionSeq: 3}
	if moved, err := MarkRead(&current, shown, nil); err != nil || !moved || current.ReadCompletionSeq != 9 {
		t.Fatalf("mark of the session's purged completion = %v, %v", moved, err)
	}
	if _, err := MarkRead(&current, contract.CompletionPosition{TurnID: "t1", Seq: 9}, nil); !errors.Is(err, errs.ErrInvalidArgument) {
		t.Fatalf("mark of another turn at the completion seq = %v", err)
	}
	child := Summary{CompletionSeq: 9}
	if _, err := MarkRead(&child, shown, completion(t, 9, "t2", contract.TurnCompleted)); !errors.Is(err, contract.ErrDelegationDeleteNotAllowed) {
		t.Fatalf("child mark error = %v", err)
	}
}
