package turn

import (
	"testing"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
)

func TestChooseNative(t *testing.T) {
	t.Parallel()
	active := &Native{ID: "ns", Provider: contract.ProviderCodex, Home: "/home", NativeRef: "ref", Status: contract.NativeActive}
	retired := *active
	retired.Status = contract.NativeRetired
	cases := []struct {
		name   string
		active *Native
		want   Want
		choice NativeChoice
	}{
		{"none", nil, Want{Provider: contract.ProviderCodex}, NativeChoice{Reason: contract.NativeReasonInitial}},
		{"same", active, Want{Provider: contract.ProviderCodex}, NativeChoice{Keep: true}},
		{"same home", active, Want{Provider: contract.ProviderCodex, Home: new("/home")}, NativeChoice{Keep: true}},
		{"provider", active, Want{Provider: contract.ProviderClaude}, NativeChoice{Retire: true, Reason: contract.NativeReasonConfigChange, Handoff: true}},
		{"home", active, Want{Provider: contract.ProviderCodex, Home: new("")}, NativeChoice{Retire: true, Reason: contract.NativeReasonConfigChange, Handoff: true}},
		{"lost", &retired, Want{Provider: contract.ProviderCodex}, NativeChoice{Reason: contract.NativeReasonRecovery, Handoff: true}},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()
			if got := ChooseNative(tc.active, tc.want); got != tc.choice {
				t.Fatalf("ChooseNative = %+v, want %+v", got, tc.choice)
			}
		})
	}
}

func TestLostOnAndStale(t *testing.T) {
	t.Parallel()
	if !LostOn(contract.ErrResumeRejected) || LostOn(contract.ErrProvider) || LostOn(nil) {
		t.Fatal("only a rejected resume loses the native session")
	}
	if !StaleAfterRestart(&Native{Status: contract.NativePending}) {
		t.Fatal("pending native session without a ref must be retired at startup")
	}
	if StaleAfterRestart(&Native{Status: contract.NativePending, NativeRef: "ref"}) || StaleAfterRestart(&Native{Status: contract.NativeActive}) {
		t.Fatal("a native session with a ref is resumed")
	}
}
