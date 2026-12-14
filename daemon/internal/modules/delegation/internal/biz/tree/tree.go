// Package tree defines 2-level delegation tree depth, eligibility, ownership, and per-depth prompt text.
package tree

import (
	"fmt"
	"strings"

	"github.com/chovy-ai/batonai/daemon/internal/modules/delegation/contract"
)

// Depth levels of the 2-level call tree.
const (
	DepthMain   = 0 // router / main conversation
	DepthChild  = 1 // direct child of main; may delegate to depth 2
	DepthLeaf   = 2 // grandchild; cannot delegate further
	MaxDepth    = DepthLeaf
	MaxDirCount = 10
)

// Node is a minimal read model of one session in the delegation tree.
type Node struct {
	ID            string
	ParentID      string
	RootID        string
	Depth         int
	AgentID       string
	Cwd           string
	Archived      bool
	RunningTurnID string
}

// TargetMention is one structured @-mention target from a user submission.
type TargetMention struct {
	Kind string
	ID   string
	Name string
}

// DepthOf derives a session's depth from its parent and root IDs.
func DepthOf(parentID, rootID string) int {
	if parentID == "" {
		return DepthMain
	}
	if parentID == rootID {
		return DepthChild
	}
	return DepthLeaf
}

// RootOf returns the root session ID for a node (its own ID when it is a main session).
func RootOf(id, rootID string) string {
	if rootID != "" {
		return rootID
	}
	return id
}

// CanDelegate reports whether a session at depth may invoke delegation tools.
func CanDelegate(depth int) bool {
	return depth == DepthMain || depth == DepthChild
}

// ValidateCaller enforces depth eligibility and optional running-turn requirements.
func ValidateCaller(node *Node, requireRunning bool) error {
	if !CanDelegate(node.Depth) {
		return contract.ErrCallerInvalid
	}
	if requireRunning && node.RunningTurnID == "" {
		return contract.ErrNoRunningTurn
	}
	return nil
}

// CheckOwned verifies that child is a direct child of parentID.
func CheckOwned(parentID string, child *Node) error {
	if child.ParentID == "" || child.ParentID != parentID {
		return contract.ErrTaskNotFound
	}
	return nil
}

// DefaultCwd picks the default working directory when delegation_create omits cwd.
// Depth 0 uses the default workspace; depth 1 inherits its own cwd.
func DefaultCwd(caller *Node, defaultWorkspace string) string {
	if caller.Depth == DepthMain && defaultWorkspace != "" {
		return defaultWorkspace
	}
	return caller.Cwd
}

// ToolNames returns the fully-qualified allowlist for sessions that may delegate.
func ToolNames() []string {
	return []string{
		"mcp__batonai_delegation__delegation_targets",
		"mcp__batonai_delegation__delegation_create",
		"mcp__batonai_delegation__delegation_send",
		"mcp__batonai_delegation__delegation_read",
		"mcp__batonai_delegation__delegation_cancel",
		"mcp__batonai_delegation__delegation_answer",
	}
}

// Instructions returns the delegation guidance for a session at depth (DT §8).
func Instructions(depth int) string {
	switch depth {
	case DepthMain:
		return mainInstructions
	case DepthChild:
		return childInstructions
	default:
		return leafInstructions
	}
}

// MentionsContext renders user-mentioned targets into provider-only context.
func MentionsContext(mentions []TargetMention) string {
	if len(mentions) == 0 {
		return ""
	}
	var b strings.Builder
	b.WriteString("User-mentioned delegation targets (verify availability via delegation_targets or delegation_create):\n")
	for _, m := range mentions {
		if m.Kind == "" || m.ID == "" {
			continue
		}
		if m.Name != "" {
			fmt.Fprintf(&b, "- %s:%s (%s)\n", m.Kind, m.ID, m.Name)
		} else {
			fmt.Fprintf(&b, "- %s:%s\n", m.Kind, m.ID)
		}
	}
	return strings.TrimSpace(b.String())
}

const mainInstructions = `Use batonai_delegation tools to delegate substantial independent work, or a small task when a suitable agent has special expertise. Do small routine work yourself.
Before delegation, ask together any foreseeable key decisions: changes in goal or scope; irreversible or externally impactful actions; alternatives with a user-visible difference; conflicting requirements or missing essential information; a task still failing after three revision requests. Otherwise begin directly.
Use delegation_targets to find provider and agent IDs and recently used directories. User mentions include structured target IDs. delegation_create takes target {kind,id}, title, task, and optional cwd, model, and reasoning_effort. For preset agent targets, do not pass model or reasoning_effort. State the goal, acceptance criteria, decisions already made, and what requires a question. Children see only the task text you pass; name any workspace paths in it.
After dispatching, end your turn. Do not poll or wait: results and questions wake you automatically. Check every result, read its steps or inspect the workspace when useful, and use delegation_send to have the same task continue with its context. After three unsuccessful revision requests ask the user.
Answer a worker question with delegation_answer if you know the answer. If it is a key decision or uncertain, hand over the original question to the user. Never approve permissions for a child: approvals always go to the user. delegation_cancel cancels only that task's latest assigned round.
When all tasks finish, perform an overall verification. Summarize: what was done; decisions you made for the user; decisions still needed from the user.`

const childInstructions = `You are executing a delegated sub-task for a parent session. Follow the stated scope and acceptance criteria.
You may use batonai_delegation tools to delegate independent leaf sub-tasks (your children cannot delegate further). After dispatching sub-tasks, finish your turn—their results and questions will wake you automatically, and when your woken turn ends your summary reports up automatically.
Answer your child's question with delegation_answer if you know the answer; otherwise hand it over to your parent with a note. Never approve permissions for a child.
Finish with these headings: Result; Changes; Validation; Decisions made; Unfinished work or decisions needed. Report evidence and limitations accurately.`

const leafInstructions = `You are executing a leaf sub-task for a parent session. Work in the assigned directory. Do not delegate further. Follow the stated scope and acceptance criteria. Ask when a required decision is missing. Finish with these headings: Result; Changes; Validation; Decisions made; Unfinished work or decisions needed. Report evidence and limitations accurately.`
