package claude

import (
	"encoding/json"
	"errors"
	"fmt"
	"strings"

	"github.com/chovy-ai/batonai/daemon/internal/platform/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/platform/agentrun/agentrunimpl/adapter"
)

// claudeMessage is the union of stream-json lines the adapter reads.
type claudeMessage struct {
	Type           string          `json:"type"`
	Subtype        string          `json:"subtype"`
	UUID           string          `json:"uuid"`
	SessionID      string          `json:"session_id"`
	RequestID      string          `json:"request_id"`
	Request        json.RawMessage `json:"request"`
	Response       json.RawMessage `json:"response"`
	Event          json.RawMessage `json:"event"`
	MessageID      string          `json:"api_message_id"`
	Message        json.RawMessage `json:"message"`
	Parent         *string         `json:"parent_tool_use_id"`
	IsError        bool            `json:"is_error"`
	Result         string          `json:"result"`
	Errors         []string        `json:"errors"`
	ToolUseResult  json.RawMessage `json:"tool_use_result"`
	ToolUseID      string          `json:"tool_use_id"`
	ElapsedSeconds *float64        `json:"elapsed_time_seconds"`
	CostUSD        float64         `json:"total_cost_usd"`
	Usage          *claudeUsage    `json:"usage"`
}

type claudeUsage struct {
	Input       int64 `json:"input_tokens"`
	CacheCreate int64 `json:"cache_creation_input_tokens"`
	CacheRead   int64 `json:"cache_read_input_tokens"`
	Output      int64 `json:"output_tokens"`
}

type claudeBlock struct {
	Type      string          `json:"type"`
	ID        string          `json:"id"`
	Name      string          `json:"name"`
	Text      string          `json:"text"`
	Thinking  string          `json:"thinking"`
	Input     json.RawMessage `json:"input"`
	ToolUseID string          `json:"tool_use_id"`
	Content   json.RawMessage `json:"content"`
	IsError   bool            `json:"is_error"`
	Source    struct {
		MimeType string `json:"media_type"`
		Data     string `json:"data"`
	} `json:"source"`
}

// claudeTurn is the reader goroutine's view of the running turn.
type claudeTurn struct {
	blocks    map[int]*claudeStreamBlock // streamed text and thinking blocks by index
	streamed  map[string]bool            // API message IDs whose text was streamed
	tools     map[string]*agentrun.Item  // started tool items by native tool reference
	toolIDs   map[string]string          // native tool references to BatonAI item IDs
	lastRef   string                     // UUID of the last assistant message, for --resume-session-at
	context   *agentrun.ContextUsage
	compacted bool
}

type claudeStreamBlock struct {
	id   string
	kind agentrun.ItemKind
	text strings.Builder
}

func newClaudeTurn() claudeTurn {
	return claudeTurn{
		blocks: make(map[int]*claudeStreamBlock), streamed: make(map[string]bool), tools: make(map[string]*agentrun.Item),
		toolIDs: make(map[string]string),
	}
}

// dispatch handles one stdout line on the reader goroutine. Malformed lines are logged and
// skipped: the CLI prints non-JSON diagnostics in some versions.
func (c *claudeConn) dispatch(line []byte) {
	var m claudeMessage
	if err := json.Unmarshal(line, &m); err != nil {
		c.adapter.logger.Warn("skip claude output line", "error", err, "line", adapter.Truncate(c.redact.Text(string(line)), 200))
		return
	}
	switch m.Type {
	case "control_response":
		c.onControlResponse(m.Response)
	case "control_request":
		c.onControlRequest(m.RequestID, m.Request)
	case "control_cancel_request":
		c.withdraw(m.RequestID)
	case "system":
		switch m.Subtype {
		case "init":
			c.onInit(m.SessionID)
		case "compact_boundary":
			c.onCompaction(&m)
		case "task_started", "task_progress", "task_updated", "task_notification":
			c.onBackgroundTask(line)
		default:
		}
	case "stream_event":
		if m.Parent == nil {
			c.onStreamEvent(m.MessageID, m.Event)
		}
	case "assistant":
		if m.Parent == nil {
			c.onAssistant(&m)
		}
	case "user":
		c.onToolResults(m.Message, m.ToolUseResult)
	case "tool_progress":
		if m.Parent == nil {
			c.onToolProgress(m.ToolUseID, m.ElapsedSeconds)
		}
	case "result":
		c.onResult(&m)
	default:
	}
}

func (c *claudeConn) onControlResponse(raw json.RawMessage) {
	var r struct {
		Subtype   string          `json:"subtype"`
		RequestID string          `json:"request_id"`
		Response  json.RawMessage `json:"response"`
		Error     string          `json:"error"`
	}
	if err := json.Unmarshal(raw, &r); err != nil {
		c.adapter.logger.Warn("decode claude control response", "error", err)
		return
	}
	c.mu.Lock()
	wait, ok := c.waiters[r.RequestID]
	delete(c.waiters, r.RequestID)
	c.mu.Unlock()
	if !ok {
		c.logger.Debug("ignore unmatched claude control response", "control_request_id", r.RequestID)
		return
	}
	if r.Subtype == "error" {
		wait <- claudeControlResult{err: &agentrun.FailureError{Reason: agentrun.FailureProtocol, Err: errors.New(c.redact.Text(r.Error))}}
		return
	}
	wait <- claudeControlResult{response: r.Response}
}

