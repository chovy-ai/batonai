package turn

import (
	"errors"
	"fmt"
	"testing"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
)

func TestProviderCompletion(t *testing.T) {
	t.Parallel()
	if got := ProviderCompletion(contract.TurnCompleted, nil); got.Status != contract.TurnCompleted || got.Failure != nil {
		t.Fatalf("completed = %+v", got)
	}
	if got := ProviderCompletion(contract.TurnFailed, nil); got.Failure != contract.ErrProvider {
		t.Fatalf("failed without failure = %+v, want 202010", got)
	}
	coded := fmt.Errorf("send turn: %w", contract.ErrResumeRejected)
	if got := ProviderCompletion(contract.TurnFailed, coded); got.Failure != contract.ErrResumeRejected {
		t.Fatalf("failed with code = %+v", got)
	}
	if got := ProviderCompletion(contract.TurnFailed, errors.New("opaque")); got.Failure != contract.ErrProvider {
		t.Fatalf("failed with opaque error = %+v, want 202010", got)
	}
}

func TestComplete(t *testing.T) {
	t.Parallel()
	parent := int64(contract.ErrCancelledByParent.Code())
	failed := Completion{Status: contract.TurnFailed, Failure: contract.ErrProvider}
	interrupted := Completion{Status: contract.TurnInterrupted, Failure: contract.ErrTurnInterrupted}
	cases := []struct {
		name    string
		running Running
		in      Completion
		restart bool
		want    Completion
	}{
		{"completed", Running{}, Completion{Status: contract.TurnCompleted}, false, Completion{Status: contract.TurnCompleted}},
		{"failed keeps code", Running{}, failed, false, failed},
		{"failed after interrupt request", Running{InterruptRequested: true}, failed, false, interrupted},
		{"interrupted", Running{}, Completion{Status: contract.TurnInterrupted}, false, interrupted},
		{"parent cancel on interrupt", Running{InterruptRequested: true, InterruptCode: parent}, Completion{Status: contract.TurnInterrupted}, false, Completion{Status: contract.TurnInterrupted, Failure: contract.ErrCancelledByParent}},
		{"parent cancel on failure", Running{InterruptRequested: true, InterruptCode: parent}, failed, false, Completion{Status: contract.TurnInterrupted, Failure: contract.ErrCancelledByParent}},
		{"parent cancel wins on restart", Running{InterruptRequested: true, InterruptCode: parent}, Restarted(), true, Completion{Status: contract.TurnInterrupted, Failure: contract.ErrCancelledByParent}},
		{"restart keeps 202014", Running{InterruptRequested: true}, Restarted(), true, Restarted()},
		{"unknown recorded code ignored", Running{InterruptRequested: true, InterruptCode: 1}, Completion{Status: contract.TurnInterrupted}, false, interrupted},
		{"callback failure", Running{}, CallbackFailed(), false, CallbackFailed()},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()
			if got := Complete(tc.running, tc.in, tc.restart); got != tc.want {
				t.Fatalf("Complete = %+v, want %+v", got, tc.want)
			}
		})
	}
}

func TestReasonOf(t *testing.T) {
	t.Parallel()
	if ReasonOf(nil) != nil {
		t.Fatal("nil failure has a reason")
	}
	got := ReasonOf(contract.ErrTurnInterrupted)
	if got.Code != 202013 || got.Msg != contract.ErrTurnInterrupted.Error() {
		t.Fatalf("ReasonOf = %+v", got)
	}
}
