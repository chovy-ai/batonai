package claude

import (
	"bytes"
	"encoding/json"
	"fmt"
	"strings"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/platform/agentrun"
)

func (a *Adapter) claudeHistoryTurns(data []byte, created time.Time) ([]agentrun.NativeTurn, error) {
	var turns []agentrun.NativeTurn
	var current *agentrun.NativeTurn
	parser := &claudeConn{adapter: a, logger: a.logger, turn: newClaudeTurn()}
	parser.emit = func(event *agentrun.Event) {
		if current != nil && event.Type == agentrun.EventItemCompleted && event.Item != nil && event.Item.Kind != agentrun.ItemImage {
			current.Items = append(current.Items, *event.Item)
		}
	}
	finish := func() {
		if current != nil {
			current.Ref = parser.turn.lastRef
			turns = append(turns, *current)
			parser.turn = newClaudeTurn()
		}
	}
	for raw := range bytes.SplitSeq(data, []byte{'\n'}) {
		if len(raw) == 0 {
			continue
		}
		var row claudeLogEntry
		if err := json.Unmarshal(raw, &row); err != nil {
			return nil, fmt.Errorf("decode Claude native transcript: %w", err)
		}
		if row.Type == "user" && !row.Meta && !row.Summary {
			if prompt := claudeHistoryPrompt(row.Message); prompt != "" {
				finish()
				current = newClaudeHistoryTurn(row.Timestamp, created, prompt)
				continue
			}
		}
		if current != nil && (row.Type == "assistant" || row.Type == "user") {
			parser.dispatch(raw)
		}
	}
	finish()
	return turns, nil
}

func newClaudeHistoryTurn(start, fallback time.Time, prompt string) *agentrun.NativeTurn {
	if start.IsZero() {
		start = fallback
	}
	return &agentrun.NativeTurn{Status: agentrun.TurnCompleted, StartedAt: start, Prompt: prompt}
}

func claudeHistoryPrompt(raw json.RawMessage) string {
	var row struct {
		Content json.RawMessage `json:"content"`
	}
	if json.Unmarshal(raw, &row) != nil {
		return ""
	}
	var text string
	if json.Unmarshal(row.Content, &text) == nil {
		return strings.TrimSpace(text)
	}
	var blocks []claudeBlock
	if json.Unmarshal(row.Content, &blocks) != nil {
		return ""
	}
	var parts []string
	for i := range blocks {
		block := &blocks[i]
		switch block.Type {
		case "text":
			parts = append(parts, block.Text)
		case "image":
			parts = append(parts, "［原始图片保存在运行器会话中］")
		}
	}
	return strings.TrimSpace(strings.Join(parts, "\n"))
}
