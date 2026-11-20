package codex

import (
	"bytes"
	"encoding/json"
	"errors"
	"strings"

	"github.com/chovy-ai/batonai/daemon/internal/platform/agent"
)

// notify handles one thread notification on the app-server reader goroutine.
func (c *codexConn) notify(method string, params json.RawMessage) {
	switch method {
	case "turn/started":
		c.onTurnStarted(params)
	case "turn/completed":
		c.onTurnCompleted(params)
	case "thread/tokenUsage/updated":
		c.onTokenUsage(params)
	case "item/started":
		c.onItem(params, agent.EventItemStarted)
	case "item/completed":
		c.onItem(params, agent.EventItemCompleted)
	case "item/agentMessage/delta", "item/reasoning/summaryTextDelta":
		c.onDelta(params)
	case "serverRequest/resolved":
		c.onRequestResolved(params)
	case "error":
		c.onError(params)
	default:
	}
}

type codexTurnInfo struct {
	ID     string          `json:"id"`
	Status string          `json:"status"`
	Error  *codexTurnError `json:"error"`
}

type codexTurnError struct {
	Message   string          `json:"message"`
	Details   string          `json:"additionalDetails"`
	ErrorInfo json.RawMessage `json:"codexErrorInfo"`
}

func (c *codexConn) onTurnStarted(params json.RawMessage) {
	var n struct {
		Turn codexTurnInfo `json:"turn"`
	}
	if err := json.Unmarshal(params, &n); err != nil {
		c.logger.Warn("parse codex turn/started", "error", err)
		return
	}
	c.mu.Lock()
	c.turn.id, c.turn.running = n.Turn.ID, true
	c.mu.Unlock()
	c.emit(&agent.Event{Type: agent.EventTurnStarted, TurnRef: n.Turn.ID, TurnStatus: agent.TurnRunning})
}

func (c *codexConn) onTurnCompleted(params json.RawMessage) {
	var n struct {
		Turn codexTurnInfo `json:"turn"`
	}
	if err := json.Unmarshal(params, &n); err != nil {
		c.logger.Warn("parse codex turn/completed", "error", err)
		return
	}
	c.mu.Lock()
	usage := c.turn.usage
	c.turn = codexTurn{seq: c.turn.seq + 1}
	c.mu.Unlock()
	clear(c.itemIDs)
	ev := &agent.Event{Type: agent.EventTurnCompleted, TurnRef: n.Turn.ID, Usage: usage}
	switch n.Turn.Status {
	case "completed":
		ev.TurnStatus = agent.TurnCompleted
	case "interrupted":
		ev.TurnStatus = agent.TurnInterrupted
	default:
		ev.TurnStatus = agent.TurnFailed
		ev.Failure = codexTurnFailure(n.Turn.Error)
	}
	c.emit(ev)
}

// codexTurnFailure maps a failed turn's error to a failure reason.
func codexTurnFailure(e *codexTurnError) *agent.FailureError {
	if e == nil {
		return &agent.FailureError{Reason: agent.FailureProvider, Err: errors.New("codex turn failed")}
	}
	msg := e.Message
	if e.Details != "" {
		msg += ": " + e.Details
	}
	reason := agent.FailureProvider
	info := strings.ToLower(string(e.ErrorInfo))
	switch {
	case strings.Contains(info, "contextwindowexceeded"):
		reason = agent.FailureContextExhausted
	case strings.Contains(info, "unauthorized"):
		reason = agent.FailureAuth
	case strings.Contains(info, "usagelimitexceeded"):
		reason = agent.FailureRateLimit
	default:
	}
	return &agent.FailureError{Reason: reason, Err: errors.New(msg)}
}

func (c *codexConn) onTokenUsage(params json.RawMessage) {
	var n struct {
		TokenUsage struct {
			Last struct {
				Input     int64 `json:"inputTokens"`
				Cached    int64 `json:"cachedInputTokens"`
				Output    int64 `json:"outputTokens"`
				Reasoning int64 `json:"reasoningOutputTokens"`
			} `json:"last"`
		} `json:"tokenUsage"`
	}
	if err := json.Unmarshal(params, &n); err != nil {
		c.logger.Warn("parse codex token usage", "error", err)
		return
	}
	last := n.TokenUsage.Last
	c.mu.Lock()
	c.turn.usage = &agent.Usage{
		InputTokens: last.Input, CachedInputTokens: last.Cached,
		OutputTokens: last.Output, ReasoningTokens: last.Reasoning,
	}
	c.mu.Unlock()
}

