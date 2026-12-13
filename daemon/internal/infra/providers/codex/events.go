package codex

import (
	"bytes"
	"encoding/json"
	"errors"
	"strings"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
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
		c.onItem(params, agentrun.EventItemStarted)
	case "item/completed":
		c.onItem(params, agentrun.EventItemCompleted)
	case "item/agentMessage/delta", "item/reasoning/summaryTextDelta", "item/reasoning/textDelta":
		c.onDelta(params, agentrun.DeltaText)
	case "item/commandExecution/outputDelta":
		c.onDelta(params, agentrun.DeltaOutput)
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
	c.emit(&agentrun.Event{Type: agentrun.EventTurnStarted, TurnRef: n.Turn.ID, TurnStatus: agentrun.TurnRunning})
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
	compactionMissing := c.turn.compacting && !c.turn.compacted
	c.turn = codexTurn{seq: c.turn.seq + 1}
	c.mu.Unlock()
	clear(c.itemIDs)
	clear(c.itemText)
	clear(c.itemStarts)
	clear(c.commandResults)
	clear(c.terminalItems)
	ev := &agentrun.Event{Type: agentrun.EventTurnCompleted, TurnRef: n.Turn.ID, Usage: usage}
	switch n.Turn.Status {
	case "completed":
		ev.TurnStatus = agentrun.TurnCompleted
		if compactionMissing {
			ev.TurnStatus = agentrun.TurnFailed
			ev.Failure = &agentrun.FailureError{Reason: agentrun.FailureProvider, Err: errors.New("codex did not confirm context compaction")}
		}
	case "interrupted":
		ev.TurnStatus = agentrun.TurnInterrupted
	default:
		ev.TurnStatus = agentrun.TurnFailed
		if n.Turn.Error != nil && c.server != nil {
			n.Turn.Error.Message = c.server.redact.Text(n.Turn.Error.Message)
			n.Turn.Error.Details = c.server.redact.Text(n.Turn.Error.Details)
		}
		ev.Failure = codexTurnFailure(n.Turn.Error)
	}
	c.emit(ev)
}

// codexTurnFailure maps a failed turn's error to a failure reason.
func codexTurnFailure(e *codexTurnError) *agentrun.FailureError {
	if e == nil {
		return &agentrun.FailureError{Reason: agentrun.FailureProvider, Err: errors.New("codex turn failed")}
	}
	msg := e.Message
	if e.Details != "" {
		msg += ": " + e.Details
	}
	reason := agentrun.FailureProvider
	info := strings.ToLower(string(e.ErrorInfo))
	switch {
	case strings.Contains(info, "contextwindowexceeded"):
		reason = agentrun.FailureContextExhausted
	case strings.Contains(info, "unauthorized"):
		reason = agentrun.FailureAuth
	case strings.Contains(info, "usagelimitexceeded"):
		reason = agentrun.FailureRateLimit
	default:
	}
	return &agentrun.FailureError{Reason: reason, Err: errors.New(msg)}
}

func (c *codexConn) onTokenUsage(params json.RawMessage) {
	var n struct {
		TokenUsage struct {
			Last struct {
				Input     int64  `json:"inputTokens"`
				Cached    int64  `json:"cachedInputTokens"`
				Output    int64  `json:"outputTokens"`
				Reasoning int64  `json:"reasoningOutputTokens"`
				Total     *int64 `json:"totalTokens"`
			} `json:"last"`
			ContextWindow *int64 `json:"modelContextWindow"`
		} `json:"tokenUsage"`
	}
	if err := json.Unmarshal(params, &n); err != nil {
		c.logger.Warn("parse codex token usage", "error", err)
		return
	}
	last := n.TokenUsage.Last
	c.mu.Lock()
	c.turn.usage = &agentrun.Usage{
		InputTokens: last.Input, CachedInputTokens: last.Cached,
		OutputTokens: last.Output, ReasoningTokens: last.Reasoning,
	}
	if last.Total != nil && *last.Total >= 0 {
		c.turn.usage.Context = &agentrun.ContextUsage{UsedTokens: *last.Total, LimitTokens: n.TokenUsage.ContextWindow}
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
	c.logger.Warn("codex reported an error: "+c.server.redact.Text(n.Error.Message), "thread_ref", c.thread, "will_retry", n.WillRetry)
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
		ItemID  string `json:"itemId"`
		Command string `json:"command"`
		Cwd     string `json:"cwd"`
		Actions []struct {
			Path string `json:"path"`
		} `json:"commandActions"`
		Reason string `json:"reason"`
	}
	if err := json.Unmarshal(params, &p); err != nil {
		c.server.replyError(id, "parse command approval: "+err.Error())
		return
	}
	key, ok := c.interactionID(id)
	if !ok {
		return
	}
	req := &agentrun.Interaction{
		ID: key, Kind: agentrun.InteractionApproval, Status: agentrun.InteractionPending, ItemID: c.itemID(p.ItemID),
		Approval: &agentrun.Approval{
			Tool: "command", Command: p.Command, Cwd: p.Cwd, Reason: p.Reason, Input: params,
		},
	}
	for _, action := range p.Actions {
		if action.Path != "" {
			req.Approval.Paths = append(req.Approval.Paths, action.Path)
		}
	}
	c.mu.Lock()
	c.requests[req.ID] = &codexRequest{id: id, approval: "command"}
	c.mu.Unlock()
	c.emit(&agentrun.Event{Type: agentrun.EventInteractionRequested, Interaction: req})
}

