//go:build legacy && dev

// Disabled in step 1 of the business-layer rewrite (docs/business-layer-design.md §10, B13): the
// modules it exercises were removed. The step that rebuilds them rewrites it and drops the tag.

package main

import (
	"context"
	"encoding/json"
	"reflect"
	"testing"

	biz "github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
)

func TestDevBuildQueueReplacementRollsBackWithConversationAndKeepsItsSlot(t *testing.T) {
	t.Parallel()
	f := newConversationFixture(t, interactionScenario)
	id := f.create(t)
	if _, err := f.service.UpdateQueue(f.ctx, id, &biz.QueueAction{Type: biz.QueuePause}); err != nil {
		t.Fatal(err)
	}
	first := f.submit(t, id, `{"text":"first waiting"}`)
	second := f.submit(t, id, `{"text":"second waiting"}`)
	action := &biz.QueueAction{Type: biz.QueueReplace, SubmissionID: first.Submission.ID, Revision: second.Queue.Revision, Item: `{"text":"edited in the same slot"}`}
	execute := func(query string) error {
		return f.storage.InTx(f.ctx, func(ctx context.Context) error {
			_, err := f.storage.DB(ctx).ExecContext(ctx, query)
			return err
		})
	}
	if err := execute(`CREATE TRIGGER reject_conversation_save BEFORE UPDATE ON conversation BEGIN SELECT RAISE(ABORT, 'fixture storage failure'); END`); err != nil {
		t.Fatal(err)
	}
	if _, err := f.service.UpdateQueue(f.ctx, id, action); err == nil {
		t.Fatal("expected conversation persistence failure")
	}
	unchanged, err := f.service.GetQueue(f.ctx, id)
	if err != nil || !reflect.DeepEqual(unchanged.Queue, second.Queue) || string(unchanged.Submissions[0].Item) != string(first.Submission.Item) {
		t.Fatalf("transaction failed to restore original queue: %+v, %v", unchanged, err)
	}
	if err := execute(`DROP TRIGGER reject_conversation_save`); err != nil {
		t.Fatal(err)
	}
	updated, err := f.service.UpdateQueue(f.ctx, id, action)
	if err != nil || updated.Revision != second.Queue.Revision+1 || !reflect.DeepEqual(updated.SubmissionIDs, second.Queue.SubmissionIDs) {
		t.Fatalf("replacement moved queue slot: %+v, %v", updated, err)
	}
	stored, err := f.service.GetQueue(f.ctx, id)
	if err != nil || len(stored.Submissions) != 2 {
		t.Fatalf("read replaced queue: %+v, %v", stored, err)
	}
	var item biz.SubmitItem
	if err := json.Unmarshal(stored.Submissions[0].Item, &item); err != nil || item.Text != "edited in the same slot" {
		t.Fatalf("stored replacement: %+v, %v", item, err)
	}
	if stored.Submissions[0].ID != first.Submission.ID || !stored.Submissions[0].CreatedAt.Equal(first.Submission.CreatedAt) || stored.Submissions[0].Status != biz.SubmissionQueued {
		t.Fatalf("replacement changed node identity: %+v", stored.Submissions[0])
	}
}
