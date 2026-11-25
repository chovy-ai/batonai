package antigravity

import (
	"context"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"os"
	"slices"
	"strings"
	"sync"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun/agentrunimpl/adapter"
	"github.com/chovy-ai/batonai/daemon/internal/infra/process"
	"github.com/chovy-ai/batonai/daemon/internal/shared/safego"
)

// acpConn is one open Antigravity ACP session. Notifications and server requests arrive on
// the acpServer reader goroutine.
type acpConn struct {
	owned        bool
	adapter      *Adapter
	server       *acpServer
	acpSessionID string
	session      string
	emit         adapter.Emit
	onExit       func(adapter.Conn)
	logger       *slog.Logger
	allowedTools []string

	emitMu       sync.Mutex
	mu           sync.Mutex
	permMode     agentrun.PermissionMode
	currentModel string
	currentEff   string
	requests     map[string]*acpRequest // keyed by BatonAI interaction ID
	turn         acpTurn
	closing      bool
	exited       bool

	// Reader-owned state (only accessed on the server reader goroutine, or cleared between turns
	// while protected by turn lifecycle).
	streamMu     sync.Mutex
	textItemID   string
	textBuf      strings.Builder
	thinkItemID  string
	thinkBuf     strings.Builder
	itemIDs      map[string]string
	startedTools map[string]bool
	doneTools    map[string]bool
	toolKinds    map[string]string
	toolTitles   map[string]string
	toolInputs   map[string]json.RawMessage
}

var (
	_ adapter.Conn      = (*acpConn)(nil)
	_ acpSessionHandler = (*acpConn)(nil)
)

type acpTurn struct {
	seq          uint64
	ref          string
	running      bool
	interrupted  bool
	compacting   bool
	usage        *agentrun.Usage
	contextUsage *agentrun.ContextUsage
}

type acpRequest struct {
	id               json.RawMessage
	responding       bool
	providerResolved bool
	options          []acpPermissionOption
}

type acpPermissionOption struct {
	OptionID string `json:"optionId"`
	Name     string `json:"name"`
	Kind     string `json:"kind"` // allow_once | allow_always | reject_once | reject_always
}

func (c *acpConn) OwnsProcess() bool { return c.owned }

// Send validates/applies model & thought_level synchronously before emitting turn.started, then
// executes session/prompt asynchronously via safego.Go and guarantees a paired turn.completed.
func (c *acpConn) Send(ctx context.Context, in *agentrun.Input) error {
	content, err := promptContent(in)
	if err != nil {
		return err
	}
	c.mu.Lock()
	if c.turn.running {
		c.mu.Unlock()
		return agentrun.ErrBusy
	}
	c.turn.running = true
	c.turn.compacting = in.Compact
	c.turn.interrupted = false
	c.turn.usage = nil
	c.turn.contextUsage = nil
	c.mu.Unlock()

	rollback := func() {
		c.mu.Lock()
		c.turn.running = false
		c.turn.compacting = false
		c.mu.Unlock()
	}

	if err := c.applyModelAndEffort(ctx, in.Model, in.ReasoningEffort); err != nil {
		rollback()
		return err
	}

	turnUID, err := c.adapter.ids.New()
	if err != nil {
		rollback()
		return fmt.Errorf("generate antigravity turn ref: %w", err)
	}
	turnRef := turnUID.String()

	c.mu.Lock()
	c.turn.seq++
	seq := c.turn.seq
	c.turn.ref = turnRef
	c.mu.Unlock()
	c.resetStreamState()

	c.emit(&agentrun.Event{
		Type:       agentrun.EventTurnStarted,
		TurnRef:    turnRef,
		TurnStatus: agentrun.TurnRunning,
	})

	promptCtx := context.WithoutCancel(ctx)
	safego.Go(func() {
		c.runPrompt(promptCtx, seq, turnRef, content)
	}, func(recovered any) {
		c.finishTurn(seq, turnRef, agentrun.TurnFailed, nil, &agentrun.FailureError{
			Reason: agentrun.FailureProtocol,
			Err:    fmt.Errorf("antigravity prompt panicked: %w", safego.Recovered(recovered)),
		})
	})
	return nil
}

// Steer is unsupported because ACP session/prompt runs a single turn at a time.
func (c *acpConn) Steer(context.Context, *agentrun.Input) error {
	return fmt.Errorf("antigravity does not support steering an active turn: %w", agentrun.ErrInvalid)
}

func (c *acpConn) Respond(_ context.Context, interactionID string, r agentrun.Response) error {
	req, err := c.claimRequest(interactionID)
	if err != nil {
		return err
	}
	outcome := acpOutcomeForResponse(req.options, r)
	err = c.server.reply(req.id, map[string]any{"outcome": outcome})
	c.finishResponse(interactionID, req, err == nil)
	return err
}

