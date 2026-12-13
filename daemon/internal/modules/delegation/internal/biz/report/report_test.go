package report_test

import (
	"strings"
	"testing"

	"github.com/chovy-ai/batonai/daemon/internal/modules/delegation/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/delegation/internal/biz/report"
	"github.com/chovy-ai/batonai/daemon/internal/modules/delegation/internal/biz/tree"
)

func TestReportFormattingAndHoldRule(t *testing.T) {
	t.Parallel()
	if !report.ShouldHoldForRestart(tree.DepthMain, true) {
		t.Fatal("depth 0 should hold on restart")
	}
	if report.ShouldHoldForRestart(tree.DepthChild, true) {
		t.Fatal("depth 1 must never hold on restart")
	}

	entries := []report.Entry{
		{
			ChildID: "c1", Title: "Build", Round: 1, AssignedRoundIndex: 1,
			Origin: contract.OriginAssigned, Status: contract.Completed, ResultText: "Done",
			OutstandingChildren: []report.ChildBrief{{ID: "c2", Title: "Leaf", Status: contract.Running}},
		},
		{
			ChildID: "c1", Title: "Build", Round: 2, Origin: contract.OriginWoken,
			Status: contract.Completed, ResultText: "Leaf finished",
		},
	}
	mainCtx := report.FormatWakeContext(tree.DepthMain, entries, nil)
	for _, want := range []string{
		"这是你发的第 1 条消息之后的结果",
		"子任务处理了它的下级返回的结果",
		"Unfinished sub-tasks of this task",
		"Perform the overall verification",
	} {
		if !strings.Contains(mainCtx, want) {
			t.Errorf("main wake missing %q in:\n%s", want, mainCtx)
		}
	}

	childCtx := report.FormatWakeContext(tree.DepthChild, entries[:1], nil)
	if !strings.Contains(childCtx, "report up to your parent automatically") {
		t.Fatalf("depth-1 wake missing closing prompt:\n%s", childCtx)
	}

	attached := report.FormatAttachedContext(entries[:1])
	if !strings.Contains(attached, "previous round was cancelled") || !strings.Contains(attached, "Done") {
		t.Fatalf("attached context = %q", attached)
	}
}
