// Package grant implements conservative approval classification and root_session tree-wide grant matching.
package grant

import (
	"encoding/json"
	"strings"

	"github.com/chovy-ai/batonai/daemon/internal/modules/delegation/contract"
)

// Rule is one tree-wide approval grant scoped to a root session.
type Rule struct {
	RootSessionID string
	Action        string
	Pattern       string
}

// ApprovalClass conservatively normalizes provider approval payloads; shell composition never matches.
func ApprovalClass(requestJSON json.RawMessage) (action, pattern string, ok bool) {
	var approval contract.Approval
	if json.Unmarshal(requestJSON, &approval) != nil {
		return "", "", false
	}
	tool := strings.ToLower(approval.Tool)
	switch tool {
	case "bash", "command", "run_command", "execute_command", "terminal":
		command := approval.Command
		if command == "" {
			var input struct {
				Command     string `json:"command"`
				CommandLine string `json:"CommandLine"`
			}
			if json.Unmarshal(approval.Input, &input) != nil {
				return "", "", false
			}
			command = input.Command
			if command == "" {
				command = input.CommandLine
			}
		}
		if strings.ContainsAny(command, "|&;()`$<>\r\n") {
			return "", "", false
		}
		words := strings.Fields(command)
		if len(words) == 0 {
			return "", "", false
		}
		return "command", strings.Join(words[:min(2, len(words))], " "), true
	case "file_change", "edit", "write", "multiedit", "apply_patch", "replace_file_content", "multi_replace_file_content", "write_to_file":
		return "file_change", "", true
	default:
		if approval.Tool == "" || tool == "exitplanmode" {
			return "", "", false
		}
		return "tool", approval.Tool, true
	}
}

// Matches reports whether any grant rule covers (action, pattern).
func Matches(rules []Rule, action, pattern string) bool {
	for i := range rules {
		if rules[i].Action == action && rules[i].Pattern == pattern {
			return true
		}
	}
	return false
}

// ValidScope reports whether scope is an accepted approval scope value.
func ValidScope(scope string) bool {
	switch scope {
	case "", contract.ScopeOnce, contract.ScopeSession, contract.ScopeRootSession:
		return true
	default:
		return false
	}
}