func (c *acpConn) SetPermissionMode(ctx context.Context, p agentrun.PermissionMode) error {
	return c.applyMode(ctx, p)
}

func (c *acpConn) Interrupt(_ context.Context) error {
	c.mu.Lock()
	running := c.turn.running
	if running {
		c.turn.interrupted = true
	}
	pending := make([]*acpRequest, 0, len(c.requests))
	pendingIDs := make([]string, 0, len(c.requests))
	for id, req := range c.requests {
		if !req.responding && !req.providerResolved {
			req.responding = true
			pending = append(pending, req)
			pendingIDs = append(pendingIDs, id)
		}
	}
	c.mu.Unlock()

	for i, req := range pending {
		if err := c.server.reply(req.id, map[string]any{"outcome": map[string]any{"outcome": "cancelled"}}); err != nil {
			c.logger.Warn("cancel pending antigravity permission on interrupt", "interaction_id", pendingIDs[i], "error", err)
		}
		c.finishResponse(pendingIDs[i], req, true)
	}
	if !running {
		return agentrun.ErrNoRunningTurn
	}
	return c.server.notifyServer("session/cancel", map[string]any{"sessionId": c.acpSessionID})
}

func (c *acpConn) Terminate(ctx context.Context, sig process.Signal) error {
	if err := c.server.child.Signal(ctx, sig); err != nil {
		return fmt.Errorf("signal antigravity acp process: %w", err)
	}
	return nil
}

func (c *acpConn) Close(ctx context.Context) error {
	c.mu.Lock()
	if c.closing {
		c.mu.Unlock()
		return nil
	}
	c.closing = true
	c.mu.Unlock()

	c.server.detach(c.acpSessionID, c)
	if c.owned {
		return c.adapter.stopOwned(ctx, c.server)
	}
	if c.server.alive() {
		if _, err := c.server.call(ctx, "session/close", map[string]any{"sessionId": c.acpSessionID}); err != nil {
			c.logger.DebugContext(ctx, "close antigravity acp session", "session_id", c.acpSessionID, "error", err)
		}
	}
	return nil
}

func (c *acpConn) applyInitialSettings(ctx context.Context, spec *agentrun.Spec) error {
	if err := c.applyMode(ctx, spec.PermissionMode); err != nil {
		return err
	}
	return c.applyModelAndEffort(ctx, spec.Model, spec.ReasoningEffort)
}

func (c *acpConn) applyMode(ctx context.Context, mode agentrun.PermissionMode) error {
	target := acpMode(mode)
	_, err := c.server.call(ctx, "session/set_config_option", map[string]any{
		"sessionId": c.acpSessionID,
		"configId":  "mode",
		"value":     target,
	})
	if err != nil {
		return &agentrun.FailureError{Reason: agentrun.FailureInvalidPermission, Err: fmt.Errorf("set antigravity permission mode %q: %w", target, err)}
	}
	c.mu.Lock()
	c.permMode = mode
	c.mu.Unlock()
	return nil
}

func (c *acpConn) applyModelAndEffort(ctx context.Context, model, effort string) error {
	c.mu.Lock()
	curModel, curEff := c.currentModel, c.currentEff
	c.mu.Unlock()

	if model != "" && model != curModel {
		raw, err := c.server.call(ctx, "session/set_config_option", map[string]any{
			"sessionId": c.acpSessionID,
			"configId":  "model",
			"value":     model,
		})
		if err != nil {
			return fmt.Errorf("set antigravity model %q: %w", model, err)
		}
		c.updateConfigOptions(raw)
		c.mu.Lock()
		c.currentModel = model
		curEff = c.currentEff
		c.mu.Unlock()
	}

	if effort != "" && effort != curEff {
		raw, err := c.server.call(ctx, "session/set_config_option", map[string]any{
			"sessionId": c.acpSessionID,
			"configId":  "thought_level",
			"value":     effort,
		})
		if err != nil {
			return fmt.Errorf("set antigravity thought_level %q: %w", effort, err)
		}
		c.updateConfigOptions(raw)
		c.mu.Lock()
		c.currentEff = effort
		c.mu.Unlock()
	}
	return nil
}

func (c *acpConn) updateConfigOptions(raw json.RawMessage) {
	var resp struct {
		ConfigOptions []acpConfigOption `json:"configOptions"`
	}
	if err := json.Unmarshal(raw, &resp); err != nil {
		return
	}
	c.mu.Lock()
	defer c.mu.Unlock()
	for _, opt := range resp.ConfigOptions {
		switch opt.ID {
		case "model":
			if opt.CurrentValue != "" {
				c.currentModel = opt.CurrentValue
			}
		case "thought_level":
			c.currentEff = opt.CurrentValue
		}
	}
}

