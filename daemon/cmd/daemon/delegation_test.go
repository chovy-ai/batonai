//go:build dev

package main

import (
	"encoding/json"
	"errors"
	"testing"

	agent "github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	biz "github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
)

// Every scripted session plays turn 0 first: it holds on an approval so the test decides when the
// parent and the child finish. Turn 1 is the parent's wake turn.
const delegationScenario = `{
  "version":1,
  "runtime":{"available":true,"version":"fixture"},
  "start":{"native_ref":"fixture"},
  "turns":[
    {"steps":[
      {"emit":"turn.started","turn_ref":"turn-1"},
      {"emit":"interaction.requested","interaction":{"id":"hold","kind":"approval","payload":{"tool":"Bash","input":{}}}},
      {"await_respond":"hold","approved":[{"emit":"item.completed","item":{"item_id":"reply","kind":"assistant_text","text":"result one"}}]},
      {"emit":"turn.completed","status":"completed"}
    ]},
    {"steps":[
      {"emit":"turn.started","turn_ref":"turn-2"},
      {"emit":"item.completed","item":{"item_id":"review","kind":"assistant_text","text":"reviewed"}},
      {"emit":"turn.completed","status":"completed"}
    ]}
  ]
}`

type delegationFixture struct {
	*conversationFixture
	parent string
	caller biz.DelegationCaller
}

// newDelegationFixture starts a parent whose first turn is running and holding on an approval.
func newDelegationFixture(t *testing.T) *delegationFixture {
	t.Helper()
	f := newConversationFixtureWithTurns(t, delegationScenario, 4)
	parent := f.create(t)
	f.submit(t, parent, `{"text":"parent task"}`)
	f.wait(t, parent, f.subscribe(t, parent), func(value *biz.Snapshot) bool { return value.Conversation.PendingInteractionCount == 1 })
	return &delegationFixture{
		conversationFixture: f, parent: parent,
		caller: biz.DelegationCaller{ConversationID: parent, Token: f.keys.Sign("delegation:" + parent)},
	}
}

func (f *delegationFixture) delegate(t *testing.T) string {
	t.Helper()
	value, err := f.service.CreateDelegation(f.ctx, f.caller, &biz.DelegationInput{Provider: agent.ProviderScripted, Task: "child task\nwith details"})
	if err != nil {
		t.Fatal(err)
	}
	if value.Title != "child task" || value.Status != agent.ItemInProgress {
		t.Fatalf("created delegation = %+v", value)
	}
	return value.ConversationID
}

func (f *delegationFixture) approve(t *testing.T, id string) {
	t.Helper()
	value := f.wait(t, id, f.subscribe(t, id), func(value *biz.Snapshot) bool { return value.Conversation.PendingInteractionCount == 1 })
	last := value.Turns.Turns[len(value.Turns.Turns)-1]
	if err := f.service.AnswerInteraction(f.ctx, id, last.Interactions[0].ID, agent.InteractionApproved, `{"scope":"once"}`); err != nil {
		t.Fatal(err)
	}
}

func TestDevBuildDelegationWakesParentWithResult(t *testing.T) {
	t.Parallel()
	f := newDelegationFixture(t)
	if _, err := f.service.CreateDelegation(f.ctx, biz.DelegationCaller{ConversationID: f.parent, Token: "forged"},
		&biz.DelegationInput{Provider: agent.ProviderScripted, Task: "x"}); !errors.Is(err, biz.ErrInvalidDelegationToken) {
		t.Fatalf("forged token: %v", err)
	}
	child := f.delegate(t)
	checkRunningDelegation(t, f, child)

	f.approve(t, f.parent) // the parent finishes its turn while the child still runs
	f.approve(t, child)    // the child asks for approval while the parent is idle
	woken := f.wait(t, f.parent, f.subscribe(t, f.parent), func(value *biz.Snapshot) bool {
		return len(value.Turns.Turns) == 2 && value.Turns.Turns[1].Turn.Status == agent.TurnCompleted
	})
	wake := woken.Turns.Turns[1].Messages[0]
	if wake.Kind != biz.KindDelegation || wake.Text != "子任务「child task」已完成" {
		t.Fatalf("wake message = %+v", wake)
	}
	if woken.Conversation.RunningDelegations != 0 || entryStatus(t, &woken) != agent.ItemCompleted {
		t.Fatalf("parent after wake: running=%d entry=%q", woken.Conversation.RunningDelegations, entryStatus(t, &woken))
	}
	read, err := f.service.ReadDelegation(f.ctx, f.caller, child)
	if err != nil || read.Status != agent.ItemCompleted || read.Result != "result one" {
		t.Fatalf("read delegation = %+v, %v", read, err)
	}
	if err := f.sessions.SettleDelegations(f.ctx); err != nil {
		t.Fatal(err)
	}
	again, err := f.service.GetConversation(f.ctx, f.parent, 10)
	if err != nil || len(again.Turns.Turns) != 2 || again.Conversation.QueueCount != 0 {
		t.Fatalf("settling twice woke the parent again: turns=%d queue=%d %v", len(again.Turns.Turns), again.Conversation.QueueCount, err)
	}

	if err := f.service.DeleteConversation(f.ctx, f.parent); err != nil {
		t.Fatal(err)
	}
	if _, err := f.service.GetConversation(f.ctx, child, 10); !errors.Is(err, biz.ErrNotFound) {
		t.Fatalf("child after parent deletion: %v", err)
	}
}

