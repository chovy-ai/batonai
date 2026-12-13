package tree_test

import (
	"errors"
	"strings"
	"testing"

	"github.com/chovy-ai/batonai/daemon/internal/modules/delegation/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/delegation/internal/biz/tree"
)

func TestDepthEligibilityOwnershipAndCwd(t *testing.T) {
	t.Parallel()
	if got := tree.DepthOf("", ""); got != tree.DepthMain {
		t.Fatalf("main depth = %d", got)
	}
	if got := tree.DepthOf("root", "root"); got != tree.DepthChild {
		t.Fatalf("child depth = %d", got)
	}
	if got := tree.DepthOf("child", "root"); got != tree.DepthLeaf {
		t.Fatalf("leaf depth = %d", got)
	}

	main := tree.Node{ID: "root", Depth: tree.DepthMain, Cwd: "/main", RunningTurnID: "t1"}
	child := tree.Node{ID: "c1", ParentID: "root", RootID: "root", Depth: tree.DepthChild, Cwd: "/child", RunningTurnID: "t2"}
	leaf := tree.Node{ID: "c2", ParentID: "c1", RootID: "root", Depth: tree.DepthLeaf, Cwd: "/leaf", RunningTurnID: "t3"}

	if err := tree.ValidateCaller(&main, true); err != nil {
		t.Fatalf("main caller err = %v", err)
	}
	if err := tree.ValidateCaller(&child, true); err != nil {
		t.Fatalf("child caller err = %v", err)
	}
	if err := tree.ValidateCaller(&leaf, true); !errors.Is(err, contract.ErrCallerInvalid) {
		t.Fatalf("leaf caller err = %v, want ErrCallerInvalid", err)
	}
	idleMain := main
	idleMain.RunningTurnID = ""
	if err := tree.ValidateCaller(&idleMain, true); !errors.Is(err, contract.ErrNoRunningTurn) {
		t.Fatalf("idle caller err = %v, want ErrNoRunningTurn", err)
	}

	if err := tree.CheckOwned("root", &child); err != nil {
		t.Fatalf("direct child ownership err = %v", err)
	}
	if err := tree.CheckOwned("root", &leaf); !errors.Is(err, contract.ErrTaskNotFound) {
		t.Fatalf("grandchild ownership err = %v, want ErrTaskNotFound", err)
	}

	if got := tree.DefaultCwd(&main, "/default"); got != "/default" {
		t.Fatalf("main default cwd = %q", got)
	}
	if got := tree.DefaultCwd(&child, "/default"); got != "/child" {
		t.Fatalf("child default cwd = %q", got)
	}

	if !strings.Contains(tree.Instructions(tree.DepthMain), "delegation_targets") ||
		!strings.Contains(tree.Instructions(tree.DepthChild), "leaf sub-tasks") ||
		!strings.Contains(tree.Instructions(tree.DepthLeaf), "Do not delegate further") {
		t.Fatal("unexpected per-depth instructions")
	}
	if ctx := tree.MentionsContext([]tree.TargetMention{{Kind: "agent", ID: "a1", Name: "Reviewer"}}); !strings.Contains(ctx, "agent:a1 (Reviewer)") {
		t.Fatalf("MentionsContext = %q", ctx)
	}
}
