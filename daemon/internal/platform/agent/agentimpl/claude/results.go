package claude

import (
	"encoding/json"
	"fmt"
	"strings"

	"github.com/chovy-ai/batonai/daemon/internal/platform/agent"
	"github.com/chovy-ai/batonai/daemon/internal/platform/agent/agentimpl/adapter"
)

func (c *claudeConn) toolOutput(raw json.RawMessage) (string, []*agent.Item) {
	var text string
	if json.Unmarshal(raw, &text) == nil {
		return text, nil
	}
	var blocks []claudeBlock
	if json.Unmarshal(raw, &blocks) != nil {
		return "", nil
	}
	parts := make([]string, 0, len(blocks))
	var images []*agent.Item
	for i := range blocks {
		block := &blocks[i]
		if block.Type == "image" {
			if image := adapter.DecodeImage(c.logger, block.Source.MimeType, block.Source.Data); image != nil && len(images) < adapter.MaxImagesPerResult {
				images = append(images, image)
			}
		} else if block.Text != "" {
			parts = append(parts, block.Text)
		}
	}
	return strings.Join(parts, "\n"), images
}

func completeClaudeTool(item *agent.Item, output string, result json.RawMessage, failed bool) {
	item.Status = agent.ItemCompleted
	if failed {
		item.Status = agent.ItemFailed
	}
	switch item.Kind {
	case agent.ItemCommand, agent.ItemToolCall:
		item.Output = output
		if string(result) != "null" {
			item.Result = result
		}
	case agent.ItemFileChange:
		// The file change owns the patch fields.
	case agent.ItemAssistantText, agent.ItemReasoning, agent.ItemImage, agent.ItemCompaction, agent.ItemBackgroundTask, agent.ItemError:
		return
	}
	applyClaudeEdits(item, result)
}

type claudeHunk struct {
	OldStart *int      `json:"oldStart"`
	OldLines *int      `json:"oldLines"`
	NewStart *int      `json:"newStart"`
	NewLines *int      `json:"newLines"`
	Lines    *[]string `json:"lines"`
}

type claudeToolResult struct {
	FilePath string       `json:"filePath"`
	Patch    []claudeHunk `json:"structuredPatch"`
	BashEdit *struct {
		Files []struct {
			Path  string       `json:"filePath"`
			Hunks []claudeHunk `json:"hunks"`
		} `json:"files"`
		ChangedFiles []string `json:"changedFiles"`
		MoreFiles    int      `json:"moreFiles"`
	} `json:"bashEditDiff"`
}

func applyClaudeEdits(item *agent.Item, raw json.RawMessage) {
	if item.Kind != agent.ItemCommand && item.Kind != agent.ItemFileChange {
		return
	}
	var result claudeToolResult
	if json.Unmarshal(raw, &result) != nil {
		return
	}
	if item.Kind == agent.ItemCommand {
		applyBashEdits(item, &result)
		return
	}
	patch := unifiedHunks(result.Patch)
	if result.FilePath == "" && patch == "" {
		return
	}
	changes := append([]agent.FileEdit{}, (*item.Changes)...)
	for i := range changes {
		if result.FilePath == "" || changes[i].Path == result.FilePath {
			changes[i].Diff = patch
			item.Changes = &changes
			return
		}
	}
	changes = append(changes, agent.FileEdit{Path: result.FilePath, Kind: agent.FileUpdate, Diff: patch})
	item.Changes = &changes
}

func applyBashEdits(item *agent.Item, result *claudeToolResult) {
	diff := result.BashEdit
	if diff == nil {
		return
	}
	var changes []agent.FileEdit
	seen := make(map[string]bool)
	item.ChangesIncomplete = diff.MoreFiles > 0
	for _, file := range diff.Files {
		if file.Path == "" || seen[file.Path] {
			continue
		}
		patch := unifiedHunks(file.Hunks)
		changes = append(changes, agent.FileEdit{Path: file.Path, Kind: agent.FileUpdate, Diff: patch})
		item.ChangesIncomplete = item.ChangesIncomplete || patch == ""
		seen[file.Path] = true
	}
	for _, path := range diff.ChangedFiles {
		if path == "" || seen[path] {
			continue
		}
		changes = append(changes, agent.FileEdit{Path: path, Kind: agent.FileUpdate})
		item.ChangesIncomplete = true
		seen[path] = true
	}
	if len(changes) != 0 {
		item.Changes = &changes
	}
}

func unifiedHunks(hunks []claudeHunk) string {
	var patch strings.Builder
	for _, h := range hunks {
		if !validLineRange(h.OldStart, h.OldLines) || !validLineRange(h.NewStart, h.NewLines) || h.Lines == nil {
			return ""
		}
		fmt.Fprintf(&patch, "@@ -%d,%d +%d,%d @@\n", *h.OldStart, *h.OldLines, *h.NewStart, *h.NewLines)
		for _, line := range *h.Lines {
			if line == "" {
				return ""
			}
			patch.WriteString(line)
			patch.WriteByte('\n')
		}
	}
	return patch.String()
}

func validLineRange(start, count *int) bool {
	return start != nil && count != nil && *start >= 0 && *count >= 0
}