// onInit records the session ID Claude reports. A pending or forked reference becomes a plain
// resumable one, reported through session.updated.
func (c *claudeConn) onInit(sessionID string) {
	if sessionID == "" || (!c.ref.Pending && c.ref.Session == sessionID) {
		return
	}
	c.ref = claudeRef{Session: sessionID}
	c.emit(&agentrun.Event{Type: agentrun.EventSessionUpdated, NativeRef: c.ref.encode()})
}

func (c *claudeConn) onStreamEvent(messageID string, raw json.RawMessage) {
	var ev struct {
		Type  string      `json:"type"`
		Index int         `json:"index"`
		Block claudeBlock `json:"content_block"`
		Delta struct {
			Type     string `json:"type"`
			Text     string `json:"text"`
			Thinking string `json:"thinking"`
		} `json:"delta"`
	}
	if err := json.Unmarshal(raw, &ev); err != nil {
		return
	}
	switch ev.Type {
	case "content_block_start":
		kind, ok := map[string]agentrun.ItemKind{"text": agentrun.ItemAssistantText, "thinking": agentrun.ItemReasoning}[ev.Block.Type]
		if !ok {
			return
		}
		id := c.newEventID("item")
		if id == "" {
			return
		}
		b := &claudeStreamBlock{id: id, kind: kind}
		b.text.WriteString(ev.Block.Text + ev.Block.Thinking)
		c.turn.blocks[ev.Index] = b
		c.turn.streamed[messageID] = true
		c.emit(&agentrun.Event{Type: agentrun.EventItemStarted, Item: &agentrun.Item{ID: b.id, Kind: kind, Status: agentrun.ItemInProgress, Text: new(b.text.String())}})
	case "content_block_delta":
		b := c.turn.blocks[ev.Index]
		text := ev.Delta.Text + ev.Delta.Thinking
		if b == nil || text == "" {
			return
		}
		b.text.WriteString(text)
		c.emit(&agentrun.Event{Type: agentrun.EventItemDelta, Delta: &agentrun.Delta{ID: b.id, Field: agentrun.DeltaText, Text: text}})
	case "content_block_stop":
		if b := c.turn.blocks[ev.Index]; b != nil {
			delete(c.turn.blocks, ev.Index)
			c.emit(&agentrun.Event{Type: agentrun.EventItemCompleted, Item: &agentrun.Item{
				ID: b.id, Kind: b.kind, Status: agentrun.ItemCompleted, Text: new(b.text.String()),
			}})
		}
	default:
	}
}

func (turn *claudeTurn) observeAssistant(message *claudeMessage, model string, usage *claudeUsage) {
	if message.UUID != "" {
		turn.lastRef = message.UUID
	}
	if usage == nil || message.Parent != nil {
		return
	}
	used := usage.Input + usage.CacheCreate + usage.CacheRead
	if used >= 0 {
		turn.context = &agentrun.ContextUsage{UsedTokens: used, Model: model}
	}
}

// onAssistant starts tool items and reports text that was not streamed.
func (c *claudeConn) onAssistant(m *claudeMessage) {
	var msg struct {
		ID      string        `json:"id"`
		Content []claudeBlock `json:"content"`
		Model   string        `json:"model"`
		Usage   *claudeUsage  `json:"usage"`
	}
	if err := json.Unmarshal(m.Message, &msg); err != nil {
		c.logger.Warn("skip malformed claude assistant message", "error", err)
		return
	}
	c.turn.observeAssistant(m, msg.Model, msg.Usage)
	for i := range msg.Content {
		b := &msg.Content[i]
		switch b.Type {
		case "tool_use":
			item := claudeToolItem(b)
			if item == nil {
				c.logger.Warn("discard malformed claude tool item")
				continue
			}
			item.ID = c.toolItemID(b.ID)
			if item.ID == "" {
				continue
			}
			c.turn.tools[b.ID] = item
			c.emit(&agentrun.Event{Type: agentrun.EventItemStarted, Item: item})
		case "text", "thinking":
			if c.turn.streamed[msg.ID] {
				continue
			}
			kind := agentrun.ItemAssistantText
			if b.Type == "thinking" {
				kind = agentrun.ItemReasoning
			}
			id := c.newEventID("item")
			if id == "" {
				continue
			}
			item := &agentrun.Item{ID: id, Kind: kind, Status: agentrun.ItemCompleted, Text: new(b.Text + b.Thinking)}
			c.emit(&agentrun.Event{Type: agentrun.EventItemStarted, Item: &agentrun.Item{ID: item.ID, Kind: kind, Status: agentrun.ItemInProgress, Text: new("")}})
			c.emit(&agentrun.Event{Type: agentrun.EventItemCompleted, Item: item})
		default:
		}
	}
}

