package task

import (
	"strings"
	"testing"

	"github.com/chovy-ai/batonai/daemon/internal/modules/delegation/contract"
)

func TestApprovalClassUsesStoredProviderPayload(t *testing.T) {
	t.Parallel()
	tests := []struct {
		name, raw, action, pattern string
		ok                         bool
	}{
		{"claude", `{"tool":"Bash","input":{"command":"git status --short"}}`, "command", "git status", true},
		{"codex", `{"tool":"command","command":"git status --short"}`, "command", "git status", true},
		{"antigravity", `{"tool":"run_command","input":{"CommandLine":"git status --short"}}`, "command", "git status", true},
		{"file change", `{"tool":"apply_patch"}`, "file_change", "", true},
		{"ordinary tool", `{"tool":"Read"}`, "tool", "Read", true},
		{"plan approval is never a grant", `{"tool":"ExitPlanMode"}`, "", "", false},
		{"pipeline", `{"tool":"Bash","command":"git status | cat"}`, "", "", false},
		{"subshell", `{"tool":"Bash","command":"git status $(touch file)"}`, "", "", false},
		{"redirect", `{"tool":"Bash","command":"git status > file"}`, "", "", false},
		{"stdin", `{"tool":"Bash","command":"git status < file"}`, "", "", false},
		{"empty", `{"tool":"Bash","command":" "}`, "", "", false},
	}
	for tcIndex := range tests {
		tc := tests[tcIndex]
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()
			a, p, ok := ApprovalClass(&contract.Interaction{Request: request(t, tc.raw)})
			if a != tc.action || p != tc.pattern || ok != tc.ok {
				t.Fatalf("got %q %q %v", a, p, ok)
			}
		})
	}
}

func TestParentGrantResolvesExistingSiblingsOnce(t *testing.T) {
	t.Parallel()
	m, repo, rt, _, owners := taskFixture(t)
	content := rt.turns["turn"]
	content.Interactions = []contract.Interaction{{ID: "original", Kind: "approval", Status: "pending", Request: request(t, `{"tool":"command","command":"git status"}`)}, {ID: "sibling", Kind: "approval", Status: "pending", Request: request(t, `{"tool":"Bash","command":"git status --short"}`)}}
	rt.turns["turn"] = content
	if err := m.AnswerApproval(t.Context(), "child", "original", "approved", "parent_session"); err != nil {
		t.Fatal(err)
	}
	if len(repo.grants) != 1 || len(repo.uses["child"]) != 1 || len(owners.answers) != 2 {
		t.Fatalf("grants=%+v uses=%+v answers=%v", repo.grants, repo.uses, owners.answers)
	}
	if !strings.Contains(owners.answers[0], `"scope":"session"`) || !strings.Contains(owners.answers[1], `"scope":"once"`) {
		t.Fatalf("scopes=%v", owners.answers)
	}
	if err := m.routePending(t.Context(), &repo.tasks[0]); err != nil {
		t.Fatal(err)
	}
	if len(repo.uses["child"]) != 1 {
		t.Fatal("duplicate automatic grant use")
	}
}