// onError logs provider errors; a fatal one also arrives as the failed turn's error.
func (c *codexConn) onError(params json.RawMessage) {
	var n struct {
		Error     codexTurnError `json:"error"`
		WillRetry bool           `json:"willRetry"`
	}
	if err := json.Unmarshal(params, &n); err != nil {
		c.logger.Warn("parse codex error notification", "error", err)
		return
	}
	c.logger.Warn("codex reported an error", "thread", c.thread, "message", n.Error.Message, "will_retry", n.WillRetry)
}

func (c *codexConn) onDelta(params json.RawMessage) {
	var n struct {
		ItemID string `json:"itemId"`
		Delta  string `json:"delta"`
	}
	if err := json.Unmarshal(params, &n); err != nil || n.Delta == "" {
		return
	}
	if id := c.itemID(n.ItemID); id != "" {
		c.emit(&agent.Event{Type: agent.EventItemDelta, Delta: &agent.Delta{ID: id, Text: n.Delta}})
	}
}

// codexItem is the union of the thread item fields BatonAI maps.
type codexItem struct {
	Type    string          `json:"type"`
	ID      string          `json:"id"`
	Status  string          `json:"status"`
	Text    string          `json:"text"`
	Summary []string        `json:"summary"`
	Command string          `json:"command"`
	Cwd     string          `json:"cwd"`
	Output  *string         `json:"aggregatedOutput"`
	Exit    *int            `json:"exitCode"`
	Changes []codexChange   `json:"changes"`
	Server  string          `json:"server"`
	Tool    string          `json:"tool"`
	Args    json.RawMessage `json:"arguments"`
	Result  json.RawMessage `json:"result"`
	Error   json.RawMessage `json:"error"`
}

type codexChange struct {
	Path string          `json:"path"`
	Kind json.RawMessage `json:"kind"`
	Diff string          `json:"diff"`
}

