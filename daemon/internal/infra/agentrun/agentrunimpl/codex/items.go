package codex

import (
	"encoding/json"
	"strings"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun/agentrunimpl/adapter"
)

type codexItem struct {
	Type        string          `json:"type"`
	ID          string          `json:"id"`
	Status      string          `json:"status"`
	Text        *string         `json:"text"`
	Summary     []string        `json:"summary"`
	Content     []string        `json:"content"`
	ProcessID   string          `json:"processId"`
	Command     string          `json:"command"`
	Cwd         string          `json:"cwd"`
	Output      *string         `json:"aggregatedOutput"`
	Exit        *int            `json:"exitCode"`
	Duration    *int64          `json:"durationMs"`
	Changes     []codexChange   `json:"changes"`
	Server      string          `json:"server"`
	Tool        string          `json:"tool"`
	Args        json.RawMessage `json:"arguments"`
	Result      json.RawMessage `json:"result"`
	Error       json.RawMessage `json:"error"`
	Success     *bool           `json:"success"`
	Query       string          `json:"query"`
	Action      json.RawMessage `json:"action"`
	Items       json.RawMessage `json:"contentItems"`
	LegacyItems json.RawMessage `json:"content_items"`
}

func (c *codexConn) onDelta(params json.RawMessage, field agentrun.DeltaField) {
	var n struct {
		ItemID string `json:"itemId"`
		Delta  string `json:"delta"`
	}
	if err := json.Unmarshal(params, &n); err != nil || n.Delta == "" {
		return
	}
	id := c.itemID(n.ItemID)
	if id == "" {
		return
	}
	if result := c.commandResults[id]; field == agentrun.DeltaOutput && result != nil {
		// Settled turns are read from final snapshots. Keep late output in that snapshot.
		updated := *result
		updated.Output += n.Delta
		c.commandResults[id] = &updated
		c.emit(&agentrun.Event{Type: agentrun.EventItemCompleted, Item: &updated})
		return
	}
	if c.itemText == nil {
		c.itemText = make(map[string]*strings.Builder)
	}
	buf := c.itemText[id]
	if buf == nil {
		buf = new(strings.Builder)
		c.itemText[id] = buf
	}
	buf.WriteString(n.Delta)
	c.emit(&agentrun.Event{Type: agentrun.EventItemDelta, Delta: &agentrun.Delta{ID: id, Field: field, Text: n.Delta}})
}

func (c *codexConn) onItem(params json.RawMessage, typ agentrun.EventType) {
	var n struct {
		Item json.RawMessage `json:"item"`
	}
	var native codexItem
	if json.Unmarshal(params, &n) != nil || json.Unmarshal(n.Item, &native) != nil {
		c.logger.Warn("parse malformed codex item")
		return
	}
	if native.Type == "imageGeneration" {
		c.onGeneratedImage(&native, typ)
		return
	}
	completed := typ == agentrun.EventItemCompleted
	continued := native.Type == "commandExecution" && c.linkTerminal(&native)
	started := c.itemStarts[native.ID]
	if continued && started != nil {
		if !completed {
			return
		}
		native.Command, native.Cwd = started.Command, started.Cwd
	}
	if completed && started != nil {
		native.applyStart(started)
	}
	item := codexToItem(&native, completed)
	if item == nil {
		return
	}
	item.ID = c.itemID(native.ID)
	if item.ID == "" {
		return
	}
	if completed {
		delete(c.itemStarts, native.ID)
		c.finishItem(item, &native, n.Item)
		c.rememberCommandResult(item)
		if started != nil && item.Kind == agentrun.ItemFileChange && native.Changes == nil {
			item.Changes = started.Changes
		}
	} else {
		if c.itemStarts == nil {
			c.itemStarts = make(map[string]*agentrun.Item)
		}
		c.itemStarts[native.ID] = item
	}
	c.emit(&agentrun.Event{Type: typ, Item: item})
	if completed {
		adapter.EmitImages(c.emit, c.adapter.ids, c.logger, c.toolImages(&native))
	}
}

func (c *codexConn) rememberCommandResult(item *agentrun.Item) {
	if item.Kind != agentrun.ItemCommand {
		return
	}
	if c.commandResults == nil {
		c.commandResults = make(map[string]*agentrun.Item)
	}
	c.commandResults[item.ID] = item
}

func (c *codexConn) linkTerminal(item *codexItem) bool {
	processID := item.ProcessID
	if processID == "" && item.Output != nil {
		_, tail, found := strings.Cut(*item.Output, "Process running with session ID ")
		if found {
			fields := strings.Fields(tail)
			if len(fields) > 0 {
				processID = strings.TrimRight(fields[0], ":")
			}
		}
	}
	if processID == "" {
		return false
	}
	if c.terminalItems == nil {
		c.terminalItems = make(map[string]string)
	}
	if original := c.terminalItems[processID]; original != "" {
		if original == item.ID {
			return false
		}
		c.itemIDs[item.ID] = c.itemID(original)
		item.ID = original
		return true
	}
	c.terminalItems[processID] = item.ID
	return false
}

func (it *codexItem) applyStart(started *agentrun.Item) {
	if it.Command == "" {
		it.Command = started.Command
	}
	if it.Cwd == "" {
		it.Cwd = started.Cwd
	}
	if it.Tool == "" {
		it.Tool = started.Tool
	}
	if it.Server == "" {
		it.Server = started.Server
	}
	if codexJSON(it.Args) == nil {
		it.Args = started.Input
	}
}

