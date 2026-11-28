package queue

import (
	"errors"
	"reflect"
	"testing"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
)

func TestReplacePreservesQueueSlotAndSubmissionReceipt(t *testing.T) {
	t.Parallel()
	q, mgr, _, repo, _, _ := newTestQueue()
	conv, err := mgr.CreateConversation(t.Context(), &contract.CreateInput{Provider: contract.ProviderCodex, Cwd: "/repo"})
	if err != nil {
		t.Fatal(err)
	}
	for _, text := range []string{`{"text":"running"}`, `{"text":"first waiting"}`} {
		if _, err := q.Submit(t.Context(), conv.ID, contract.SubmitInput{Item: text}); err != nil {
			t.Fatal(err)
		}
	}
	input := contract.SubmitInput{Item: `{"text":"second waiting"}`, RequestID: "original-request"}
	submitted, err := q.Submit(t.Context(), conv.ID, input)
	if err != nil {
		t.Fatal(err)
	}
	before := repo.rows[submitted.Submission.ID]
	updated, err := q.UpdateQueue(t.Context(), conv.ID, &contract.QueueAction{
		Type: contract.QueueReplace, SubmissionID: before.ID, Revision: submitted.Queue.Revision,
		Item: `{"text":"edited waiting","model":"chosen","reasoning_effort":"high","paths":[{"path":"/repo/a.go","kind":"file"}]}`,
	})
	if err != nil {
		t.Fatal(err)
	}
	if updated.Revision != submitted.Queue.Revision+1 || !reflect.DeepEqual(updated.SubmissionIDs, submitted.Queue.SubmissionIDs) {
		t.Fatalf("queue slot changed: before=%+v after=%+v", submitted.Queue, updated)
	}
	after := repo.rows[before.ID]
	item, err := DecodeUserItem(after.Item)
	if err != nil || item.Text != "edited waiting" || len(item.Paths) != 1 || string(item.Model) != `"chosen"` {
		t.Fatalf("replacement = %+v, %v", item, err)
	}
	after.Item = before.Item
	if after != before {
		t.Fatalf("edit changed identity or receipt: before=%+v after=%+v", before, after)
	}
	replay, err := q.Submit(t.Context(), conv.ID, input)
	if err != nil || replay.Submission.ID != before.ID || replay.Turn != nil || string(replay.Submission.Item) != repo.rows[before.ID].Item {
		t.Fatalf("original receipt replay = %+v, %v", replay, err)
	}
}

func TestReplaceRejectsStaleConsumedWakeAndInvalidInput(t *testing.T) {
	t.Parallel()
	for _, scenario := range []string{"stale", "consumed", "wake", "invalid", "archived", "handoff"} {
		t.Run(scenario, func(t *testing.T) {
			t.Parallel()
			q, mgr, conversations, submissions, _, _ := newTestQueue()
			conv, err := mgr.CreateConversation(t.Context(), &contract.CreateInput{Provider: contract.ProviderCodex, Cwd: "/repo"})
			if err != nil {
				t.Fatal(err)
			}
			if _, err := q.Submit(t.Context(), conv.ID, contract.SubmitInput{Item: `{"text":"running"}`}); err != nil {
				t.Fatal(err)
			}
			queued, err := q.Submit(t.Context(), conv.ID, contract.SubmitInput{Item: `{"text":"waiting"}`})
			if err != nil {
				t.Fatal(err)
			}
			action := contract.QueueAction{Type: contract.QueueReplace, SubmissionID: queued.Submission.ID, Revision: queued.Queue.Revision, Item: `{"text":"replacement"}`}
			row := submissions.rows[queued.Submission.ID]
			conversation := conversations.rows[conv.ID]
			want := error(contract.ErrInvalidItem)
			switch scenario {
			case "stale":
				action.Revision--
				want = contract.ErrQueueRevisionMismatch
			case "consumed":
				row.Status = contract.SubmissionAttached
				want = contract.ErrSubmissionNotQueued
			case "wake":
				row.Item = `{"text":"completed child","kind":"delegation","child_conversation_id":"child"}`
			case "invalid":
				action.Item = `{"text":""}`
			case "archived":
				conversation.Archived = true
				want = contract.ErrArchived
			case "handoff":
				conversation.QueuePriorityTarget = row.ID
				want = contract.ErrQueueTransition
			}
			submissions.rows[row.ID] = row
			conversations.rows[conv.ID] = conversation
			if _, err := q.UpdateQueue(t.Context(), conv.ID, &action); !errors.Is(err, want) {
				t.Fatalf("replace error = %v, want %v", err, want)
			}
			if submissions.rows[row.ID] != row || conversations.rows[conv.ID].QueueRevision != conversation.QueueRevision {
				t.Fatal("rejected edit changed the original queued node")
			}
		})
	}
}