func TestDevBuildParentStopCancelsDelegationWithoutWake(t *testing.T) {
	t.Parallel()
	f := newDelegationFixture(t)
	child := f.delegate(t)
	f.wait(t, child, f.subscribe(t, child), func(value *biz.Snapshot) bool { return value.Conversation.PendingInteractionCount == 1 })
	parent, err := f.service.GetConversation(f.ctx, f.parent, 10)
	if err != nil {
		t.Fatal(err)
	}
	if err := f.service.InterruptTurn(f.ctx, f.parent, parent.Turns.Turns[0].Turn.ID); err != nil {
		t.Fatal(err)
	}
	stopped := f.wait(t, f.parent, f.subscribe(t, f.parent), func(value *biz.Snapshot) bool {
		return value.Conversation.RunningDelegations == 0 && value.Conversation.Status == biz.StatusIdle
	})
	if len(stopped.Turns.Turns) != 1 || stopped.Conversation.QueueCount != 0 || entryStatus(t, &stopped) != agent.ItemCancelled {
		t.Fatalf("parent after stop: turns=%d queue=%d entry=%q", len(stopped.Turns.Turns), stopped.Conversation.QueueCount, entryStatus(t, &stopped))
	}
	read, err := f.service.ReadDelegation(f.ctx, f.caller, child)
	if err != nil || read.Status != agent.ItemCancelled || read.Error == nil || read.Error.Code != agent.ErrCancelledByParent.Code() {
		t.Fatalf("stopped delegation = %+v, %v", read, err)
	}
}

func TestDevBuildModelCancelDoesNotWakeParent(t *testing.T) {
	t.Parallel()
	f := newDelegationFixture(t)
	child := f.delegate(t)
	f.wait(t, child, f.subscribe(t, child), func(value *biz.Snapshot) bool { return value.Conversation.PendingInteractionCount == 1 })
	if _, err := f.service.CancelDelegation(f.ctx, f.caller, child); err != nil {
		t.Fatal(err)
	}
	f.approve(t, f.parent)
	settled := f.wait(t, f.parent, f.subscribe(t, f.parent), func(value *biz.Snapshot) bool {
		return value.Conversation.RunningDelegations == 0 && value.Conversation.Status == biz.StatusIdle
	})
	if len(settled.Turns.Turns) != 1 || settled.Conversation.QueueCount != 0 {
		t.Fatalf("a cancelled delegation woke its parent: turns=%d queue=%d", len(settled.Turns.Turns), settled.Conversation.QueueCount)
	}
	if _, err := f.service.ReadDelegation(f.ctx, f.caller, "unknown"); !errors.Is(err, biz.ErrDelegationNotFound) {
		t.Fatalf("unknown delegation: %v", err)
	}
}

// checkRunningDelegation checks the parent entry, the child's lineage and the one-level rules.
func checkRunningDelegation(t *testing.T, f *delegationFixture, child string) {
	t.Helper()
	parent, err := f.service.GetConversation(f.ctx, f.parent, 10)
	if err != nil {
		t.Fatal(err)
	}
	if parent.Conversation.RunningDelegations != 1 || entryStatus(t, &parent) != agent.ItemInProgress {
		t.Fatalf("parent after delegating: running=%d entry=%q", parent.Conversation.RunningDelegations, entryStatus(t, &parent))
	}
	childSnapshot, err := f.service.GetConversation(f.ctx, child, 10)
	if err != nil {
		t.Fatal(err)
	}
	if childSnapshot.Conversation.ParentConversationID != f.parent || childSnapshot.Conversation.Title != "child task" {
		t.Fatalf("child conversation = %+v", childSnapshot.Conversation)
	}
	childCaller := biz.DelegationCaller{ConversationID: child, Token: f.keys.Sign("delegation:" + child)}
	if _, err := f.service.CreateDelegation(f.ctx, childCaller, &biz.DelegationInput{Provider: agent.ProviderScripted, Task: "x"}); !errors.Is(err, biz.ErrDelegationNotAllowed) {
		t.Fatalf("nested delegation: %v", err)
	}
	if err := f.service.DeleteConversation(f.ctx, child); !errors.Is(err, biz.ErrDelegationDeleteNotAllowed) {
		t.Fatalf("delete child alone: %v", err)
	}
}

// entryStatus returns the status of the parent's latest delegation entry in its first turn.
func entryStatus(t *testing.T, value *biz.Snapshot) agent.ItemStatus {
	t.Helper()
	var status agent.ItemStatus
	events := value.Turns.Turns[0].Events
	for i := range events {
		var item agent.Item
		if json.Unmarshal(events[i].Payload, &item) == nil && item.Kind == agent.ItemDelegation {
			status = item.Status
		}
	}
	return status
}

// A child that ends while its parent still runs queues the wake; the parent sends it after its turn.
func TestDevBuildDelegationWakeWaitsForRunningParent(t *testing.T) {
	t.Parallel()
	f := newDelegationFixture(t)
	child := f.delegate(t)
	f.approve(t, child)
	queued := f.wait(t, f.parent, f.subscribe(t, f.parent), func(value *biz.Snapshot) bool {
		return value.Conversation.QueueCount == 1
	})
	if len(queued.Turns.Turns) != 1 || queued.Conversation.Status != biz.StatusRunning {
		t.Fatalf("wake did not wait for the running parent: turns=%d status=%s", len(queued.Turns.Turns), queued.Conversation.Status)
	}
	f.approve(t, f.parent)
	woken := f.wait(t, f.parent, f.subscribe(t, f.parent), func(value *biz.Snapshot) bool {
		return len(value.Turns.Turns) == 2 && value.Turns.Turns[1].Turn.Status == agent.TurnCompleted
	})
	if first := woken.Turns.Turns[0].Turn; first.Status != agent.TurnCompleted {
		t.Fatalf("parent turn = %s %+v", first.Status, first.Reason)
	}
	if wake := woken.Turns.Turns[1].Messages[0]; wake.Kind != biz.KindDelegation {
		t.Fatalf("second turn message = %+v", wake)
	}
}