func (c *acpConn) runPrompt(ctx context.Context, seq uint64, turnRef string, content []map[string]any) {
	raw, err := c.server.call(ctx, "session/prompt", map[string]any{
		"sessionId": c.acpSessionID,
		"prompt":    content,
	})
	if err != nil {
		c.mu.Lock()
		interrupted := c.turn.interrupted && c.turn.seq == seq
		c.mu.Unlock()
		if interrupted {
			c.finishTurn(seq, turnRef, agentrun.TurnInterrupted, nil, nil)
			return
		}
		c.finishTurn(seq, turnRef, agentrun.TurnFailed, nil, classifyACPError(err))
		return
	}
	var resp struct {
		StopReason string `json:"stopReason"`
		Usage      *struct {
			InputTokens       int64 `json:"inputTokens"`
			CachedReadTokens  int64 `json:"cachedReadTokens"`
			CachedWriteTokens int64 `json:"cachedWriteTokens"`
			OutputTokens      int64 `json:"outputTokens"`
			ThoughtTokens     int64 `json:"thoughtTokens"`
			TotalTokens       int64 `json:"totalTokens"`
		} `json:"usage"`
	}
	if err := json.Unmarshal(raw, &resp); err != nil {
		c.finishTurn(seq, turnRef, agentrun.TurnFailed, nil, &agentrun.FailureError{
			Reason: agentrun.FailureProtocol,
			Err:    fmt.Errorf("parse session/prompt response: %w", err),
		})
		return
	}
	var usage *agentrun.Usage
	if resp.Usage != nil {
		usage = &agentrun.Usage{
			InputTokens:       resp.Usage.InputTokens,
			CachedInputTokens: resp.Usage.CachedReadTokens + resp.Usage.CachedWriteTokens,
			OutputTokens:      resp.Usage.OutputTokens,
			ReasoningTokens:   resp.Usage.ThoughtTokens,
		}
	}
	status := agentrun.TurnCompleted
	if resp.StopReason == "cancelled" {
		status = agentrun.TurnInterrupted
	}
	c.finishTurn(seq, turnRef, status, usage, nil)
}

// finishTurn closes any open streaming items and emits turn.completed exactly once for seq.
func (c *acpConn) finishTurn(seq uint64, turnRef string, status agentrun.TurnStatus, usage *agentrun.Usage, failure *agentrun.FailureError) {
	c.emitMu.Lock()
	defer c.emitMu.Unlock()
	c.finishTurnLocked(seq, turnRef, status, usage, failure)
}

func (c *acpConn) finishTurnLocked(seq uint64, turnRef string, status agentrun.TurnStatus, usage *agentrun.Usage, failure *agentrun.FailureError) {
	c.mu.Lock()
	if !c.turn.running || c.turn.seq != seq || c.closing {
		c.mu.Unlock()
		return
	}
	if usage == nil {
		usage = c.turn.usage
	}
	if c.turn.contextUsage != nil {
		if usage == nil {
			usage = &agentrun.Usage{}
		}
		usage.Context = c.turn.contextUsage
	}
	if usage != nil && usage.Context != nil && usage.Context.Model == "" {
		usage.Context.Model = c.currentModel
	}
	c.turn.running = false
	c.turn.compacting = false
	c.turn.interrupted = false
	c.turn.usage = nil
	c.turn.contextUsage = nil
	c.mu.Unlock()

	c.flushStreams()
	c.emit(&agentrun.Event{
		Type:       agentrun.EventTurnCompleted,
		TurnRef:    turnRef,
		TurnStatus: status,
		Usage:      usage,
		Failure:    failure,
	})
}

func (c *acpConn) serverExited(err error) {
	c.emitMu.Lock()
	defer c.emitMu.Unlock()

	c.mu.Lock()
	if c.closing || c.exited {
		c.mu.Unlock()
		return
	}
	c.exited = true
	running := c.turn.running
	seq := c.turn.seq
	turnRef := c.turn.ref
	c.mu.Unlock()

	if running {
		c.finishTurnLocked(seq, turnRef, agentrun.TurnFailed, nil, &agentrun.FailureError{
			Reason: agentrun.FailureTransport,
			Err:    fmt.Errorf("antigravity acp server exited during turn: %w", err),
		})
	}
	if c.owned {
		c.adapter.forgetOwned(c.server)
	}
	if c.onExit != nil {
		c.onExit(c)
	}
	c.emit(&agentrun.Event{
		Type:    agentrun.EventSessionFailed,
		Failure: &agentrun.FailureError{Reason: agentrun.FailureTransport, Err: err},
	})
}

func (c *acpConn) claimRequest(id string) (*acpRequest, error) {
	c.mu.Lock()
	defer c.mu.Unlock()
	req := c.requests[id]
	if req == nil || req.providerResolved {
		return nil, fmt.Errorf("%w: interaction %s is not open", agentrun.ErrInvalid, id)
	}
	if req.responding {
		return nil, fmt.Errorf("%w: interaction %s is already being answered", agentrun.ErrInvalid, id)
	}
	req.responding = true
	return req, nil
}

