package antigravity

import (
	"encoding/json"
	"log/slog"
	"strings"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun/adapterkit"
)

// notify handles session notifications on the acpServer reader goroutine.
func (c *acpConn) notify(method string, params json.RawMessage) {
	if method != "session/update" {
		return
	}
	var env struct {
		Update json.RawMessage `json:"update"`
	}
	if err := json.Unmarshal(params, &env); err != nil || len(env.Update) == 0 {
		return
	}
	var head struct {
		SessionUpdate string `json:"sessionUpdate"`
	}
	if err := json.Unmarshal(env.Update, &head); err != nil {
		return
	}
	switch head.SessionUpdate {
	case "agent_message_chunk":
		c.onMessageChunk(env.Update)
	case "agent_thought_chunk":
		c.onThoughtChunk(env.Update)
	case "tool_call":
		c.onToolCall(env.Update, false)
	case "tool_call_update":
		c.onToolCall(env.Update, true)
	case "usage_update":
		c.onUsageUpdate(env.Update)
	case "config_option_update":
		c.updateConfigOptions(env.Update)
	case "current_mode_update", "session_info_update", "plan", "available_commands_update":
		// informational updates not mapped to turn items
	}
}

func (c *acpConn) onMessageChunk(raw json.RawMessage) {
	text, img := parseContentChunk(raw, c.logger)
	if img != nil {
		c.flushStreams()
		adapterkit.EmitImages(c.emit, c.adapter.ids, c.logger, []*agentrun.Item{img})
		return
	}
	if text == "" {
		return
	}
	c.flushThought()
	c.streamMu.Lock()
	if c.textItemID == "" {
		uid, err := c.adapter.ids.New()
		if err != nil {
			c.streamMu.Unlock()
			c.logger.Error("generate assistant_text item ID", "error", err)
			return
		}
		c.textItemID = uid.String()
		c.textBuf.Reset()
		empty := ""
		id := c.textItemID
		c.streamMu.Unlock()
		c.emit(&agentrun.Event{
			Type: agentrun.EventItemStarted,
			Item: &agentrun.Item{ID: id, Kind: agentrun.ItemAssistantText, Status: agentrun.ItemInProgress, Text: &empty},
		})
		c.streamMu.Lock()
	}
	id := c.textItemID
	c.textBuf.WriteString(text)
	c.streamMu.Unlock()
	c.emit(&agentrun.Event{
		Type:  agentrun.EventItemDelta,
		Delta: &agentrun.Delta{ID: id, Field: agentrun.DeltaText, Text: text},
	})
}

func (c *acpConn) onThoughtChunk(raw json.RawMessage) {
	text, _ := parseContentChunk(raw, c.logger)
	if text == "" {
		return
	}
	c.flushText()
	c.streamMu.Lock()
	if c.thinkItemID == "" {
		uid, err := c.adapter.ids.New()
		if err != nil {
			c.streamMu.Unlock()
			c.logger.Error("generate reasoning item ID", "error", err)
			return
		}
		c.thinkItemID = uid.String()
		c.thinkBuf.Reset()
		empty := ""
		id := c.thinkItemID
		c.streamMu.Unlock()
		c.emit(&agentrun.Event{
			Type: agentrun.EventItemStarted,
			Item: &agentrun.Item{ID: id, Kind: agentrun.ItemReasoning, Status: agentrun.ItemInProgress, Text: &empty},
		})
		c.streamMu.Lock()
	}
	id := c.thinkItemID
	c.thinkBuf.WriteString(text)
	c.streamMu.Unlock()
	c.emit(&agentrun.Event{
		Type:  agentrun.EventItemDelta,
		Delta: &agentrun.Delta{ID: id, Field: agentrun.DeltaText, Text: text},
	})
}

func (c *acpConn) flushStreams() {
	c.flushThought()
	c.flushText()
}

func (c *acpConn) flushText() {
	c.streamMu.Lock()
	id := c.textItemID
	if id == "" {
		c.streamMu.Unlock()
		return
	}
	text := c.textBuf.String()
	c.textItemID = ""
	c.textBuf.Reset()
	c.streamMu.Unlock()
	c.emit(&agentrun.Event{
		Type: agentrun.EventItemCompleted,
		Item: &agentrun.Item{ID: id, Kind: agentrun.ItemAssistantText, Status: agentrun.ItemCompleted, Text: &text},
	})
}

func (c *acpConn) flushThought() {
	c.streamMu.Lock()
	id := c.thinkItemID
	if id == "" {
		c.streamMu.Unlock()
		return
	}
	text := c.thinkBuf.String()
	c.thinkItemID = ""
	c.thinkBuf.Reset()
	c.streamMu.Unlock()
	c.emit(&agentrun.Event{
		Type: agentrun.EventItemCompleted,
		Item: &agentrun.Item{ID: id, Kind: agentrun.ItemReasoning, Status: agentrun.ItemCompleted, Text: &text},
	})
}

