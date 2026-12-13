package turn

import (
	"errors"
	"strings"
	"testing"
	"unicode/utf8"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
)

func TestBounded(t *testing.T) {
	t.Parallel()
	if got := Bounded("short", 100); got != "short" {
		t.Fatalf("short text = %q", got)
	}
	text := strings.Repeat("界", 200) // 600 bytes
	got := Bounded(text, 200)
	if !utf8.ValidString(got) || !strings.Contains(got, "bytes omitted") || len(got) > 260 {
		t.Fatalf("bounded = %q (%d bytes)", got, len(got))
	}
}

func TestSteps(t *testing.T) {
	t.Parallel()
	exit := 1
	changes := []contract.FileEdit{{Path: "a.go"}, {Path: "b.go"}}
	items := []contract.Item{
		{ID: "c", Kind: contract.ItemCommand, Command: "ls", ExitCode: &exit, Output: "out"},
		{ID: "f", Kind: contract.ItemFileChange, Changes: &changes},
		{ID: "x", Kind: contract.ItemToolCall, ParentItemID: "c"},
		{ID: "t", Kind: contract.ItemToolCall, Tool: "grep"},
		{ID: "a", Kind: contract.ItemAssistantText},
	}
	steps := []contract.Item{}
	for i := range items {
		if IsStep(&items[i]) {
			steps = append(steps, items[i])
		}
	}
	if len(steps) != 3 {
		t.Fatalf("steps = %d, want 3", len(steps))
	}
	page, err := StepPage(steps, "", 2)
	if err != nil || len(page.Steps) != 2 || page.NextAfter != "f" {
		t.Fatalf("first page = %+v, %v", page, err)
	}
	if page.Steps[1].Paths[1] != "b.go" || *page.Steps[0].ExitCode != 1 {
		t.Fatalf("summary = %+v", page.Steps)
	}
	page, err = StepPage(steps, "f", 0)
	if err != nil || len(page.Steps) != 1 || page.NextAfter != "" || page.Steps[0].Tool != "grep" {
		t.Fatalf("last page = %+v, %v", page, err)
	}
	if _, err := StepPage(steps, "missing", 0); !errors.Is(err, contract.ErrStepNotFound) {
		t.Fatalf("unknown cursor error = %v", err)
	}
	empty, err := StepPage(nil, "", 0)
	if err != nil || empty.Steps == nil {
		t.Fatalf("empty page = %+v, %v", empty, err)
	}
	if detail := StepDetailOf(&steps[0]); detail.Output != "out" || detail.Command != "ls" {
		t.Fatalf("detail = %+v", detail)
	}
}

func TestResultOf(t *testing.T) {
	t.Parallel()
	got := ResultOf(contract.TurnCompleted, nil, strings.Repeat("a", contract.MaxResultBytes+1))
	if len(got.Text) > contract.MaxResultBytes || got.Status != contract.TurnCompleted {
		t.Fatalf("result = %d bytes, %s", len(got.Text), got.Status)
	}
}
