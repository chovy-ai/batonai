package claude

import (
	"encoding/json"
	"fmt"
	"strings"

	"github.com/chovy-ai/batonai/daemon/internal/platform/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/platform/agentrun/agentrunimpl/adapter"
)

func (c *claudeConn) toolOutput(raw json.RawMessage) (string, []*agentrun.Item) {
	var text string
	if json.Unmarshal(raw, &text) == nil {
		return text, nil
	}
	var blocks []claudeBlock
	if json.Unmarshal(raw, &blocks) != nil {
		return "", nil
	}
	parts := make([]string, 0, len(blocks))
	var images []*agentrun.Item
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

func completeClaudeTool(item *agentrun.Item, output string, result json.RawMessage, failed bool) {
	item.Status = agentrun.ItemCompleted
	if failed {
		item.Status = agentrun.ItemFailed
	}
	switch item.Kind {
	case agentrun.ItemCommand, agentrun.ItemToolCall:
		item.Output = output
		if string(result) != "null" {
			item.Result = result
		}
	case agentrun.ItemFileChange:
		// The file change owns the patch fields.
	case agentrun.ItemAssistantText, agentrun.ItemReasoning, agentrun.ItemImage, agentrun.ItemCompaction, agentrun.ItemBackgroundTask, agentrun.ItemDelegation, agentrun.ItemError:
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

func applyClaudeEdits(item *agentrun.Item, raw json.RawMessage) {
	if item.Kind != agentrun.ItemCommand && item.Kind != agentrun.ItemFileChange {
		return
	}
	var result claudeToolResult
	if json.Unmarshal(raw, &result) != nil {
		return
	}
	if item.Kind == agentrun.ItemCommand {
		applyBashEdits(item, &result)
		return
	}
	patch := unifiedHunks(result.Patch)
	if result.FilePath == "" && patch == "" {
		return
	}
	changes := append([]agentrun.FileEdit{}, (*item.Changes)...)
	for i := range changes {
		if result.FilePath == "" || changes[i].Path == result.FilePath {
			changes[i].Diff = patch
			item.Changes = &changes
			return
		}
	}
	changes = append(changes, agentrun.FileEdit{Path: result.FilePath, Kind: agentrun.FileUpdate, Diff: patch})
	item.Changes = &changes
}

func applyBashEdits(item *agentrun.Item, result *claudeToolResult) {
	diff := result.BashEdit
	if diff == nil {
		return
	}
	var changes []agentrun.FileEdit
	seen := make(map[string]bool)
	item.ChangesIncomplete = diff.MoreFiles > 0
	for _, file := range diff.Files {
		if file.Path == "" || seen[file.Path] {
			continue
		}
		patch := unifiedHunks(file.Hunks)
		changes = append(changes, agentrun.FileEdit{Path: file.Path, Kind: agentrun.FileUpdate, Diff: patch})
		item.ChangesIncomplete = item.ChangesIncomplete || patch == ""
		seen[file.Path] = true
	}
	for _, path := range diff.ChangedFiles {
		if path == "" || seen[path] {
			continue
		}
		changes = append(changes, agentrun.FileEdit{Path: path, Kind: agentrun.FileUpdate})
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