type acpContentBlock struct {
	Type     string `json:"type"`
	Text     string `json:"text,omitempty"`
	MimeType string `json:"mimeType,omitempty"`
	Data     string `json:"data,omitempty"`
}

func parseContentChunk(raw json.RawMessage, logger *slog.Logger) (string, *agentrun.Item) {
	var chunk struct {
		Content *acpContentBlock `json:"content"`
	}
	if err := json.Unmarshal(raw, &chunk); err != nil || chunk.Content == nil {
		return "", nil
	}
	switch chunk.Content.Type {
	case "text":
		return chunk.Content.Text, nil
	case "image":
		return "", adapterkit.DecodeImage(logger, chunk.Content.MimeType, chunk.Content.Data)
	default:
		return "", nil
	}
}

type acpToolCallUpdate struct {
	ToolCallID string               `json:"toolCallId"`
	Title      string               `json:"title,omitempty"`
	Kind       string               `json:"kind,omitempty"`
	Status     string               `json:"status,omitempty"` // pending | in_progress | completed | failed
	RawInput   json.RawMessage      `json:"rawInput,omitempty"`
	RawOutput  json.RawMessage      `json:"rawOutput,omitempty"`
	Content    []acpToolContentItem `json:"content,omitempty"`
	Locations  []acpLocation        `json:"locations,omitempty"`
}

type acpToolContentItem struct {
	Type    string           `json:"type"` // content | diff | terminal
	Content *acpContentBlock `json:"content,omitempty"`
	Path    string           `json:"path,omitempty"`
	OldText *string          `json:"oldText,omitempty"`
	NewText string           `json:"newText,omitempty"`
}

type acpLocation struct {
	Path string `json:"path"`
	Line int    `json:"line,omitempty"`
}

func (c *acpConn) onToolCall(raw json.RawMessage, isUpdate bool) {
	var tc acpToolCallUpdate
	if err := json.Unmarshal(raw, &tc); err != nil || tc.ToolCallID == "" {
		return
	}
	c.flushStreams()

	itemID, status, alreadyStarted, skip := c.trackToolCall(&tc)
	if skip {
		return
	}
	terminal := status == agentrun.ItemCompleted || status == agentrun.ItemFailed || status == agentrun.ItemCancelled
	item, images := buildToolItem(itemID, &tc, status, c.server.redact, c.logger)
	if !alreadyStarted {
		startItem := *item
		if terminal {
			startItem.Status = agentrun.ItemInProgress
		}
		c.emit(&agentrun.Event{Type: agentrun.EventItemStarted, Item: &startItem})
	}
	if terminal {
		c.emit(&agentrun.Event{Type: agentrun.EventItemCompleted, Item: item})
		if len(images) > 0 {
			adapterkit.EmitImages(c.emit, c.adapter.ids, c.logger, images)
		}
		return
	}
	if isUpdate && alreadyStarted {
		c.emit(&agentrun.Event{Type: agentrun.EventItemUpdated, Item: item})
	}
}

func (c *acpConn) trackToolCall(tc *acpToolCallUpdate) (itemID string, status agentrun.ItemStatus, alreadyStarted, skip bool) {
	c.streamMu.Lock()
	defer c.streamMu.Unlock()
	if c.toolKinds == nil {
		c.toolKinds = make(map[string]string)
		c.toolTitles = make(map[string]string)
		c.toolInputs = make(map[string]json.RawMessage)
	}
	if c.doneTools[tc.ToolCallID] {
		return "", "", false, true
	}
	itemID, exists := c.itemIDs[tc.ToolCallID]
	if !exists {
		uid, err := c.adapter.ids.New()
		if err != nil {
			c.logger.Error("generate tool item ID", "error", err)
			return "", "", false, true
		}
		itemID = uid.String()
		c.itemIDs[tc.ToolCallID] = itemID
	}
	c.mergeToolMetadata(tc)
	alreadyStarted = c.startedTools[tc.ToolCallID]
	status = mapToolStatus(tc.Status)
	if !alreadyStarted {
		c.startedTools[tc.ToolCallID] = true
	}
	if status == agentrun.ItemCompleted || status == agentrun.ItemFailed || status == agentrun.ItemCancelled {
		c.doneTools[tc.ToolCallID] = true
	}
	return itemID, status, alreadyStarted, false
}

func (c *acpConn) mergeToolMetadata(tc *acpToolCallUpdate) {
	if tc.Kind != "" {
		c.toolKinds[tc.ToolCallID] = tc.Kind
	} else {
		tc.Kind = c.toolKinds[tc.ToolCallID]
	}
	if tc.Title != "" {
		c.toolTitles[tc.ToolCallID] = tc.Title
	} else {
		tc.Title = c.toolTitles[tc.ToolCallID]
	}
	if len(tc.RawInput) > 0 && string(tc.RawInput) != "null" {
		c.toolInputs[tc.ToolCallID] = tc.RawInput
	} else {
		tc.RawInput = c.toolInputs[tc.ToolCallID]
	}
}

