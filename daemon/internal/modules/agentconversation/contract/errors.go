package contract

import (
	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	"github.com/chovy-ai/batonai/shared/errs"
)

// Module status codes. Numbers and reasons are permanent: 201004, 201005, 201006 and 201010 were
// the original queue codes and are never reused; 201007, 201012, 201014 and 201015 stay
// registered without a current use.
var (
	// ErrNotFound reports a session that does not exist.
	ErrNotFound = errs.New(201001, "conversation_not_found", "conversation not found")
	// ErrArchived reports a command refused because the root session is archived.
	ErrArchived = errs.New(201002, "conversation_archived", "conversation is archived")
	// ErrInvalidItem reports invalid submission content, including invalid queued input.
	ErrInvalidItem = errs.New(201003, "invalid_submit_item", "invalid submission content")
	// ErrDirectoryLocked is unused since the working directory can no longer change.
	ErrDirectoryLocked = errs.New(201007, "conversation_directory_locked", "conversation has already started")
	// ErrInteractionNotPending reports a late or unknown answer; the first answer wins.
	ErrInteractionNotPending = errs.New(201008, "interaction_not_pending", "interaction is no longer pending")
	// ErrInvalidAnswer reports an answer whose JSON, status, question or secret value is invalid.
	ErrInvalidAnswer = errs.New(201009, "invalid_interaction_answer", "interaction answer is invalid")
	// ErrCompactionUnavailable requires an idle session with native history and no send-now target.
	ErrCompactionUnavailable = errs.New(201011, "compaction_unavailable", "context compaction requires a settled native conversation")
	// ErrImportRunning is unused since native history import was removed.
	ErrImportRunning = errs.New(201012, "conversation_import_running", "another history import is running")
	// ErrDelegationNotFound reports a child session that is not under the given parent.
	ErrDelegationNotFound = errs.New(201013, "delegation_not_found", "delegated conversation not found")
	// ErrDelegationNotAllowed is kept for parity; the delegation module owns the policy.
	ErrDelegationNotAllowed = errs.New(201014, "delegation_not_allowed", "this conversation cannot delegate now")
	// ErrInvalidDelegationToken is unused; session tokens fail with ErrInvalidSessionToken.
	ErrInvalidDelegationToken = errs.New(201015, "invalid_delegation_token", "delegation token is invalid")
	// ErrDelegationDeleteNotAllowed reports an attempt to archive or delete a child session directly.
	ErrDelegationDeleteNotAllowed = errs.New(201016, "delegation_delete_not_allowed", "a delegated conversation follows its parent")
	// ErrInvalidSessionToken reports a tool token that does not belong to the calling session.
	ErrInvalidSessionToken = errs.New(201017, "invalid_session_token", "session token is invalid")
	// ErrAttachmentUnavailable means an attachment could not be downloaded from the cloud.
	ErrAttachmentUnavailable = errs.New(201018, "attachment_unavailable", "an attachment could not be downloaded")

	// ErrQueueFull reports more than MaxQueued visible submissions.
	ErrQueueFull = errs.New(202017, "agent_queue_full", "queue is full")
	// ErrQueueRevisionMismatch reports a stale revision or a reorder list that does not match.
	ErrQueueRevisionMismatch = errs.New(202018, "agent_queue_revision_mismatch", "queue revision does not match")
	// ErrSubmissionNotQueued reports a target that is no longer queued.
	ErrSubmissionNotQueued = errs.New(202019, "agent_submission_not_queued", "submission is no longer queued")
	// ErrQueueTransition reports a pending send-now target.
	ErrQueueTransition = errs.New(202020, "agent_queue_transition", "the queue is switching to a selected submission")
	// ErrQueuePaused is the pause reason after a turn ended without completing.
	ErrQueuePaused = errs.New(202021, "agent_queue_paused", "previous turn ended without completing")

	// ErrTurnNotFound reports a model-facing read of a turn that does not exist.
	ErrTurnNotFound = errs.New(215001, "session_turn_not_found", "session turn was not found")
	// ErrStepNotFound reports a model-facing read of a step that does not exist.
	ErrStepNotFound = errs.New(215002, "session_step_not_found", "session step was not found")
)

// Codes owned by agentrun and used by this module, re-exported for the module's biz packages.
var (
	// ErrBusy means the session already runs a turn (202015).
	ErrBusy = agentrun.ErrBusy
	// ErrNoRunningTurn means no running turn can receive the command (202011).
	ErrNoRunningTurn = agentrun.ErrNoRunningTurn
	// ErrTurnInterrupted is the reason of an interrupted turn (202013).
	ErrTurnInterrupted = agentrun.ErrTurnInterrupted
	// ErrDaemonRestarted is the reason of a turn or queue stopped by a restart (202014).
	ErrDaemonRestarted = agentrun.ErrDaemonRestarted
	// ErrCancelledByParent is the reason of a child turn cancelled by its parent (202016).
	ErrCancelledByParent = agentrun.ErrCancelledByParent
	// ErrInvalidPermission reports an unsupported permission mode (202009).
	ErrInvalidPermission = agentrun.ErrInvalidPermission
	// ErrProvider is the default reason of a failed turn (202010).
	ErrProvider = agentrun.ErrProvider
	// ErrResumeRejected means the provider rejected resuming its native session (202001).
	ErrResumeRejected = agentrun.ErrResumeRejected
	// ErrUnavailable means the provider is not configured, not installed or has failed.
	ErrUnavailable = agentrun.ErrUnavailable
)

// FailureCode maps an agentrun failure to its status code, preserving coded causes.
func FailureCode(err error) *errs.Error { return agentrun.FailureCode(err) }
