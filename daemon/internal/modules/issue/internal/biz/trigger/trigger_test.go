package trigger_test

import (
	"testing"

	"github.com/chovy-ai/batonai/daemon/internal/modules/issue/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/issue/internal/biz/trigger"
)

func TestEvaluateCreate(t *testing.T) {
	t.Parallel()
	if got := trigger.EvaluateCreate(contract.StatusBacklog, contract.CategoryUnstarted, contract.AssigneeKindAgent, "a1"); got.Action != trigger.ActionNone {
		t.Fatalf("backlog must park, got %+v", got)
	}
	if got := trigger.EvaluateCreate(contract.StatusDone, contract.CategoryDone, contract.AssigneeKindAgent, "a1"); got.Action != trigger.ActionNone {
		t.Fatalf("done must not trigger, got %+v", got)
	}
	got := trigger.EvaluateCreate(contract.StatusTodo, contract.CategoryUnstarted, contract.AssigneeKindAgent, "a1")
	if got.Action != trigger.ActionEnqueue || got.AgentID != "a1" || got.TriggerKind != contract.TriggerKindAssign {
		t.Fatalf("expected assign enqueue, got %+v", got)
	}
}

func TestEvaluateUpdate(t *testing.T) {
	t.Parallel()
	// Moving out of backlog to todo triggers status enqueue.
	got := trigger.EvaluateUpdate(&trigger.UpdateInput{
		PrevStatus:       contract.StatusBacklog,
		NextStatus:       contract.StatusTodo,
		NextCategory:     contract.CategoryUnstarted,
		PrevAssigneeKind: contract.AssigneeKindAgent,
		PrevAssigneeID:   "a1",
		NextAssigneeKind: contract.AssigneeKindAgent,
		NextAssigneeID:   "a1",
	})
	if got.Action != trigger.ActionEnqueue || got.TriggerKind != contract.TriggerKindStatus {
		t.Fatalf("expected status enqueue when leaving backlog, got %+v", got)
	}

	// Moving to done or backlog cancels active/queued tasks.
	for _, tc := range []struct {
		status string
		cat    contract.StatusCategory
	}{
		{contract.StatusDone, contract.CategoryDone},
		{contract.StatusCancelled, contract.CategoryClosed},
		{contract.StatusBacklog, contract.CategoryUnstarted},
	} {
		got = trigger.EvaluateUpdate(&trigger.UpdateInput{
			PrevStatus:       contract.StatusInProgress,
			NextStatus:       tc.status,
			NextCategory:     tc.cat,
			PrevAssigneeKind: contract.AssigneeKindAgent,
			PrevAssigneeID:   "a1",
			NextAssigneeKind: contract.AssigneeKindAgent,
			NextAssigneeID:   "a1",
		})
		if got.Action != trigger.ActionCancel {
			t.Fatalf("status %s expected cancel, got %+v", tc.status, got)
		}
	}

	// Moving todo -> in_progress without changing assignee does not double enqueue.
	got = trigger.EvaluateUpdate(&trigger.UpdateInput{
		PrevStatus:       contract.StatusTodo,
		NextStatus:       contract.StatusInProgress,
		NextCategory:     contract.CategoryStarted,
		PrevAssigneeKind: contract.AssigneeKindAgent,
		PrevAssigneeID:   "a1",
		NextAssigneeKind: contract.AssigneeKindAgent,
		NextAssigneeID:   "a1",
	})
	if got.Action != trigger.ActionNone {
		t.Fatalf("expected none for todo->in_progress, got %+v", got)
	}
}

func TestResolveCommentAction(t *testing.T) {
	t.Parallel()
	if got := trigger.ResolveCommentAction(contract.ActorKindAgent, contract.AssigneeKindAgent, "a1", true, false); got != trigger.CommentActionNone {
		t.Fatalf("agent comments must not trigger self, got %s", got)
	}
	if got := trigger.ResolveCommentAction(contract.ActorKindUser, contract.AssigneeKindAgent, "a1", true, false); got != trigger.CommentActionSteer {
		t.Fatalf("expected steer when running, got %s", got)
	}
	if got := trigger.ResolveCommentAction(contract.ActorKindUser, contract.AssigneeKindAgent, "a1", false, true); got != trigger.CommentActionCoalesce {
		t.Fatalf("expected coalesce when queued, got %s", got)
	}
	if got := trigger.ResolveCommentAction(contract.ActorKindUser, contract.AssigneeKindAgent, "a1", false, false); got != trigger.CommentActionEnqueue {
		t.Fatalf("expected enqueue when idle, got %s", got)
	}
}
