//go:build legacy && dev

// Disabled in step 1 of the business-layer rewrite (docs/business-layer-design.md §10, B13): the
// modules it exercises were removed. The step that rebuilds them rewrites it and drops the tag.

package main

import (
	"errors"
	"slices"
	"testing"

	agent "github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	biz "github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
)

func TestDevBuildConversationSendNowTargetsTheObservedTurnAndPreservesPause(t *testing.T) {
	t.Parallel()
	f := newConversationFixture(t, interactionScenario)
	id := f.create(t)
	client := f.subscribe(t, id)
	first := f.submit(t, id, `{"text":"first"}`)
	_ = f.wait(t, id, client, func(value *biz.Snapshot) bool { return value.Conversation.PendingInteractionCount == 2 })
	older := f.submit(t, id, `{"text":"remain queued"}`)
	selected := f.submit(t, id, `{"text":"queued","model":"fixture","reasoning_effort":"high","service_tier":"fast"}`)
	paused, err := f.service.UpdateQueue(f.ctx, id, &biz.QueueAction{Type: biz.QueuePause, Revision: selected.Queue.Revision})
	if err != nil || !paused.Paused {
		t.Fatalf("hold original queue: %+v, %v", paused, err)
	}
	action := &biz.QueueAction{
		Type: biz.QueueSendNow, Revision: paused.Revision, SubmissionID: selected.Submission.ID, ExpectedTurnID: "a previous turn",
	}
	if _, err := f.service.UpdateQueue(f.ctx, id, action); !errors.Is(err, agent.ErrNoRunningTurn) {
		t.Fatalf("accepted a stale interrupt: %v", err)
	}
	action.ExpectedTurnID = first.Turn.ID
	if _, err := f.service.UpdateQueue(f.ctx, id, action); err != nil {
		t.Fatal(err)
	}
	ended := f.wait(t, id, client, func(value *biz.Snapshot) bool {
		return len(value.Turns.Turns) == 2 && value.Turns.Turns[1].Turn.Status == agent.TurnCompleted
	})
	if ended.Turns.Turns[0].Turn.Status != agent.TurnInterrupted ||
		ended.Turns.Turns[1].Messages[0].SubmissionID != selected.Submission.ID {
		t.Fatalf("handoff took the wrong turn or submission: %+v", ended.Turns.Turns)
	}
	queue := ended.Queue.Queue
	if !queue.Paused || queue.PrioritySubmissionID != "" || !slices.Equal(queue.SubmissionIDs, []string{older.Submission.ID}) {
		t.Fatalf("previously held queue drained: %+v", queue)
	}
}