func (c *codexConn) onFileApproval(id json.RawMessage, params json.RawMessage) {
	var p struct {
		ItemID string `json:"itemId"`
		Root   string `json:"grantRoot"`
		Reason string `json:"reason"`
	}
	if err := json.Unmarshal(params, &p); err != nil {
		c.server.replyError(id, "parse file approval: "+err.Error())
		return
	}
	key, ok := c.interactionID(id)
	if !ok {
		return
	}
	req := &agentrun.Interaction{
		ID: key, Kind: agentrun.InteractionApproval, Status: agentrun.InteractionPending, ItemID: c.itemID(p.ItemID),
		Approval: &agentrun.Approval{Tool: "file_change", Reason: p.Reason, Input: params},
	}
	if p.Root != "" {
		req.Approval.Paths = []string{p.Root}
	}
	c.mu.Lock()
	c.requests[req.ID] = &codexRequest{id: id, approval: "file_change"}
	c.mu.Unlock()
	c.emit(&agentrun.Event{Type: agentrun.EventInteractionRequested, Interaction: req})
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
	req := &agentrun.Interaction{
		ID: key, Kind: agentrun.InteractionApproval, Status: agentrun.InteractionPending, ItemID: c.itemID(p.ItemID),
		Approval: &agentrun.Approval{Tool: "permissions", Reason: p.Reason, Input: params},
	}
	c.mu.Lock()
	c.requests[req.ID] = &codexRequest{id: id, approval: "permissions"}
	c.mu.Unlock()
	c.emit(&agentrun.Event{Type: agentrun.EventInteractionRequested, Interaction: req})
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
	questions := make([]agentrun.Question, 0, len(p.Questions))
	texts := make(map[string]string, len(p.Questions))
	for _, q := range p.Questions {
		options := make([]agentrun.Option, 0, len(q.Options))
		for _, opt := range q.Options {
			options = append(options, agentrun.Option{Label: opt.Label, Description: opt.Desc})
		}
		questions = append(questions, agentrun.Question{
			ID: q.ID, Header: q.Header, Text: q.Text, Options: options, AllowOther: q.Other, Secret: q.Secret,
		})
		texts[q.ID] = q.Text
	}
	key, ok := c.interactionID(id)
	if !ok {
		return
	}
	req := &agentrun.Interaction{ID: key, Kind: agentrun.InteractionQuestion, Status: agentrun.InteractionPending, ItemID: c.itemID(p.ItemID), Questions: questions}
	c.mu.Lock()
	c.requests[req.ID] = &codexRequest{id: id, texts: texts}
	c.mu.Unlock()
	c.emit(&agentrun.Event{Type: agentrun.EventInteractionRequested, Interaction: req})
}

// interactionID generates the daemon-side ID for a server request. On failure it answers the
// request with an error so Codex does not wait forever, and logs why.
func (c *codexConn) interactionID(rpcID json.RawMessage) (string, bool) {
	key, err := c.adapter.ids.New()
	if err != nil {
		c.logger.Error("generate interaction ID", "session_id", c.session, "error", err)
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
		c.emit(&agentrun.Event{Type: agentrun.EventInteractionResolved, Interaction: &agentrun.Interaction{ID: key, Status: agentrun.InteractionCancelled}})
	}
}

// serverExited handles an app-server crash (§9.3.16): the running turn ends as interrupted and
// the session stays open; its next use resumes the thread on a restarted app-server.
func (c *codexConn) serverExited(err error) {
	if c.owned {
		c.adapter.forgetOwned(c.server)
	}
	c.mu.Lock()
	if c.exited || c.closing {
		c.mu.Unlock()
		return
	}
	c.exited = true
	turn := c.turn
	c.turn = codexTurn{seq: turn.seq + 1}
	c.mu.Unlock()
	c.logger.Warn("codex app-server exited", "thread_ref", c.thread, "error", err)
	if turn.running {
		if turn.id == "" { // accepted by Send but not yet announced: keep started and completed paired
			c.emit(&agentrun.Event{Type: agentrun.EventTurnStarted, TurnStatus: agentrun.TurnRunning})
		}
		c.emit(&agentrun.Event{Type: agentrun.EventTurnCompleted, TurnRef: turn.id, TurnStatus: agentrun.TurnInterrupted, Usage: turn.usage})
	}
	if c.onExit != nil {
		c.onExit(c)
	}
}