// itemID is used by notifications and server requests on the app-server reader.
func (c *codexConn) itemID(ref string) string {
	if ref == "" {
		return ""
	}
	if id := c.itemIDs[ref]; id != "" {
		return id
	}
	id, err := c.adapter.ids.New()
	if err != nil {
		c.logger.Error("generate codex item ID", "error", err)
		return ""
	}
	c.itemIDs[ref] = id.String()
	return id.String()
}

// codexToItem maps a thread item, ignoring provider user messages.
func codexToItem(it *codexItem, completed bool) *agentrun.Item {
	item := &agentrun.Item{Status: codexItemStatus(it.Status, completed)}
	switch it.Type {
	case "agentMessage":
		item.Kind, item.Text = agentrun.ItemAssistantText, new("")
		if it.Text != nil {
			item.Text = it.Text
		}
	case "reasoning":
		parts := make([]string, 0, len(it.Summary)+len(it.Content))
		parts = append(parts, it.Summary...)
		parts = append(parts, it.Content...)
		item.Kind, item.Text = agentrun.ItemReasoning, new(strings.Join(parts, "\n\n"))
	case "commandExecution":
		if it.Command == "" {
			return nil
		}
		item.Kind, item.Command, item.Cwd, item.ExitCode = agentrun.ItemCommand, it.Command, it.Cwd, it.Exit
		if it.Duration != nil && *it.Duration >= 0 {
			item.DurationMS = it.Duration
		}
		if it.Output != nil {
			item.Output = *it.Output
		}
	case "fileChange":
		item.Kind, item.Changes = agentrun.ItemFileChange, new(codexChanges(it.Changes))
	case "contextCompaction":
		item.Kind = agentrun.ItemCompaction
	case "mcpToolCall", "dynamicToolCall":
		if it.Tool == "" {
			return nil
		}
		item.Kind, item.Tool, item.Server, item.Input = agentrun.ItemToolCall, it.Tool, it.Server, codexJSON(it.Args)
	case "webSearch":
		item.Kind, item.Tool = agentrun.ItemToolCall, "WebSearch"
		params := struct {
			Query  string          `json:"query"`
			Action json.RawMessage `json:"action,omitempty"`
		}{Query: it.Query, Action: codexJSON(it.Action)}
		data, err := json.Marshal(params)
		if err == nil {
			item.Input = data
		}
	default:
		return nil
	}
	return item
}

func (c *codexConn) finishItem(item *agentrun.Item, native *codexItem, raw json.RawMessage) {
	if item.Kind == agentrun.ItemCompaction && item.Status == agentrun.ItemCompleted {
		c.mu.Lock()
		c.turn.compacted = true
		c.mu.Unlock()
	}
	buf := c.itemText[item.ID]
	delete(c.itemText, item.ID)
	if buf != nil {
		switch item.Kind {
		case agentrun.ItemAssistantText, agentrun.ItemReasoning:
			if *item.Text == "" {
				item.Text = new(buf.String())
			}
		case agentrun.ItemCommand:
			if native.Output == nil {
				item.Output = buf.String()
			}
		case agentrun.ItemFileChange, agentrun.ItemToolCall, agentrun.ItemImage, agentrun.ItemCompaction, agentrun.ItemBackgroundTask, agentrun.ItemDelegation, agentrun.ItemError:
		}
	}
	if item.Kind != agentrun.ItemToolCall {
		return
	}
	if native.Type == "webSearch" {
		item.Result = raw
		return
	}
	item.Result = codexJSON(native.Result)
	failure := codexJSON(native.Error)
	if (failure != nil || native.Success != nil && !*native.Success) && item.Status != agentrun.ItemDeclined {
		item.Status = agentrun.ItemFailed
	}
	if failure != nil {
		item.Output = codexToolOutput(failure)
		return
	}
	item.Output = codexToolOutput(codexToolBlocks(native))
}

func codexItemStatus(status string, completed bool) agentrun.ItemStatus {
	switch status {
	case "failed":
		return agentrun.ItemFailed
	case "declined":
		return agentrun.ItemDeclined
	case "completed":
		return agentrun.ItemCompleted
	default:
		if completed {
			return agentrun.ItemCompleted // items without a status field
		}
		return agentrun.ItemInProgress
	}
}

type codexChange struct {
	Path string          `json:"path"`
	Kind json.RawMessage `json:"kind"`
	Diff string          `json:"diff"`
}

func codexChanges(raw []codexChange) []agentrun.FileEdit {
	changes := make([]agentrun.FileEdit, 0, len(raw))
	for _, change := range raw {
		if change.Path == "" {
			continue
		}
		var kind struct {
			Type     agentrun.FileEditKind `json:"type"`
			MovePath string                `json:"move_path"`
		}
		if json.Unmarshal(change.Kind, &kind.Type) != nil && json.Unmarshal(change.Kind, &kind) != nil {
			kind.Type = agentrun.FileUpdate
		}
		if kind.MovePath != "" {
			kind.Type = agentrun.FileMove
		} else if kind.Type != agentrun.FileAdd && kind.Type != agentrun.FileDelete {
			kind.Type = agentrun.FileUpdate
		}
		changes = append(changes, agentrun.FileEdit{Path: change.Path, Kind: kind.Type, MovePath: kind.MovePath, Diff: change.Diff})
	}
	return changes
}

// codexJSON drops JSON null so absent results stay nil.
func codexJSON(raw json.RawMessage) json.RawMessage {
	if len(raw) == 0 || string(raw) == "null" {
		return nil
	}
	return raw
}
