package queue

import (
	"context"
	"encoding/json"
	"testing"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/conversation"
)

func TestOnEventsPublishesDelegationEventsAndRecoversSessions(t *testing.T) {
	t.Parallel()
	q, mgr, convRepo, rt, _ := newTestQueue()
	var observed []contract.Event
	mgr.ObserveEvents(func(_ context.Context, _, _ string, events []contract.Event) { observed = append(observed, events...) })
	conv, err := mgr.CreateConversation(t.Context(), &contract.CreateInput{Provider: contract.ProviderCodex, Cwd: "/repo"})
	if err != nil {
		t.Fatal(err)
	}

	msgPayload, err := json.Marshal(contract.Message{Text: "assistant reply"})
	if err != nil {
		t.Fatal(err)
	}
	delegPayload := json.RawMessage(`{"kind":"delegation","status":"completed","owner":{"kind":"agentconversation","id":"child-1"}}`)
	if err := q.OnEvents(t.Context(), conv.ID, []contract.Event{
		{Seq: 1, Type: contract.EventMessageCreated, Payload: msgPayload},
		{Seq: 2, Type: string(contract.EventItemCompleted), Payload: delegPayload},
	}); err != nil {
		t.Fatalf("OnEvents: %v", err)
	}
	if convRepo.rows[conv.ID].LastMessagePreview != "assistant reply" {
		t.Fatalf("LastMessagePreview = %q", convRepo.rows[conv.ID].LastMessagePreview)
	}
	if len(observed) != 2 {
		t.Fatalf("observed events=%d, want 2", len(observed))
	}

	// RecoverAll recovers listed sessions and leaves delegation recovery to its own module.
	row := convRepo.rows[conv.ID]
	rt.recoverableList = []conversation.RuntimeSession{{ID: row.SessionID, OwnerID: conv.ID}}
	if err := q.RecoverAll(t.Context()); err != nil {
		t.Fatalf("RecoverAll: %v", err)
	}
	if len(rt.recovered) != 1 || rt.recovered[0] != row.SessionID {
		t.Fatalf("recovered = %v, want [%s]", rt.recovered, row.SessionID)
	}
}

// A held priority input opens no turn. Completion still reaches the title scheduler;
// its latest-row eligibility check owns archived and manual-title exclusions.
func TestCompletedTurnSchedulesTitleUnlessSameBatchOpensTurn(t *testing.T) {
	t.Parallel()
	for _, opened := range []bool{false, true} {
		u := &conversation.ChangeUnit{Row: conversation.Record{Archived: true, TitleState: conversation.TitleInitial}}
		events := []contract.Event{{Seq: 9, Type: string(contract.EventTurnCompleted), Payload: json.RawMessage(`{"turn_id":"finished","status":"completed"}`)}}
		if opened {
			events = append(events, contract.Event{Type: string(contract.EventTurnStarted), Payload: json.RawMessage(`{"turn_id":"next"}`)})
		}
		q := &SubmissionQueue{}
		if err := q.ApplyEvents(u, events); err != nil {
			t.Fatal(err)
		}
		if u.GenerateTitle == opened || u.Row.CompletedTurnID != "finished" || u.Row.CompletionSeq != 9 {
			t.Fatalf("opened=%v generate=%v completion=%s/%d", opened, u.GenerateTitle, u.Row.CompletedTurnID, u.Row.CompletionSeq)
		}
	}
}
