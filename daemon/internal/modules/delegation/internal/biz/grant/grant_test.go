package grant_test

import (
	"encoding/json"
	"testing"

	"github.com/chovy-ai/batonai/daemon/internal/modules/delegation/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/delegation/internal/biz/grant"
)

func TestApprovalClassAndScope(t *testing.T) {
	t.Parallel()
	action, pattern, ok := grant.ApprovalClass(json.RawMessage(`{"tool":"Bash","command":"git status --short"}`))
	if !ok || action != "command" || pattern != "git status" {
		t.Fatalf("bash = %q %q %v", action, pattern, ok)
	}
	if _, _, ok := grant.ApprovalClass(json.RawMessage(`{"tool":"Bash","command":"git status | grep foo"}`)); ok {
		t.Fatal("shell pipeline must not match")
	}
	action, pattern, ok = grant.ApprovalClass(json.RawMessage(`{"tool":"Edit"}`))
	if !ok || action != "file_change" || pattern != "" {
		t.Fatalf("edit = %q %q %v", action, pattern, ok)
	}
	if !grant.Matches([]grant.Rule{{RootSessionID: "r1", Action: "command", Pattern: "git status"}}, "command", "git status") {
		t.Fatal("expected match")
	}
	if !grant.ValidScope(contract.ScopeRootSession) || grant.ValidScope("parent_session") {
		t.Fatal("root_session must be valid and retired parent_session must be rejected")
	}
}
