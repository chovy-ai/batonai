// Package trigger implements pure Multica-aligned automatic execution trigger rules for issues.
package trigger

import "github.com/chovy-ai/batonai/daemon/internal/modules/issue/contract"

// Action describes what automatic execution action should occur after a board mutation.
type Action string

// Automatic trigger actions.
const (
	ActionNone    Action = "none"
	ActionEnqueue Action = "enqueue"
	ActionCancel  Action = "cancel"
)

// Decision is the outcome of evaluating an issue create/update against Multica trigger rules.
type Decision struct {
	Action      Action
	AgentID     string
	TriggerKind contract.TriggerKind
}

// CommentAction describes how a new user comment should wake an assigned agent.
type CommentAction string

// Comment wake actions.
const (
	CommentActionNone     CommentAction = "none"
	CommentActionSteer    CommentAction = "steer"
	CommentActionCoalesce CommentAction = "coalesce"
	CommentActionEnqueue  CommentAction = "enqueue"
)

// IsTerminalOrParked reports whether a status is parked (backlog) or terminal (done/closed).
func IsTerminalOrParked(statusKey string, category contract.StatusCategory) bool {
	if statusKey == contract.StatusBacklog {
		return true
	}
	return category == contract.CategoryDone || category == contract.CategoryClosed
}

// IsExecutableForTrigger reports whether an issue in (statusKey, category) can execute a task of kind.
func IsExecutableForTrigger(statusKey string, category contract.StatusCategory, kind contract.TriggerKind) bool {
	switch kind {
	case contract.TriggerKindComment, contract.TriggerKindManual, contract.TriggerKindRerun:
		return true
	case contract.TriggerKindAssign, contract.TriggerKindStatus:
		return !IsTerminalOrParked(statusKey, category)
	default:
		return false
	}
}

// EvaluateCreate decides whether creating an issue should auto-enqueue an agent task.
func EvaluateCreate(
	statusKey string,
	category contract.StatusCategory,
	assigneeKind contract.AssigneeKind,
	assigneeID string,
) Decision {
	if assigneeKind != contract.AssigneeKindAgent || assigneeID == "" {
		return Decision{Action: ActionNone}
	}
	if IsTerminalOrParked(statusKey, category) {
		return Decision{Action: ActionNone}
	}
	return Decision{
		Action:      ActionEnqueue,
		AgentID:     assigneeID,
		TriggerKind: contract.TriggerKindAssign,
	}
}

// UpdateInput captures the before/after state of an issue update for trigger evaluation.
type UpdateInput struct {
	PrevStatus       string
	NextStatus       string
	NextCategory     contract.StatusCategory
	PrevAssigneeKind contract.AssigneeKind
	PrevAssigneeID   string
	NextAssigneeKind contract.AssigneeKind
	NextAssigneeID   string
}

// EvaluateUpdate decides whether updating an issue should cancel running/queued tasks or auto-enqueue a task.
func EvaluateUpdate(in *UpdateInput) Decision {
	statusChanged := in.PrevStatus != in.NextStatus
	assigneeChanged := in.PrevAssigneeKind != in.NextAssigneeKind || in.PrevAssigneeID != in.NextAssigneeID

	// Moving into terminal or parked status cancels active/queued execution.
	if statusChanged && IsTerminalOrParked(in.NextStatus, in.NextCategory) {
		return Decision{Action: ActionCancel}
	}

	// Unassigning or reassigning away from the previous agent cancels queued/running work if no new agent is assigned.
	if in.NextAssigneeKind != contract.AssigneeKindAgent || in.NextAssigneeID == "" {
		if assigneeChanged && in.PrevAssigneeKind == contract.AssigneeKindAgent {
			return Decision{Action: ActionCancel}
		}
		return Decision{Action: ActionNone}
	}

	// Next assignee is an agent. Parked/terminal statuses never auto-enqueue.
	if IsTerminalOrParked(in.NextStatus, in.NextCategory) {
		return Decision{Action: ActionNone}
	}

	// Assignee changed to an agent in an executable status.
	if assigneeChanged {
		return Decision{
			Action:      ActionEnqueue,
			AgentID:     in.NextAssigneeID,
			TriggerKind: contract.TriggerKindAssign,
		}
	}

	// Status moved out of backlog into an executable status while assigned to an agent.
	if statusChanged && in.PrevStatus == contract.StatusBacklog {
		return Decision{
			Action:      ActionEnqueue,
			AgentID:     in.NextAssigneeID,
			TriggerKind: contract.TriggerKindStatus,
		}
	}

	return Decision{Action: ActionNone}
}

// ResolveCommentAction decides how a new user comment should wake the assigned agent.
func ResolveCommentAction(
	authorKind contract.ActorKind,
	assigneeKind contract.AssigneeKind,
	assigneeID string,
	hasRunningTaskForAgent bool,
	hasQueuedTaskForAgent bool,
) CommentAction {
	if authorKind != contract.ActorKindUser {
		return CommentActionNone
	}
	if assigneeKind != contract.AssigneeKindAgent || assigneeID == "" {
		return CommentActionNone
	}
	if hasRunningTaskForAgent {
		return CommentActionSteer
	}
	if hasQueuedTaskForAgent {
		return CommentActionCoalesce
	}
	return CommentActionEnqueue
}
