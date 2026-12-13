// Package report formats wake-up and attached report contexts for parent sessions across tree depths.
package report

import (
	"fmt"
	"strings"
	"unicode/utf8"

	"github.com/chovy-ai/batonai/daemon/internal/modules/delegation/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/delegation/internal/biz/tree"
)

// MaxReportBytes caps individual result text included in a wake report.
const MaxReportBytes = 16 * 1024

// ChildBrief summarizes one unfinished sibling or sub-child task.
type ChildBrief struct {
	ID     string
	Title  string
	Status string
}

// Entry is one finished unreported round ready to report to its parent.
type Entry struct {
	ChildID             string
	Title               string
	Round               int64
	AssignedRoundIndex  int32
	Origin              string // contract.OriginAssigned or contract.OriginWoken
	Status              string
	ResultText          string
	ErrorMsg            string
	OutstandingChildren []ChildBrief
}

// ShouldHoldForRestart returns true when a wake should be held paused with 202014 (depth 0 only).
func ShouldHoldForRestart(recipientDepth int, interruptedByRestart bool) bool {
	return recipientDepth == tree.DepthMain && interruptedByRestart
}

// FormatWakeContext renders the provider-only report text for a parent wake submission.
func FormatWakeContext(recipientDepth int, entries []Entry, otherActive []ChildBrief) string {
	var b strings.Builder
	for i := range entries {
		if i > 0 {
			b.WriteString("\n---\n")
		}
		writeEntry(&b, &entries[i])
	}
	if len(otherActive) > 0 {
		b.WriteString("\n")
		for _, child := range otherActive {
			fmt.Fprintf(&b, "Other task %s (%q): %s\n", child.ID, child.Title, child.Status)
		}
	} else {
		b.WriteString("\n")
		if recipientDepth == tree.DepthMain {
			b.WriteString("All sub-tasks have ended. Perform the overall verification, then report what was done, your decisions, and decisions needed from the user.\n")
		} else {
			b.WriteString("All your sub-tasks have ended. Finish your turn with your summary; it will report up to your parent automatically.\n")
		}
	}
	return strings.TrimSpace(b.String())
}

// FormatAttachedContext renders unreported child results attached to a cancelled depth-1 task's next send.
func FormatAttachedContext(entries []Entry) string {
	if len(entries) == 0 {
		return ""
	}
	var b strings.Builder
	b.WriteString("Unreported sub-task results collected while your previous round was cancelled:\n\n")
	for i := range entries {
		if i > 0 {
			b.WriteString("\n---\n")
		}
		writeEntry(&b, &entries[i])
	}
	return strings.TrimSpace(b.String())
}

func writeEntry(b *strings.Builder, e *Entry) {
	if e.Origin == contract.OriginWoken {
		fmt.Fprintf(b, "Task %s (%q) — 子任务处理了它的下级返回的结果 — status: %s\n", e.ChildID, e.Title, e.Status)
	} else {
		roundNum := int64(e.AssignedRoundIndex)
		if roundNum <= 0 {
			roundNum = e.Round
		}
		fmt.Fprintf(b, "Task %s (%q) — 这是你发的第 %d 条消息之后的结果 — status: %s\n", e.ChildID, e.Title, roundNum, e.Status)
	}
	if e.ErrorMsg != "" {
		fmt.Fprintf(b, "Error: %s\n", e.ErrorMsg)
	}
	if text := strings.TrimSpace(e.ResultText); text != "" {
		b.WriteString(limited(text, MaxReportBytes))
		b.WriteString("\n")
	}
	if len(e.OutstandingChildren) > 0 {
		b.WriteString("Unfinished sub-tasks of this task:\n")
		for _, c := range e.OutstandingChildren {
			fmt.Fprintf(b, "- %s (%q): %s\n", c.ID, c.Title, c.Status)
		}
	}
}

func limited(text string, n int) string {
	if len(text) <= n {
		return text
	}
	for n > 0 && !utf8.RuneStart(text[n]) {
		n--
	}
	return text[:n]
}
