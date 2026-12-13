// Package turn holds the pure rules of one turn: how its completion status is chosen, which
// native session it runs in (B17), how the turn sources are merged into its launch, the provider
// input text, the provider defaults restored after a cleared setting, bounded model-facing reads
// and reference or handoff history. Nothing here reads storage or calls a provider.
package turn

import (
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	"github.com/chovy-ai/batonai/shared/errs"
)

// Running is the stored state of a running turn that completion reads. InterruptCode is the
// reason recorded with the interrupt request, 0 when none was recorded.
type Running struct {
	InterruptRequested bool
	InterruptCode      int64
}

// Completion is the final status of a turn and its reason (nil for a completed turn).
type Completion struct {
	Status  contract.TurnStatus
	Failure *errs.Error
}

// RecordedReason returns the reason recorded by an interrupt request. Only the parent's
// cancellation (202016) is kept; any other code yields nil.
func RecordedReason(code int64) *errs.Error {
	if code == int64(contract.ErrCancelledByParent.Code()) {
		return contract.ErrCancelledByParent
	}
	return nil
}

// ProviderCompletion maps a provider turn.completed event to a completion: a failed turn takes
// FailureCode(failure), which is 202010 when the provider gave no failure.
func ProviderCompletion(status contract.TurnStatus, failure error) Completion {
	if status != contract.TurnFailed {
		return Completion{Status: status}
	}
	if failure == nil {
		return Completion{Status: status, Failure: contract.ErrProvider}
	}
	return Completion{Status: status, Failure: contract.FailureCode(failure)}
}

// Complete chooses the stored completion of a running turn. A reason recorded by the interrupt
// request (202016) wins on restart, on an interrupted turn and on a turn that failed after an
// interrupt was requested. Otherwise, outside a restart, an interrupted turn or a turn that
// failed after an interrupt request ends as interrupted with 202013. Everything else keeps c.
func Complete(t Running, c Completion, restart bool) Completion {
	interrupted := c.Status == contract.TurnInterrupted || (c.Status == contract.TurnFailed && t.InterruptRequested)
	recorded := RecordedReason(t.InterruptCode)
	switch {
	case recorded != nil && (restart || interrupted):
		return Completion{Status: contract.TurnInterrupted, Failure: recorded}
	case !restart && interrupted:
		return Completion{Status: contract.TurnInterrupted, Failure: contract.ErrTurnInterrupted}
	default:
		return c
	}
}

// Restarted is the completion of a turn found running at startup (202014).
func Restarted() Completion {
	return Completion{Status: contract.TurnInterrupted, Failure: contract.ErrDaemonRestarted}
}

// CallbackFailed is the completion of a turn whose provider callback could not be recorded.
func CallbackFailed() Completion {
	return Completion{Status: contract.TurnFailed, Failure: errs.ErrInternal}
}

// ReasonOf converts a stored failure into its public form; nil stays nil.
func ReasonOf(failure *errs.Error) *contract.Reason {
	if failure == nil {
		return nil
	}
	return &contract.Reason{Code: failure.Code(), Msg: failure.Error()}
}