func (c *codexConn) onItem(params json.RawMessage, typ agent.EventType) {
	var n struct {
		Item codexItem `json:"item"`
	}
	if err := json.Unmarshal(params, &n); err != nil {
		c.logger.Warn("parse codex item", "error", err)
		return
	}
	item := codexToItem(&n.Item, typ == agent.EventItemCompleted)
	if item == nil {
		return
	}
	item.ID = c.itemID(n.Item.ID)
	if item.ID != "" {
		c.emit(&agent.Event{Type: typ, Item: item})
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
func codexToItem(it *codexItem, completed bool) *agent.Item {
	item := &agent.Item{Status: codexItemStatus(it.Status, completed)}
	switch it.Type {
	case "agentMessage":
		item.Kind, item.Text = agent.ItemAssistantText, it.Text
	case "reasoning":
		item.Kind, item.Text = agent.ItemReasoning, strings.Join(it.Summary, "\n\n")
	case "commandExecution":
		item.Kind = agent.ItemCommand
		item.Command = &agent.Command{Command: it.Command, Cwd: it.Cwd, ExitCode: it.Exit}
		if it.Output != nil {
			item.Command.Output = *it.Output
		}
	case "fileChange":
		item.Kind = agent.ItemFileChange
		files := make([]agent.FileEdit, 0, len(it.Changes))
		for _, ch := range it.Changes {
			files = append(files, agent.FileEdit{Path: ch.Path, Kind: codexChangeKind(ch.Kind), Diff: ch.Diff})
		}
		item.FileChange = &agent.FileChange{Changes: files}
	case "mcpToolCall", "dynamicToolCall":
		item.Kind = agent.ItemToolCall
		item.Tool = &agent.ToolCall{Server: it.Server, Tool: it.Tool, Input: it.Args, Output: codexJSON(it.Result)}
		if e := codexJSON(it.Error); e != nil {
			item.Tool.Error = string(e)
		}
	default:
		return nil
	}
	return item
}

func codexItemStatus(status string, completed bool) agent.ItemStatus {
	switch status {
	case "failed":
		return agent.ItemFailed
	case "declined":
		return agent.ItemDeclined
	case "completed":
		return agent.ItemCompleted
	default:
		if completed {
			return agent.ItemCompleted // items without a status field
		}
		return agent.ItemInProgress
	}
}

// codexChangeKind reads PatchChangeKind, which is a string or an object with a type field.
func codexChangeKind(raw json.RawMessage) string {
	var kind string
	if json.Unmarshal(raw, &kind) != nil {
		var obj struct {
			Type string `json:"type"`
		}
		if json.Unmarshal(raw, &obj) == nil {
			kind = obj.Type
		} // an unknown shape leaves the kind empty
	}
	return kind
}

// codexJSON drops JSON null so absent results stay nil.
func codexJSON(raw json.RawMessage) []byte {
	if len(raw) == 0 || string(raw) == "null" {
		return nil
	}
	return raw
}

// request handles a server request on the app-server reader goroutine.
func (c *codexConn) request(id json.RawMessage, method string, params json.RawMessage) {
	switch method {
	case "item/commandExecution/requestApproval":
		c.onCommandApproval(id, params)
	case "item/fileChange/requestApproval":
		c.onFileApproval(id, params)
	case "item/permissions/requestApproval":
		c.onPermissionsApproval(id, params)
	case "item/tool/requestUserInput":
		c.onQuestion(id, params)
	default:
		c.server.replyError(id, "batonai: unsupported server request "+method)
	}
}

func (c *codexConn) onCommandApproval(id json.RawMessage, params json.RawMessage) {
	var p struct {
		ItemID  string   `json:"itemId"`
		Command string   `json:"command"`
		Cwd     string   `json:"cwd"`
		Actions []string `json:"commandActions"`
		Reason  string   `json:"reason"`
	}
	if err := json.Unmarshal(params, &p); err != nil {
		c.server.replyError(id, "parse command approval: "+err.Error())
		return
	}
	key, ok := c.interactionID(id)
	if !ok {
		return
	}
	req := &agent.Interaction{
		ID: key, Kind: agent.InteractionApproval, Status: agent.InteractionPending, ItemID: c.itemID(p.ItemID),
		Approval: &agent.Approval{
			Tool: "command", Command: p.Command, Cwd: p.Cwd, Paths: p.Actions, Reason: p.Reason, Input: params,
		},
	}
	c.mu.Lock()
	c.requests[req.ID] = &codexRequest{id: id, approval: "command"}
	c.mu.Unlock()
	c.emit(&agent.Event{Type: agent.EventInteractionRequested, Interaction: req})
}

func (c *codexConn) onFileApproval(id json.RawMessage, params json.RawMessage) {
	var p struct {
		ItemID string   `json:"itemId"`
		Root   []string `json:"grantRoot"`
		Reason string   `json:"reason"`
	}
	if err := json.Unmarshal(params, &p); err != nil {
		c.server.replyError(id, "parse file approval: "+err.Error())
		return
	}
	key, ok := c.interactionID(id)
	if !ok {
		return
	}
	req := &agent.Interaction{
		ID: key, Kind: agent.InteractionApproval, Status: agent.InteractionPending, ItemID: c.itemID(p.ItemID),
		Approval: &agent.Approval{Tool: "file_change", Paths: p.Root, Reason: p.Reason, Input: params},
	}
	c.mu.Lock()
	c.requests[req.ID] = &codexRequest{id: id, approval: "file_change"}
	c.mu.Unlock()
	c.emit(&agent.Event{Type: agent.EventInteractionRequested, Interaction: req})
}

func (c *codexConn) onPermissionsApproval(id json.RawMessage, params json.RawMessage) {
	var p struct {
		ItemID string `json:"itemId"`
		Reason string `json:"reason"`
	}
	if err := json.Unmarshal(params, &p); err != nil {
		c.server.replyError(id, "parse permissions approval: "+err.Error())
		return
	}
	key, ok := c.interactionID(id)
	if !ok {
		return
	}
	req := &agent.Interaction{
		ID: key, Kind: agent.InteractionApproval, Status: agent.InteractionPending, ItemID: c.itemID(p.ItemID),
		Approval: &agent.Approval{Tool: "permissions", Reason: p.Reason, Input: params},
	}
	c.mu.Lock()
	c.requests[req.ID] = &codexRequest{id: id, approval: "permissions"}
	c.mu.Unlock()
	c.emit(&agent.Event{Type: agent.EventInteractionRequested, Interaction: req})
}

func (c *codexConn) onQuestion(id json.RawMessage, params json.RawMessage) {
	var p struct {
		ItemID    string `json:"itemId"`
		Questions []struct {
			ID      string `json:"id"`
			Header  string `json:"header"`
			Text    string `json:"question"`
			Secret  bool   `json:"isSecret"`
			Other   bool   `json:"isOther"`
			Options []struct {
				Label string `json:"label"`
				Desc  string `json:"description"`
			} `json:"options"`
		} `json:"questions"`
	}
	if err := json.Unmarshal(params, &p); err != nil {
		c.server.replyError(id, "parse question: "+err.Error())
		return
	}
	questions := make([]agent.Question, 0, len(p.Questions))
	texts := make(map[string]string, len(p.Questions))
	for _, q := range p.Questions {
		options := make([]agent.Option, 0, len(q.Options))
		for _, opt := range q.Options {
			options = append(options, agent.Option{Label: opt.Label, Description: opt.Desc})
		}
		questions = append(questions, agent.Question{
			ID: q.ID, Header: q.Header, Text: q.Text, Options: options, AllowOther: q.Other, Secret: q.Secret,
		})
		texts[q.ID] = q.Text
	}
	key, ok := c.interactionID(id)
	if !ok {
		return
	}
	req := &agent.Interaction{ID: key, Kind: agent.InteractionQuestion, Status: agent.InteractionPending, ItemID: c.itemID(p.ItemID), Questions: questions}
	c.mu.Lock()
	c.requests[req.ID] = &codexRequest{id: id, texts: texts}
	c.mu.Unlock()
	c.emit(&agent.Event{Type: agent.EventInteractionRequested, Interaction: req})
}

// interactionID generates the daemon-side ID for a server request. On failure it answers the
// request with an error so Codex does not wait forever, and logs why.
func (c *codexConn) interactionID(rpcID json.RawMessage) (string, bool) {
	key, err := c.adapter.ids.New()
	if err != nil {
		c.logger.Error("generate interaction ID", "session", c.session, "error", err)
		c.server.replyError(rpcID, "batonai: generate interaction ID: "+err.Error())
		return "", false
	}
	return key.String(), true
}

func (c *codexConn) onRequestResolved(params json.RawMessage) {
	var n struct {
		RequestID json.RawMessage `json:"requestId"`
	}
	if err := json.Unmarshal(params, &n); err != nil {
		return
	}
	c.mu.Lock()
	var key string
	for k, req := range c.requests {
		if !bytes.Equal(bytes.TrimSpace(req.id), bytes.TrimSpace(n.RequestID)) {
			continue
		}
		if req.responding {
			req.providerResolved = true
			c.mu.Unlock()
			return
		}
		key = k
		break
	}
	delete(c.requests, key)
	c.mu.Unlock()
	if key != "" {
		c.emit(&agent.Event{Type: agent.EventInteractionResolved, Interaction: &agent.Interaction{ID: key, Status: agent.InteractionCancelled}})
	}
}

// serverExited handles an app-server crash (§9.3.16): the running turn ends as interrupted and
// the session stays open; its next use resumes the thread on a restarted app-server.
func (c *codexConn) serverExited(err error) {
	c.mu.Lock()
	if c.exited || c.closing {
		c.mu.Unlock()
		return
	}
	c.exited = true
	turn := c.turn
	c.turn = codexTurn{seq: turn.seq + 1}
	c.mu.Unlock()
	c.logger.Warn("codex app-server exited", "thread", c.thread, "error", err)
	if turn.running {
		c.emit(&agent.Event{Type: agent.EventTurnCompleted, TurnRef: turn.id, TurnStatus: agent.TurnInterrupted, Usage: turn.usage})
	}
	if c.onExit != nil {
		c.onExit(c)
	}
}
