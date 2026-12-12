package execution

import (
	"fmt"
	"maps"
	"slices"
	"strings"

	"github.com/chovy-ai/batonai/daemon/internal/modules/issue/contract"
)

const issueMCPInstructions = `You are working on an assigned BatonAI Task Board issue.
Use the "issue" MCP server tools to coordinate with the board:
- get_issue: inspect full issue details and recent comments
- list_issue_files: list attached files (with local paths) and referenced local paths
- add_comment: post progress updates, findings, or final summary back to the issue
- update_issue_status: update the issue status when work is blocked, ready for review, or completed
- list_sub_issues / create_sub_issue: inspect or break down work into sub-issues when helpful`

func buildRuntimeLaunch(
	issueID, sessionID string,
	agent *AgentConfig,
	skills []AgentSkill,
	mem MemoryTurn,
) *RuntimeLaunch {
	return &RuntimeLaunch{
		IssueID:               issueID,
		SessionID:             sessionID,
		Provider:              agent.Provider,
		Instructions:          buildAgentInstructions(agent, mem.Instructions),
		MemoryAttached:        mem.Attached,
		MemoryDirs:            slices.Clone(mem.WritableDirs),
		Env:                   maps.Clone(agent.CustomEnv),
		Args:                  slices.Clone(agent.CustomArgs),
		MCPServers:            maps.Clone(agent.MCPServers),
		Skills:                slices.Clone(skills),
		DisabledRuntimeSkills: slices.Clone(agent.DisabledRuntimeSkills),
	}
}

func buildAgentInstructions(agent *AgentConfig, memoryInstructions string) string {
	var parts []string
	if text := strings.TrimSpace(agent.Instructions); text != "" {
		parts = append(parts, text)
	}
	if mem := strings.TrimSpace(memoryInstructions); mem != "" {
		parts = append(parts, mem)
	}
	parts = append(parts, issueMCPInstructions)
	return strings.Join(parts, "\n\n")
}

func buildInitialPrompt(
	issue *contract.Issue,
	labels []contract.IssueLabel,
	files []contract.FileRef,
	paths []contract.PathRef,
	proj *ProjectInfo,
) string {
	var b strings.Builder
	fmt.Fprintf(&b, "# Issue #%d: %s\n", issue.Number, issue.Title)
	fmt.Fprintf(&b, "- Issue ID: %s\n", issue.ID)
	fmt.Fprintf(&b, "- Status: %s\n", issue.Status)
	fmt.Fprintf(&b, "- Priority: %s\n", issue.Priority)
	if proj != nil {
		fmt.Fprintf(&b, "- Project: %s (%s)\n", proj.Title, proj.ID)
	}
	if len(labels) > 0 {
		names := make([]string, 0, len(labels))
		for i := range labels {
			names = append(names, labels[i].Name)
		}
		fmt.Fprintf(&b, "- Labels: %s\n", strings.Join(names, ", "))
	}
	if desc := strings.TrimSpace(issue.Description); desc != "" {
		b.WriteString("\n## Description\n")
		b.WriteString(desc)
		b.WriteString("\n")
	}
	if len(files) > 0 {
		b.WriteString("\n## Attached Files\n")
		for _, f := range files {
			fmt.Fprintf(&b, "- %s (%s, %d bytes) [file_id: %s]\n", f.Name, f.MimeType, f.Size, f.ID)
		}
	}
	if len(paths) > 0 {
		b.WriteString("\n## Referenced Local Paths\n")
		for _, p := range paths {
			fmt.Fprintf(&b, "- [%s] %s\n", p.Kind, p.Path)
		}
	}
	b.WriteString("\nPlease work on this issue and report your progress or final result via the issue MCP tools (or your final response).")
	return b.String()
}

func buildCommentPrompt(issue *contract.Issue, comments []contract.IssueComment) string {
	var b strings.Builder
	fmt.Fprintf(&b, "# New Comment(s) on Issue #%d: %s\n", issue.Number, issue.Title)
	for i := range comments {
		c := &comments[i]
		fmt.Fprintf(&b, "\n## Comment (%s)\n%s\n", c.ID, strings.TrimSpace(c.Content))
		if len(c.Files) > 0 {
			b.WriteString("Attached files:\n")
			for _, f := range c.Files {
				fmt.Fprintf(&b, "- %s (%s) [file_id: %s]\n", f.Name, f.MimeType, f.ID)
			}
		}
		if len(c.Paths) > 0 {
			b.WriteString("Referenced paths:\n")
			for _, p := range c.Paths {
				fmt.Fprintf(&b, "- [%s] %s\n", p.Kind, p.Path)
			}
		}
	}
	b.WriteString("\nPlease address the comment(s) above and reply on the issue.")
	return b.String()
}

func buildCommentSteerText(c *contract.IssueComment) string {
	return fmt.Sprintf("New user comment on this issue (%s):\n\n%s", c.ID, strings.TrimSpace(c.Content))
}

func detachedInput(items []DetachedInteraction) RuntimeSendInput {
	resumed := make([]string, 0, len(items))
	lines := make([]string, 0, len(items))
	for _, item := range items {
		resumed = append(resumed, item.ID)
		line := fmt.Sprintf("The daemon restarted while waiting for your %s. User response (%s): %s", item.Kind, item.Status, item.Answer)
		if item.Request != "" {
			line += "\nOriginal request: " + item.Request
		}
		lines = append(lines, line)
	}
	return RuntimeSendInput{
		Text:                strings.Join(lines, "\n\n"),
		ResumesInteractions: resumed,
	}
}

func excerpt(text string, limit int) string {
	runes := []rune(strings.Join(strings.Fields(text), " "))
	if len(runes) <= limit {
		return string(runes)
	}
	return string(runes[:limit])
}
