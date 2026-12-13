//go:build legacy && dev

// Disabled in step 1 of the business-layer rewrite (docs/business-layer-design.md §10, B13): the
// modules it exercises were removed. The step that rebuilds them rewrites it and drops the tag.

package main

import (
	"errors"
	"testing"

	agent "github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	agentcontract "github.com/chovy-ai/batonai/daemon/internal/modules/agent/contract"
	biz "github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	delegation "github.com/chovy-ai/batonai/daemon/internal/modules/delegation/contract"
)

func TestDevBuildDelegationWakesParentWithResult(t *testing.T) {
	t.Parallel()
	f := newDelegationFixture(t)
	forged := f.caller
	forged.Token = "forged"
	if _, err := f.tasks.Create(f.ctx, forged, &delegation.CreateInput{Target: delegation.Target{Kind: "provider", ID: "scripted"}, Title: "x", Task: "x"}); !errors.Is(err, delegation.ErrCallerInvalid) {
		t.Fatalf("forged token=%v", err)
	}
	child := f.delegate(t)
	parent, err := f.service.GetConversation(f.ctx, f.parent, 10)
	if err != nil || entryStatus(t, &parent) != agent.ItemCompleted {
		t.Fatalf("immutable entry=%+v %v", parent, err)
	}
	childSnapshot, err := f.service.GetConversation(f.ctx, child.Owner.ID, 10)
	if err != nil || childSnapshot.Conversation.ParentSessionID != f.caller.SessionID {
		t.Fatalf("child lineage=%+v %v", childSnapshot, err)
	}
	nested := delegation.Caller{SessionID: child.TaskID, Token: f.keys.Sign(delegation.TokenPrefix + child.TaskID)}
	if _, err := f.tasks.Create(f.ctx, nested, &delegation.CreateInput{Target: delegation.Target{Kind: "provider", ID: "scripted"}, Title: "nested", Task: "nested"}); !errors.Is(err, delegation.ErrCallerInvalid) {
		t.Fatalf("nested=%v", err)
	}
	if err := f.service.DeleteConversation(f.ctx, child.Owner.ID); !errors.Is(err, biz.ErrDelegationDeleteNotAllowed) {
		t.Fatalf("delete child=%v", err)
	}
	f.approve(t, f.parent)
	f.approveTask(t, child.TaskID)
	woken := f.wait(t, f.parent, f.subscribe(t, f.parent), func(value *biz.Snapshot) bool {
		return len(value.Turns.Turns) == 2 && value.Turns.Turns[1].Turn.Status == agent.TurnCompleted
	})
	if wake := woken.Turns.Turns[1].Messages[0]; wake.Kind != biz.KindDelegation {
		t.Fatalf("wake=%+v", wake)
	}
	read, err := f.tasks.Read(f.ctx, f.caller, delegation.ReadInput{TaskID: child.TaskID, View: "summary"})
	if err != nil || read.Task.Status != delegation.Completed || read.Result == nil || read.Result.Text != "result one" {
		t.Fatalf("read=%+v %v", read, err)
	}
	if err := f.service.DeleteConversation(f.ctx, f.parent); err != nil {
		t.Fatal(err)
	}
	if _, err := f.service.GetConversation(f.ctx, child.Owner.ID, 10); !errors.Is(err, biz.ErrNotFound) {
		t.Fatalf("child after delete=%v", err)
	}
}

func TestDevBuildParentStopLeavesChildRunningAndWakePaused(t *testing.T) {
	t.Parallel()
	f := newDelegationFixture(t)
	child := f.delegate(t)
	f.waitTask(t, child.TaskID, func(task *delegation.TaskState) bool { return task.Status == delegation.WaitingApproval })
	parent, err := f.service.GetConversation(f.ctx, f.parent, 10)
	if err != nil {
		t.Fatal(err)
	}
	if err := f.service.InterruptTurn(f.ctx, f.parent, parent.Turns.Turns[0].Turn.ID); err != nil {
		t.Fatal(err)
	}
	f.wait(t, f.parent, f.subscribe(t, f.parent), func(value *biz.Snapshot) bool { return value.Conversation.Status == biz.StatusIdle })
	still, err := f.tasks.GetTasks(f.ctx, []string{child.TaskID})
	if err != nil || still[0].Status != delegation.WaitingApproval {
		t.Fatalf("parent stopped child=%+v %v", still, err)
	}
	f.approveTask(t, child.TaskID)
	paused := f.wait(t, f.parent, f.subscribe(t, f.parent), func(value *biz.Snapshot) bool { return value.Queue.Queue.HiddenCount == 1 })
	if !paused.Queue.Queue.Paused || len(paused.Turns.Turns) != 1 || paused.Conversation.QueueCount != 0 {
		t.Fatalf("wake escaped pause=%+v", paused)
	}
	if _, err := f.service.UpdateQueue(f.ctx, f.parent, &biz.QueueAction{Type: agent.QueueResume, Revision: paused.Queue.Queue.Revision}); err != nil {
		t.Fatal(err)
	}
	f.wait(t, f.parent, f.subscribe(t, f.parent), func(value *biz.Snapshot) bool {
		return len(value.Turns.Turns) == 2 && value.Turns.Turns[1].Turn.Status == agent.TurnCompleted
	})
}

