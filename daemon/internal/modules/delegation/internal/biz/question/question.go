// Package question implements multi-hop question routing, handover rules, and prompt formatting.
package question

import (
	"fmt"
	"strings"

	"github.com/chovy-ai/batonai/daemon/internal/modules/delegation/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/delegation/internal/biz/tree"
)

// Record is one persisted question routing row.
type Record struct {
	ChildSessionID  string
	InteractionID   string
	Route           string // contract.RouteParent or contract.RouteUser
	HolderSessionID string
	SubmissionID    string
	ParentTurnID    string
	Note            string
	AnsweredBy      string // "", contract.RouteParent, or contract.RouteUser
}

// ParentState summarizes whether an ancestor can accept a routed question right now.
type ParentState struct {
	RootArchived         bool
	Running              bool
	QueuePaused          bool
	InterruptedByRestart bool
}

// Available reports whether a parent session can receive a routed question.
func (s ParentState) Available() (bool, string) {
	switch {
	case s.RootArchived:
		return false, "archived"
	case s.Running:
		return false, "parent_busy"
	case s.QueuePaused || s.InterruptedByRestart:
		return false, "queue_paused"
	default:
		return true, ""
	}
}

// InitialRoute decides whether a newly requested child question goes to the parent or directly to the user.
func InitialRoute(secret bool, parent ParentState) (route, reason string) {
	if secret {
		return contract.RouteUser, "secret"
	}
	if ok, why := parent.Available(); !ok {
		return contract.RouteUser, why
	}
	return contract.RouteParent, ""
}

// HandoverNext decides whether a holder handing over a question escalates to its own parent or to the user.
func HandoverNext(holderDepth int, holderParent ParentState) (escalateToParent bool, reason string) {
	if holderDepth != tree.DepthChild {
		return false, "handed_over"
	}
	if ok, why := holderParent.Available(); !ok {
		return false, why
	}
	return true, ""
}

// AppendNote appends a handover note to any existing handover notes.
func AppendNote(existing, added string) string {
	existing = strings.TrimSpace(existing)
	added = strings.TrimSpace(added)
	switch {
	case existing == "":
		return added
	case added == "":
		return existing
	default:
		return existing + "\n" + added
	}
}

// FormatQuestionContext renders the provider-only prompt sent to the holder session.
func FormatQuestionContext(childID, interactionID, questionsJSON, note string, holderDepth int) string {
	var b strings.Builder
	fmt.Fprintf(&b, "Task %s asks interaction %s:\n%s\n", childID, interactionID, questionsJSON)
	if note = strings.TrimSpace(note); note != "" {
		fmt.Fprintf(&b, "Handover note:\n%s\n", note)
	}
	if holderDepth == tree.DepthChild {
		b.WriteString("Use delegation_answer to answer if certain; otherwise set handover=true with a note to escalate to your parent.")
	} else {
		b.WriteString("Use delegation_answer to answer if certain; otherwise set handover=true with a note to hand over the original question to the user.")
	}
	return b.String()
}