func (c *acpConn) finishResponse(id string, req *acpRequest, sent bool) {
	c.mu.Lock()
	defer c.mu.Unlock()
	if c.requests[id] != req {
		return
	}
	if sent || req.providerResolved {
		delete(c.requests, id)
		return
	}
	req.responding = false
}

func acpOutcomeForResponse(options []acpPermissionOption, r agentrun.Response) map[string]any {
	if r.Status == agentrun.InteractionApproved {
		preferred := []string{"allow_once", "allow_always"}
		if r.Scope == agentrun.ScopeSession {
			preferred = []string{"allow_always", "allow_once"}
		}
		if id := pickOption(options, preferred); id != "" {
			return map[string]any{"outcome": "selected", "optionId": id}
		}
	}
	if r.Status == agentrun.InteractionDeclined {
		if id := pickOption(options, []string{"reject_once", "reject_always"}); id != "" {
			return map[string]any{"outcome": "selected", "optionId": id}
		}
	}
	return map[string]any{"outcome": "cancelled"}
}

func pickOption(options []acpPermissionOption, kinds []string) string {
	for _, want := range kinds {
		for _, opt := range options {
			if opt.Kind == want && opt.OptionID != "" {
				return opt.OptionID
			}
		}
	}
	return ""
}

func promptContent(in *agentrun.Input) ([]map[string]any, error) {
	if in.Compact {
		return []map[string]any{{"type": "text", "text": "/compact"}}, nil
	}
	blocks := make([]map[string]any, 0, len(in.Attachments)+1)
	if in.Text != "" {
		blocks = append(blocks, map[string]any{"type": "text", "text": in.Text})
	}
	for _, att := range in.Attachments {
		if strings.HasPrefix(att.MimeType, "image/") {
			data, err := os.ReadFile(att.Path)
			if err != nil {
				return nil, fmt.Errorf("read attachment %q: %w", att.Path, err)
			}
			blocks = append(blocks, map[string]any{
				"type":     "image",
				"mimeType": att.MimeType,
				"data":     base64.StdEncoding.EncodeToString(data),
			})
			continue
		}
		// Non-image files are referenced by path so the agent can inspect them directly.
		label := att.Name
		if label == "" {
			label = att.Path
		}
		blocks = append(blocks, map[string]any{
			"type": "text",
			"text": fmt.Sprintf("[Attached file %s: %s]", label, att.Path),
		})
	}
	if len(blocks) == 0 {
		return nil, fmt.Errorf("%w: empty prompt", agentrun.ErrInvalid)
	}
	return blocks, nil
}

func classifyACPError(err error) *agentrun.FailureError {
	if fe, ok := errors.AsType[*agentrun.FailureError](err); ok {
		return fe
	}
	lower := strings.ToLower(err.Error())
	reason := agentrun.FailureProvider
	switch {
	case strings.Contains(lower, "unauthorized") || strings.Contains(lower, "unauthenticated") || strings.Contains(lower, "login"):
		reason = agentrun.FailureAuth
	case strings.Contains(lower, "rate limit") || strings.Contains(lower, "quota") || strings.Contains(lower, "resource_exhausted") || strings.Contains(lower, "429"):
		reason = agentrun.FailureRateLimit
	case strings.Contains(lower, "context") && (strings.Contains(lower, "limit") || strings.Contains(lower, "length") || strings.Contains(lower, "exceeded") || strings.Contains(lower, "window")):
		reason = agentrun.FailureContextExhausted
	}
	return &agentrun.FailureError{Reason: reason, Err: err}
}

func (c *acpConn) resetStreamState() {
	c.streamMu.Lock()
	defer c.streamMu.Unlock()
	c.textItemID = ""
	c.textBuf.Reset()
	c.thinkItemID = ""
	c.thinkBuf.Reset()
	clear(c.itemIDs)
	clear(c.startedTools)
	clear(c.doneTools)
	c.toolKinds = make(map[string]string)
	c.toolTitles = make(map[string]string)
	c.toolInputs = make(map[string]json.RawMessage)
}

func toolAllowed(allowed []string, name string) bool {
	if len(allowed) == 0 || name == "" {
		return false
	}
	if slices.Contains(allowed, name) {
		return true
	}
	// Normalize common MCP formats: mcp__server__tool vs server/tool vs server:tool.
	normalized := strings.NewReplacer("/", "__", ":", "__").Replace(name)
	for _, entry := range allowed {
		if entry == normalized || entry == "mcp__"+normalized {
			return true
		}
		if rest, ok := strings.CutPrefix(entry, "mcp__"); ok {
			if rest == name || rest == normalized {
				return true
			}
		}
	}
	return false
}
