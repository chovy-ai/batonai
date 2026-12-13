package turn

import (
	"errors"
	"testing"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
)

func TestInputText(t *testing.T) {
	t.Parallel()
	cases := []struct{ prefix, text, context, want string }{
		{"", "hi", "", "hi"},
		{"P:", "hi", "ctx", "P:hi\n\nctx"},
		{"", "", "ctx", "ctx"},
	}
	for _, tc := range cases {
		if got := InputText(tc.prefix, tc.text, tc.context); got != tc.want {
			t.Fatalf("InputText(%q, %q, %q) = %q, want %q", tc.prefix, tc.text, tc.context, got, tc.want)
		}
	}
}

func TestNeedsDefaults(t *testing.T) {
	t.Parallel()
	if NeedsDefaults(contract.SettingsPatch{}, contract.Settings{}) {
		t.Fatal("no reset needs no defaults")
	}
	if !NeedsDefaults(contract.SettingsPatch{Model: new("")}, contract.Settings{}) {
		t.Fatal("a cleared model needs the default")
	}
	if NeedsDefaults(contract.SettingsPatch{Model: new("m")}, contract.Settings{Model: "m"}) {
		t.Fatal("a set model needs no default")
	}
}

func TestRestoreDefaults(t *testing.T) {
	t.Parallel()
	models := []contract.Model{
		{ID: "a", DefaultReasoningEffort: "low", DefaultServiceTier: "fast"},
		{ID: "b", Default: true},
	}
	reset := contract.SettingsPatch{Model: new(""), ReasoningEffort: new(""), ServiceTier: new("")}
	got, err := RestoreDefaults(Run{}, contract.ProviderClaude, reset, models)
	if err != nil {
		t.Fatal(err)
	}
	if want := (Run{Model: "b", ReasoningEffort: "default", ServiceTier: "default"}); got != want {
		t.Fatalf("Claude defaults = %+v, want %+v", got, want)
	}
	got, err = RestoreDefaults(Run{Model: "a"}, contract.ProviderCodex, contract.SettingsPatch{ReasoningEffort: new(""), ServiceTier: new("")}, models)
	if err != nil {
		t.Fatal(err)
	}
	if want := (Run{Model: "a", ReasoningEffort: "low", ServiceTier: "fast"}); got != want {
		t.Fatalf("selected model defaults = %+v, want %+v", got, want)
	}
	got, err = RestoreDefaults(Run{Model: "b"}, contract.ProviderCodex, contract.SettingsPatch{ReasoningEffort: new("")}, models)
	if err != nil || got.ReasoningEffort != "" {
		t.Fatalf("Codex keeps an empty effort: %+v, %v", got, err)
	}
	if _, err := RestoreDefaults(Run{Model: "missing"}, contract.ProviderCodex, reset, models); !errors.Is(err, contract.ErrUnavailable) {
		t.Fatalf("missing model error = %v", err)
	}
}