func mapToolStatus(status string) agentrun.ItemStatus {
	switch status {
	case "completed":
		return agentrun.ItemCompleted
	case "failed":
		return agentrun.ItemFailed
	case "cancelled":
		return agentrun.ItemCancelled
	default:
		return agentrun.ItemInProgress
	}
}

func buildToolItem(id string, tc *acpToolCallUpdate, status agentrun.ItemStatus, redact adapterkit.Redactor, logger *slog.Logger) (*agentrun.Item, []*agentrun.Item) {
	output, edits, images := extractToolContent(tc, redact, logger)
	switch tc.Kind {
	case "execute":
		cmd, cwd := extractCommandInput(tc.RawInput, tc.Title)
		exitCode := extractExitCode(tc.RawOutput)
		item := &agentrun.Item{
			ID:       id,
			Kind:     agentrun.ItemCommand,
			Status:   status,
			Command:  redact.Text(cmd),
			Cwd:      cwd,
			Output:   output,
			ExitCode: exitCode,
			Input:    tc.RawInput,
			Result:   tc.RawOutput,
		}
		if item.Command == "" {
			item.Command = "command"
		}
		return item, images
	case "edit":
		if edits == nil {
			edits = []agentrun.FileEdit{}
		}
		if len(edits) == 0 {
			for _, loc := range tc.Locations {
				if loc.Path != "" {
					edits = append(edits, agentrun.FileEdit{Path: loc.Path, Kind: agentrun.FileUpdate})
				}
			}
		}
		item := &agentrun.Item{
			ID:      id,
			Kind:    agentrun.ItemFileChange,
			Status:  status,
			Changes: &edits,
		}
		return item, images
	default:
		name := tc.Title
		if name == "" {
			name = tc.Kind
		}
		if name == "" {
			name = "tool"
		}
		server, tool := splitToolServer(name)
		item := &agentrun.Item{
			ID:     id,
			Kind:   agentrun.ItemToolCall,
			Status: status,
			Tool:   tool,
			Server: server,
			Input:  tc.RawInput,
			Output: output,
			Result: tc.RawOutput,
		}
		return item, images
	}
}

func splitToolServer(name string) (server, tool string) {
	if rest, ok := strings.CutPrefix(name, "mcp__"); ok {
		if srv, t, found := strings.Cut(rest, "__"); found && srv != "" && t != "" {
			return srv, t
		}
	}
	return "", name
}

func firstStringField(m map[string]any, keys ...string) string {
	for _, key := range keys {
		if s, ok := m[key].(string); ok && s != "" {
			return s
		}
	}
	return ""
}

func extractCommandInput(raw json.RawMessage, fallback string) (command, cwd string) {
	if len(raw) > 0 {
		var m map[string]any
		if err := json.Unmarshal(raw, &m); err == nil {
			command = firstStringField(m, "command", "CommandLine", "cmd", "script")
			cwd = firstStringField(m, "cwd", "Cwd", "workdir", "workingDirectory")
		}
	}
	if command == "" {
		command = fallback
	}
	return command, cwd
}

func extractExitCode(raw json.RawMessage) *int {
	if len(raw) == 0 {
		return nil
	}
	var m map[string]any
	if err := json.Unmarshal(raw, &m); err != nil {
		return nil
	}
	for _, key := range []string{"exitCode", "exit_code", "code"} {
		if v, ok := m[key].(float64); ok {
			code := int(v)
			return &code
		}
	}
	return nil
}

func extractToolContent(tc *acpToolCallUpdate, redact adapterkit.Redactor, logger *slog.Logger) (string, []agentrun.FileEdit, []*agentrun.Item) {
	var textParts []string
	var edits []agentrun.FileEdit
	var images []*agentrun.Item

	for _, entry := range tc.Content {
		if edit, ok := diffEdit(entry); ok {
			edits = append(edits, edit)
			continue
		}
		if entry.Type != "content" || entry.Content == nil {
			continue
		}
		text, img := extractContentBlock(entry.Content, len(images) < adapterkit.MaxImagesPerResult, redact, logger)
		if text != "" {
			textParts = append(textParts, text)
		}
		if img != nil {
			images = append(images, img)
		}
	}
	if len(textParts) == 0 {
		if rawText := extractRawOutputText(tc.RawOutput, redact); rawText != "" {
			textParts = append(textParts, rawText)
		}
	}
	return strings.Join(textParts, "\n"), edits, images
}

