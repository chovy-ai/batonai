package turn

import "github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"

// Native is the stored native session a session points to through active_native_session_id.
// A retired native session that is still active was marked lost (resume rejected, or the
// adapter reported it gone).
type Native struct {
	ID        string
	Provider  contract.Provider
	Home      string
	NativeRef string
	Status    string
}

// Want is where the session wants to run its next turn. Home is compared only when non-nil:
// it comes from the creation hook, which runs only when a native session is opened.
type Want struct {
	Provider contract.Provider
	Home     *string
}

// NativeChoice is the B17 decision for the next turn. With Keep the active native session is
// used as is; otherwise a native session with Reason is opened, after retiring the active one
// when Retire is set. Handoff asks for handoff content on the new native session's first turn.
type NativeChoice struct {
	Keep    bool
	Retire  bool
	Reason  string
	Handoff bool
}

// ChooseNative decides which native session runs the next turn. None yet opens one with reason
// initial. A lost one (retired but still active) opens one with reason recovery. A different
// provider or Home retires the active one and opens one with reason config_change. A change of
// model, effort or permission alone keeps it.
func ChooseNative(active *Native, want Want) NativeChoice {
	switch {
	case active == nil:
		return NativeChoice{Reason: contract.NativeReasonInitial}
	case active.Status == contract.NativeRetired:
		return NativeChoice{Reason: contract.NativeReasonRecovery, Handoff: true}
	case active.Provider != want.Provider || (want.Home != nil && *want.Home != active.Home):
		return NativeChoice{Retire: true, Reason: contract.NativeReasonConfigChange, Handoff: true}
	default:
		return NativeChoice{Keep: true}
	}
}

// LostOn reports whether a session failure marks its native session lost: the provider
// rejected resuming it (202001).
func LostOn(failure error) bool {
	return contract.FailureCode(failure).Code() == contract.ErrResumeRejected.Code()
}

// StaleAfterRestart reports whether startup recovery retires the native session: a pending one
// never received a native_ref, so there is nothing to resume. The next turn then opens one with
// reason recovery.
func StaleAfterRestart(ns *Native) bool {
	return ns.Status == contract.NativePending && ns.NativeRef == ""
}
