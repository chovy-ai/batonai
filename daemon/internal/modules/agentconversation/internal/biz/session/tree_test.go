package session

import (
	"errors"
	"testing"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	"github.com/chovy-ai/batonai/shared/errs"
)

func TestDepthAndKind(t *testing.T) {
	t.Parallel()
	if Depth("", "") != 0 || Depth("root", "root") != 1 || Depth("mid", "root") != 2 {
		t.Fatal("unexpected depth")
	}
	if KindOf("") != contract.KindMain || KindOf("p") != contract.KindDelegation {
		t.Fatal("unexpected kind")
	}
	if Root("a", "") != "a" || Root("b", "a") != "a" {
		t.Fatal("unexpected root")
	}
}

func TestCheckChild(t *testing.T) {
	t.Parallel()
	providers := []contract.Provider{contract.ProviderCodex}
	parent := Parent{ID: "mid", RootSessionID: "root", RunningTurnID: "t1"}
	valid := func() *contract.ChildInput {
		return &contract.ChildInput{ID: "c", ParentSessionID: "mid", RootSessionID: "root", Provider: contract.ProviderCodex, Cwd: "/w", Title: "task"}
	}
	if err := CheckChild(&parent, valid(), providers); err != nil {
		t.Fatal(err)
	}
	main := Parent{ID: "root", RunningTurnID: "t1"}
	in := valid()
	in.ParentSessionID = "root"
	if err := CheckChild(&main, in, providers); err != nil {
		t.Fatalf("child of a main session: %v", err)
	}
	for name, edit := range map[string]func(*contract.ChildInput){
		"no id":      func(in *contract.ChildInput) { in.ID = "" },
		"no title":   func(in *contract.ChildInput) { in.Title = "  " },
		"wrong root": func(in *contract.ChildInput) { in.RootSessionID = "mid" },
		"provider":   func(in *contract.ChildInput) { in.Provider = contract.ProviderClaude },
	} {
		in := valid()
		edit(in)
		if err := CheckChild(&parent, in, providers); !errors.Is(err, errs.ErrInvalidArgument) {
			t.Errorf("%s error = %v", name, err)
		}
	}
	in = valid()
	in.PermissionMode = "bypass"
	if err := CheckChild(&parent, in, providers); !errors.Is(err, contract.ErrInvalidPermission) {
		t.Fatalf("permission error = %v", err)
	}
	for _, p := range []Parent{{ID: "mid", RootSessionID: "root"}, {ID: "mid", RootSessionID: "root", RunningTurnID: "t1", InterruptPending: true}} {
		if err := CheckChild(&p, valid(), providers); !errors.Is(err, contract.ErrNoRunningTurn) {
			t.Errorf("parent %+v error = %v", p, err)
		}
	}
	if got := ChildSettings(valid()); got.PermissionMode != contract.PermissionModeDefault {
		t.Fatalf("ChildSettings = %+v", got)
	}
}