func (c *claudeConn) onToolProgress(ref string, elapsed *float64) {
	item := c.turn.tools[ref]
	if item == nil || elapsed == nil || *elapsed < 0 || *elapsed >= float64(1<<63)/1000 {
		return
	}
	if item.Kind != agentrun.ItemCommand && item.Kind != agentrun.ItemToolCall {
		return
	}
	update := *item
	update.ElapsedMS = new(int64(*elapsed * 1000))
	c.turn.tools[ref] = &update
	c.emit(&agentrun.Event{Type: agentrun.EventItemUpdated, Item: &update})
}

func (c *claudeConn) onToolResults(raw, result json.RawMessage) {
	var msg struct {
		Content []claudeBlock `json:"content"`
	}
	if json.Unmarshal(raw, &msg) != nil {
		return // a plain-text user message, such as the interrupt notice
	}
	count := 0
	for i := range msg.Content {
		if msg.Content[i].Type == "tool_result" {
			count++
		}
	}
	if count != 1 {
		result = nil // the frame-level result cannot be attributed to a specific tool
	}
	for i := range msg.Content {
		block := &msg.Content[i]
		item := c.turn.tools[block.ToolUseID]
		if block.Type != "tool_result" || item == nil {
			continue
		}
		delete(c.turn.tools, block.ToolUseID)
		output, images := c.toolOutput(block.Content)
		final := *item
		completeClaudeTool(&final, output, result, block.IsError)
		c.emit(&agentrun.Event{Type: agentrun.EventItemCompleted, Item: &final})
		adapter.EmitImages(c.emit, c.adapter.ids, c.logger, images)
	}
}

// onResult ends the turn. An error_during_execution after Interrupt is an interruption.
func (c *claudeConn) onCompaction(m *claudeMessage) {
	c.turn.compacted = true
	if m.UUID != "" {
		c.turn.lastRef = m.UUID
	}
	id, err := c.adapter.ids.New()
	if err != nil {
		c.logger.Error("assign claude compaction item ID", "error", err)
		return
	}
	c.emit(&agentrun.Event{Type: agentrun.EventItemCompleted, Item: &agentrun.Item{
		ID: id.String(), Kind: agentrun.ItemCompaction, Status: agentrun.ItemCompleted,
	}})
}

func (c *claudeConn) onResult(m *claudeMessage) {
	c.mu.Lock()
	running, interrupted := c.running, c.interrupted
	compacting := c.compacting
	c.running, c.interrupted, c.compacting = false, false, false
	c.mu.Unlock()
	turn := c.turn
	c.turn = newClaudeTurn()
	for _, item := range turn.tools {
		final := *item
		final.Status = agentrun.ItemFailed
		c.emit(&agentrun.Event{Type: agentrun.EventItemCompleted, Item: &final})
	}
	if !running {
		return
	}
	ev := &agentrun.Event{Type: agentrun.EventTurnCompleted, TurnRef: turn.lastRef, TurnStatus: agentrun.TurnCompleted, Usage: claudeTurnUsage(m)}
	if turn.context != nil {
		if ev.Usage == nil {
			ev.Usage = &agentrun.Usage{}
		}
		ev.Usage.Context = turn.context
	}
	switch {
	case interrupted:
		ev.TurnStatus = agentrun.TurnInterrupted
	case m.Subtype != "success" || m.IsError:
		ev.TurnStatus = agentrun.TurnFailed
		detail := strings.Join(append([]string{m.Result}, m.Errors...), "; ")
		ev.Failure = &agentrun.FailureError{Reason: claudeFailureReason(detail), Err: fmt.Errorf("claude turn %s: %s", m.Subtype, c.redact.Text(detail))}
	case compacting && !turn.compacted:
		ev.TurnStatus = agentrun.TurnFailed
		ev.Failure = &agentrun.FailureError{Reason: agentrun.FailureProvider, Err: fmt.Errorf("claude did not confirm context compaction: %s", c.redact.Text(m.Result))}
	default:
	}
	c.emit(ev)
}

func claudeTurnUsage(m *claudeMessage) *agentrun.Usage {
	if m.Usage == nil {
		return nil
	}
	return &agentrun.Usage{
		InputTokens: m.Usage.Input + m.Usage.CacheCreate + m.Usage.CacheRead, CachedInputTokens: m.Usage.CacheRead,
		OutputTokens: m.Usage.Output, CostUSD: m.CostUSD,
	}
}

func claudeFailureReason(detail string) agentrun.FailureReason {
	lower := strings.ToLower(detail)
	switch {
	case strings.Contains(lower, "prompt is too long"), strings.Contains(lower, "context window"):
		return agentrun.FailureContextExhausted
	case strings.Contains(lower, "rate limit"), strings.Contains(lower, "429"), strings.Contains(lower, "usage limit"):
		return agentrun.FailureRateLimit
	case strings.Contains(lower, "authenticat"), strings.Contains(lower, "401"), strings.Contains(lower, "log in"):
		return agentrun.FailureAuth
	default:
		return agentrun.FailureProvider
	}
}