func TestDevBuildDelegationContinuationMergesWake(t *testing.T) {
	t.Parallel()
	f := newDelegationFixture(t)
	child := f.delegate(t)
	f.approveTask(t, child.TaskID)
	f.waitTask(t, child.TaskID, func(task *delegation.TaskState) bool { return task.Status == delegation.Completed })
	if _, err := f.tasks.Send(f.ctx, f.caller, child.TaskID, &delegation.SendInput{Text: "continue with revision"}); err != nil {
		t.Fatal(err)
	}
	f.waitTask(t, child.TaskID, func(task *delegation.TaskState) bool { return task.Rounds == 2 && task.Status == delegation.Completed })
	queued := f.wait(t, f.parent, f.subscribe(t, f.parent), func(value *biz.Snapshot) bool { return value.Queue.Queue.HiddenCount == 1 })
	if len(queued.Queue.Submissions) != 1 || queued.Conversation.QueueCount != 0 {
		t.Fatalf("wake was not merged=%+v", queued.Queue)
	}
	f.approve(t, f.parent)
	f.wait(t, f.parent, f.subscribe(t, f.parent), func(value *biz.Snapshot) bool {
		return len(value.Turns.Turns) == 2 && value.Turns.Turns[1].Turn.Status == agent.TurnCompleted
	})
}

func TestDevBuildDelegationModelCancellationDoesNotWake(t *testing.T) {
	t.Parallel()
	f := newDelegationFixture(t)
	child := f.delegate(t)
	f.waitTask(t, child.TaskID, func(task *delegation.TaskState) bool { return task.Status == delegation.WaitingApproval })
	if _, err := f.tasks.Cancel(f.ctx, f.caller, child.TaskID); err != nil {
		t.Fatal(err)
	}
	f.waitTask(t, child.TaskID, func(task *delegation.TaskState) bool { return task.Status == delegation.Cancelled })
	parent, err := f.service.GetConversation(f.ctx, f.parent, 10)
	if err != nil || parent.Queue.Queue.HiddenCount != 0 || len(parent.Turns.Turns) != 1 {
		t.Fatalf("cancel woke parent=%+v %v", parent, err)
	}
	if _, err := f.tasks.Cancel(f.ctx, f.caller, child.TaskID); err != nil {
		t.Fatalf("cancel completed assignment=%v", err)
	}
}

func TestDevBuildArchivedAgentChildCanAnswerAndDelete(t *testing.T) {
	t.Parallel()
	f := newDelegationFixture(t)
	child, err := f.tasks.Create(f.ctx, f.caller, &delegation.CreateInput{Target: delegation.Target{Kind: "agent", ID: f.managed.key.AgentID}, Title: "agent child", Task: "use the agent"})
	if err != nil {
		t.Fatal(err)
	}
	f.waitTask(t, child.TaskID, func(task *delegation.TaskState) bool { return task.Status == delegation.WaitingApproval })
	if _, err := f.managed.mod.Definitions.ArchiveAgent(f.ctx, f.managed.key.AgentID); err != nil {
		t.Fatal(err)
	}
	f.approveTask(t, child.TaskID)
	f.waitTask(t, child.TaskID, func(task *delegation.TaskState) bool { return task.Status == delegation.Completed })
	if _, err := f.tasks.Send(f.ctx, f.caller, child.TaskID, &delegation.SendInput{Text: "again"}); !errors.Is(err, delegation.ErrTargetUnavailable) {
		t.Fatalf("archived target accepted=%v", err)
	}
	if err := f.service.DeleteConversation(f.ctx, f.parent); err != nil {
		t.Fatal(err)
	}
	if _, err := f.managed.mod.Sessions.GetSession(f.ctx, agentcontract.SessionKey{AgentID: child.Owner.AgentID, SessionID: child.Owner.ID}); !errors.Is(err, agentcontract.ErrSessionNotFound) {
		t.Fatalf("orphaned agent child=%v", err)
	}
}