func diffEdit(entry acpToolContentItem) (agentrun.FileEdit, bool) {
	if entry.Type != "diff" || entry.Path == "" {
		return agentrun.FileEdit{}, false
	}
	kind := agentrun.FileUpdate
	if entry.OldText == nil || *entry.OldText == "" {
		kind = agentrun.FileAdd
	}
	return agentrun.FileEdit{Path: entry.Path, Kind: kind}, true
}

func extractContentBlock(block *acpContentBlock, allowImage bool, redact adapterkit.Redactor, logger *slog.Logger) (string, *agentrun.Item) {
	if block.Type == "text" && block.Text != "" {
		return redact.Text(block.Text), nil
	}
	if block.Type == "image" && allowImage {
		return "", adapterkit.DecodeImage(logger, block.MimeType, block.Data)
	}
	return "", nil
}

func extractRawOutputText(raw json.RawMessage, redact adapterkit.Redactor) string {
	if len(raw) == 0 || string(raw) == "null" {
		return ""
	}
	var str string
	if err := json.Unmarshal(raw, &str); err == nil && str != "" {
		return redact.Text(str)
	}
	var obj map[string]any
	if err := json.Unmarshal(raw, &obj); err != nil {
		return ""
	}
	if s := firstStringField(obj, "output", "stdout", "text", "result", "error"); s != "" {
		return redact.Text(s)
	}
	return ""
}

func (c *acpConn) onUsageUpdate(raw json.RawMessage) {
	var u struct {
		Used int64 `json:"used"`
		Size int64 `json:"size"`
	}
	if err := json.Unmarshal(raw, &u); err != nil {
		return
	}
	if u.Used <= 0 && u.Size <= 0 {
		return
	}
	ctxUsage := &agentrun.ContextUsage{UsedTokens: u.Used}
	if u.Size > 0 {
		limit := u.Size
		ctxUsage.LimitTokens = &limit
	}
	c.mu.Lock()
	ctxUsage.Model = c.currentModel
	c.turn.contextUsage = ctxUsage
	c.mu.Unlock()
}

// request handles server-initiated JSON-RPC requests on the acpServer reader goroutine.
func (c *acpConn) request(id json.RawMessage, method string, params json.RawMessage) {
	if method != "session/request_permission" {
		c.server.replyError(id, "batonai: unsupported antigravity request "+method)
		return
	}
	var p struct {
		ToolCall struct {
			ToolCallID string          `json:"toolCallId"`
			Title      string          `json:"title"`
			Kind       string          `json:"kind"`
			RawInput   json.RawMessage `json:"rawInput"`
			Locations  []acpLocation   `json:"locations"`
		} `json:"toolCall"`
		Options []acpPermissionOption `json:"options"`
	}
	if err := json.Unmarshal(params, &p); err != nil {
		c.server.replyError(id, "parse session/request_permission: "+err.Error())
		return
	}

	c.mu.Lock()
	mode := c.permMode
	c.mu.Unlock()

	if mode == agentrun.PermissionModeFullAccess || toolAllowed(c.allowedTools, p.ToolCall.Title) {
		if optID := pickOption(p.Options, []string{"allow_once", "allow_always"}); optID != "" {
			if err := c.server.reply(id, map[string]any{"outcome": map[string]any{"outcome": "selected", "optionId": optID}}); err != nil {
				c.logger.Warn("auto-approve antigravity permission", "tool", p.ToolCall.Title, "error", err)
			}
			return
		}
	}

	uid, err := c.adapter.ids.New()
	if err != nil {
		c.server.replyError(id, "generate interaction ID: "+err.Error())
		return
	}
	key := uid.String()

	c.streamMu.Lock()
	itemID := c.itemIDs[p.ToolCall.ToolCallID]
	c.streamMu.Unlock()

	cmd, cwd := extractCommandInput(p.ToolCall.RawInput, "")
	paths := make([]string, 0, len(p.ToolCall.Locations))
	for _, loc := range p.ToolCall.Locations {
		if loc.Path != "" {
			paths = append(paths, loc.Path)
		}
	}
	toolName := p.ToolCall.Title
	if toolName == "" {
		toolName = p.ToolCall.Kind
	}
	req := &agentrun.Interaction{
		ID:     key,
		Kind:   agentrun.InteractionApproval,
		Status: agentrun.InteractionPending,
		ItemID: itemID,
		Approval: &agentrun.Approval{
			Tool:    toolName,
			Command: c.server.redact.Text(cmd),
			Cwd:     cwd,
			Paths:   paths,
			Input:   p.ToolCall.RawInput,
		},
	}

	c.mu.Lock()
	c.requests[key] = &acpRequest{id: id, options: p.Options}
	c.mu.Unlock()
	c.emit(&agentrun.Event{Type: agentrun.EventInteractionRequested, Interaction: req})
}
