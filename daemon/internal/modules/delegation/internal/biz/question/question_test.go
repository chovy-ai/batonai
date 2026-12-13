package question_test

import (
	"strings"
	"testing"

	"github.com/chovy-ai/batonai/daemon/internal/modules/delegation/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/delegation/internal/biz/question"
	"github.com/chovy-ai/batonai/daemon/internal/modules/delegation/internal/biz/tree"
)

func TestQuestionRoutingAndHandover(t *testing.T) {
	t.Parallel()
	if route, reason := question.InitialRoute(true, question.ParentState{}); route != contract.RouteUser || reason != "secret" {
		t.Fatalf("secret = %s/%s", route, reason)
	}
	if route, reason := question.InitialRoute(false, question.ParentState{Running: true}); route != contract.RouteUser || reason != "parent_busy" {
		t.Fatalf("busy = %s/%s", route, reason)
	}
	if route, _ := question.InitialRoute(false, question.ParentState{}); route != contract.RouteParent {
		t.Fatalf("available parent = %s", route)
	}

	// Depth-1 holder hands over up to depth-0 when depth-0 is available, else to user.
	if escalate, _ := question.HandoverNext(tree.DepthChild, question.ParentState{}); !escalate {
		t.Fatal("depth 1 should escalate to available depth 0")
	}
	if escalate, reason := question.HandoverNext(tree.DepthChild, question.ParentState{QueuePaused: true}); escalate || reason != "queue_paused" {
		t.Fatalf("depth 1 paused depth 0 = %v/%s", escalate, reason)
	}
	if escalate, reason := question.HandoverNext(tree.DepthMain, question.ParentState{}); escalate || reason != "handed_over" {
		t.Fatalf("depth 0 handover = %v/%s", escalate, reason)
	}

	note := question.AppendNote("from child", "from router")
	if note != "from child\nfrom router" {
		t.Fatalf("AppendNote = %q", note)
	}
	prompt := question.FormatQuestionContext("c2", "int-1", `[{"id":"q1"}]`, note, tree.DepthChild)
	if !strings.Contains(prompt, "escalate to your parent") || !strings.Contains(prompt, "from router") {
		t.Fatalf("prompt = %q", prompt)
	}
}
