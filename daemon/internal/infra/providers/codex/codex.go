// Package codex is the Codex adapter: one shared `codex app-server` speaking JSON-RPC over
// stdio, with each session as a thread.
package codex

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"path/filepath"
	"strings"
	"sync"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun/adapterkit"
	"github.com/chovy-ai/batonai/daemon/internal/infra/process"
	"github.com/chovy-ai/batonai/daemon/internal/shared/clock"
	"github.com/chovy-ai/batonai/daemon/internal/shared/config"
	"github.com/chovy-ai/batonai/daemon/internal/shared/idgen"
)

// codexMinVersion is the oldest codex-cli with app-server, experimentalApi and requestUserInput.
const codexMinVersion = "0.160.0"

// Adapter manages the shared app-server and app-servers with dedicated homes.
type Adapter struct {
	procs           process.Manager
	clock           clock.Clock
	ids             idgen.Generator
	logger          *slog.Logger
	exe             adapterkit.Executable
	localHome       string
	localAgentsHome string
	homes           adapterkit.Homes

	mu       sync.Mutex
	path     string
	server   *codexServer
	owned    map[*codexServer]struct{}
	stopping bool
}

// New constructs the adapter; it starts no process until Probe, Models or Open.
func New(procs process.Manager, clk clock.Clock, ids idgen.Generator, cli config.AgentCLI, logger *slog.Logger) *Adapter {
	return &Adapter{
		procs: procs, clock: clk, ids: ids, logger: logger,
		localHome: cli.LocalHome, localAgentsHome: cli.LocalAgentsHome,
		exe: adapterkit.Executable{Procs: procs, Clock: clk, Name: "codex", Configured: cli.Path, Minimum: codexMinVersion},
	}
}

// Probe implements adapterkit.
func (a *Adapter) Probe(ctx context.Context) (agentrun.Runtime, error) {
	rt, err := a.exe.Probe(ctx)
	if err != nil {
		return agentrun.Runtime{}, fmt.Errorf("probe codex: %w", err)
	}
	a.mu.Lock()
	a.path = ""
	if rt.Available {
		a.path = rt.Path
	}
	a.mu.Unlock()
	return rt, nil
}

// Models implements adapterkit. The models list shows which efforts a model supports.
func (a *Adapter) Models(ctx context.Context) ([]agentrun.Model, error) {
	path, s, err := a.getServer(ctx)
	if err != nil {
		return nil, err
	}
	raw, err := s.call(ctx, "model/list", map[string]any{})
	if err != nil {
		return nil, fmt.Errorf("list codex models: %w", err)
	}
	var resp struct {
		Data []codexModelInfo `json:"data"`
	}
	if err := json.Unmarshal(raw, &resp); err != nil {
		return nil, fmt.Errorf("parse codex model list: %w", err)
	}
	a.logger.DebugContext(ctx, "codex models loaded", "path", path, "count", len(resp.Data))
	return codexModels(resp.Data), nil
}

type codexModelInfo struct {
	ID                       string                 `json:"id"`
	DisplayName              string                 `json:"displayName"`
	Description              string                 `json:"description"`
	Default                  bool                   `json:"isDefault"`
	DefaultReasoningEffort   string                 `json:"defaultReasoningEffort"`
	SupportedReasoningEffort []codexEffort          `json:"supportedReasoningEfforts"`
	ServiceTiers             []agentrun.ServiceTier `json:"serviceTiers"`
	DefaultServiceTier       string                 `json:"defaultServiceTier"`
}

type codexEffort struct {
	ID          string `json:"reasoningEffort"`
	Description string `json:"description"`
}

func (e *codexEffort) UnmarshalJSON(data []byte) error {
	if len(data) > 0 && data[0] == '"' {
		if err := json.Unmarshal(data, &e.ID); err != nil {
			return fmt.Errorf("decode Codex reasoning effort: %w", err)
		}
		e.Description = e.ID
		return nil
	}
	type fields codexEffort
	if err := json.Unmarshal(data, (*fields)(e)); err != nil {
		return fmt.Errorf("decode Codex reasoning effort fields: %w", err)
	}
	return nil
}

func codexModels(info []codexModelInfo) []agentrun.Model {
	models := make([]agentrun.Model, 0, len(info))
	for i := range info {
		m := &info[i]
		efforts := make([]agentrun.ReasoningEffort, 0, len(m.SupportedReasoningEffort))
		for _, e := range m.SupportedReasoningEffort {
			efforts = append(efforts, agentrun.ReasoningEffort{ID: e.ID, Description: e.Description})
		}
		models = append(models, agentrun.Model{
			ID: m.ID, Name: m.DisplayName, Description: m.Description, Default: m.Default,
			ReasoningEfforts: efforts, DefaultReasoningEffort: m.DefaultReasoningEffort,
			ServiceTiers: m.ServiceTiers, DefaultServiceTier: m.DefaultServiceTier,
		})
	}
	return models
}

// Stop implements adapterkit.Stopper: it stops the shared app-server during daemon shutdown.
func (a *Adapter) Stop(ctx context.Context) error {
	a.mu.Lock()
	a.stopping = true
	servers := make([]*codexServer, 0, len(a.owned)+1)
	for server := range a.owned {
		servers = append(servers, server)
	}
	if a.server != nil {
		servers = append(servers, a.server)
		a.server = nil
	}
	a.mu.Unlock()
	var failures []error
	for _, server := range servers {
		if err := a.stopOwned(ctx, server); err != nil {
			failures = append(failures, err)
		}
	}
	return errors.Join(failures...)
}

// Open implements adapter: creates thread/start, thread/resume or thread/fork based on the spec.
func (a *Adapter) Open(ctx context.Context, spec *adapterkit.OpenSpec, emit adapterkit.Emit) (adapterkit.Conn, error) {
	s, ref, err := a.openServer(ctx, spec)
	if err != nil {
		return nil, err
	}
	c := &codexConn{
		adapter: a, server: s, owned: spec.Home != "", thread: ref.Thread, session: spec.Session, emit: emit, onExit: spec.OnExit,
		persisted: spec.NativeRef != "" || spec.Fork != nil,
		logger:    a.logger, requests: make(map[string]*codexRequest), itemIDs: make(map[string]string),
		turn: codexTurn{seq: 1}, // the first Send issues turn 1
	}
	if err := a.attachThread(ctx, s, c); err != nil {
		return nil, err
	}
	if encoded := ref.encode(); spec.Fork != nil || encoded != spec.NativeRef {
		emit(&agentrun.Event{Type: agentrun.EventSessionUpdated, NativeRef: encoded})
	}
	return c, nil
}

func (a *Adapter) open(ctx context.Context, s *codexServer, spec *adapterkit.OpenSpec) (codexRef, error) {
	if spec.Fork != nil {
		return a.fork(ctx, s, spec)
	}
	if spec.NativeRef != "" {
		return a.resume(ctx, s, spec)
	}
	return a.start(ctx, s, spec)
}

func (a *Adapter) start(ctx context.Context, s *codexServer, spec *adapterkit.OpenSpec) (codexRef, error) {
	params := map[string]any{"cwd": codexCwd(spec.Cwd)}
	codexApplySettings(params, &spec.Spec)
	if err := applyThreadLaunch(params, spec); err != nil {
		return codexRef{}, err
	}
	raw, err := s.call(ctx, "thread/start", params)
	if err != nil {
		return codexRef{}, fmt.Errorf("start codex thread: %w", err)
	}
	var resp struct {
		Thread codexThreadInfo `json:"thread"`
	}
	if err := json.Unmarshal(raw, &resp); err != nil {
		return codexRef{}, fmt.Errorf("parse codex thread/start: %w", err)
	}
	ref := codexRef{Thread: resp.Thread.ID}
	if _, configured := params["developerInstructions"]; configured {
		ref.InstructionsHash = codexInstructionsHash(spec.Instructions)
	}
	return ref, nil
}

func (a *Adapter) resume(ctx context.Context, s *codexServer, spec *adapterkit.OpenSpec) (codexRef, error) {
	ref, err := decodeCodexRef(spec.NativeRef)
	if err != nil {
		return codexRef{}, err
	}
	return openInheritedThread(ctx, s, spec, ref, map[string]any{"threadId": ref.Thread})
}

func (a *Adapter) fork(ctx context.Context, s *codexServer, spec *adapterkit.OpenSpec) (codexRef, error) {
	source, err := decodeCodexRef(spec.Fork.Ref)
	if err != nil {
		return codexRef{}, err
	}
	params := map[string]any{"threadId": source.Thread, "excludeTurns": true}
	if spec.Fork.TurnRef != "" {
		params["lastTurnId"] = spec.Fork.TurnRef
		params["excludeTurns"] = false
	}
	return openInheritedThread(ctx, s, spec, source, params)
}

type codexThreadInfo struct {
	ID string `json:"id"`
}

func codexApplySettings(params map[string]any, spec *agentrun.Spec) {
	if spec.Model != "" {
		params["model"] = spec.Model
	}
	if spec.ReasoningEffort != "" {
		params["reasoningEffort"] = spec.ReasoningEffort
	}
	if spec.Instructions != "" || spec.Launch != nil || spec.Home != "" {
		params["developerInstructions"] = spec.Instructions
	}
	perm := codexPermission(spec.PermissionMode)
	if spec.Launch != nil && spec.Launch.DisableNetwork && spec.PermissionMode == agentrun.PermissionModeAuto {
		perm.sandbox = "workspace-write"
		perm.approval = "never"
		perm.reviewer = ""
	}
	if perm.sandbox != "" {
		params["sandbox"] = perm.sandbox
	}
	if perm.approval != nil {
		params["approvalPolicy"] = perm.approval
	}
	if perm.reviewer != "" {
		params["approvalsReviewer"] = perm.reviewer
	}
}

// codexPerm is the sandbox and approval settings for one permission level (§9.3.16). Thread
// start, resume and fork take the sandbox mode string; thread/settings/update takes the policy.
type codexPerm struct {
	sandbox  string // SandboxMode
	policy   any    // SandboxPolicy
	approval any
	reviewer string
}

func codexPermission(p agentrun.PermissionMode) codexPerm {
	switch p {
	case agentrun.PermissionModeAuto:
		return codexPerm{
			sandbox: "workspace-write", policy: map[string]any{"type": "workspaceWrite"},
			approval: "on-request", reviewer: "auto_review",
		}
	case agentrun.PermissionModeFullAccess:
		return codexPerm{
			sandbox: "danger-full-access", policy: map[string]any{"type": "dangerFullAccess"},
			approval: "never",
		}
	case agentrun.PermissionModeDefault:
		return codexPerm{} // pass nothing: config.toml or the thread's last settings apply
	default:
		return codexPerm{} // rejected earlier by the manager's validation
	}
}

func codexCwd(dir string) string {
	if dir == "" {
		return "/"
	}
	if !filepath.IsAbs(dir) {
		return "/" + dir
	}
	return dir
}

type codexRef struct {
	Thread           string `json:"t"`
	InstructionsHash string `json:"instructions_hash,omitempty"`
}

func (r codexRef) encode() string {
	data, err := json.Marshal(r)
	if err != nil {
		panic(fmt.Sprintf("encode codex ref: %v", err)) // unreachable: strings always encode
	}
	return string(data)
}

func decodeCodexRef(ref string) (codexRef, error) {
	var r codexRef
	if err := json.Unmarshal([]byte(ref), &r); err != nil {
		return codexRef{}, fmt.Errorf("%w: decode codex ref: %w", agentrun.ErrInvalid, err)
	}
	if r.Thread == "" {
		return codexRef{}, fmt.Errorf("%w: codex ref has no thread", agentrun.ErrInvalid)
	}
	return r, nil
}

func (a *Adapter) executable(ctx context.Context) (string, error) {
	a.mu.Lock()
	path := a.path
	a.mu.Unlock()
	if path == "" {
		path = a.exe.Find(ctx)
		if path == "" {
			return "", &agentrun.FailureError{Reason: agentrun.FailureProvider, Err: fmt.Errorf("%w: codex %s", agentrun.ErrUnavailable, agentrun.RuntimeNotInstalled)}
		}
	}
	return path, nil
}

func (a *Adapter) getServer(ctx context.Context) (string, *codexServer, error) {
	path, err := a.executable(ctx)
	if err != nil {
		return "", nil, err
	}
	a.mu.Lock()
	defer a.mu.Unlock()
	if a.stopping {
		return "", nil, fmt.Errorf("start codex app-server: %w", agentrun.ErrUnavailable)
	}
	if a.server != nil && a.server.alive() {
		return path, a.server, nil
	}
	proc := &process.Spec{Path: path, Args: serverArgs(), Env: pathFirstEnv(path)}
	s, err := startCodexServer(ctx, a.procs, a.clock, proc, a.logger, nil, adapterkit.ProviderRedactor(proc.Env, nil))
	if err != nil {
		return "", nil, err
	}
	a.server, a.path = s, path
	a.logger.InfoContext(ctx, "codex app-server started", "path", path)
	return path, s, nil
}

// codexConn is one Codex thread. The app-server delivers its notifications and server requests
// by calling notify and request on the reader goroutine.
type codexConn struct {
	owned   bool
	adapter *Adapter
	server  *codexServer
	thread  string
	session string
	emit    adapterkit.Emit
	onExit  func(adapterkit.Conn)
	logger  *slog.Logger

	mu             sync.Mutex
	requests       map[string]*codexRequest    // keyed by the BatonAI interaction ID
	itemText       map[string]*strings.Builder // reader-owned partial item text
	itemStarts     map[string]*agentrun.Item   // reader-owned snapshots of started items
	commandResults map[string]*agentrun.Item   // reader-owned completed commands that may still receive output
	terminalItems  map[string]string
	itemIDs        map[string]string // reader-owned native item references to BatonAI IDs
	turn           codexTurn
	closing        bool
	exited         bool
	// persisted is false for a thread/start thread until its first turn: Codex has no rollout to
	// reload such a thread from, so closing it must keep it loaded.
	persisted bool
}

var _ codexThreadHandler = (*codexConn)(nil)

type codexTurn struct {
	seq        uint64
	id         string
	running    bool
	compacting bool
	compacted  bool
	usage      *agentrun.Usage // the latest thread/tokenUsage/updated for this turn
}

type codexRequest struct {
	id               json.RawMessage
	responding       bool
	providerResolved bool
	approval         string // the kind: command | file_change | permissions
	texts            map[string]string
}

func (c *codexConn) Send(ctx context.Context, in *agentrun.Input) error {
	c.mu.Lock()
	if c.turn.running {
		c.mu.Unlock()
		return agentrun.ErrBusy
	}
	c.turn.running = true
	c.turn.compacting = in.Compact
	seq := c.turn.seq
	c.mu.Unlock()
	err := c.startNativeTurn(ctx, in)
	if err != nil {
		c.mu.Lock()
		reported := c.turn.seq != seq // the turn already ended through provider events
		if !reported {
			c.turn.running, c.turn.compacting = false, false
		}
		c.mu.Unlock()
		if !reported {
			return err
		}
	}
	return nil
}

func (c *codexConn) Steer(ctx context.Context, in *agentrun.Input) error {
	c.mu.Lock()
	running, turnID := c.turn.running, c.turn.id
	c.mu.Unlock()
	if !running || turnID == "" {
		return agentrun.ErrNoRunningTurn
	}
	content, err := codexContent(in)
	if err != nil {
		return err
	}
	_, err = c.server.call(ctx, "turn/steer", map[string]any{
		"threadId": c.thread, "expectedTurnId": turnID, "input": content,
	})
	if err != nil {
		c.mu.Lock()
		sameTurn := c.turn.running && c.turn.id == turnID
		c.mu.Unlock()
		if !sameTurn {
			return fmt.Errorf("steer codex turn: %w: %w", agentrun.ErrNoRunningTurn, err)
		}
		return fmt.Errorf("steer codex turn: %w", err)
	}
	return nil
}

func (c *codexConn) Respond(_ context.Context, interactionID string, r agentrun.Response) error {
	c.mu.Lock()
	req := c.requests[interactionID]
	if req == nil || req.responding {
		c.mu.Unlock()
		return fmt.Errorf("%w: interaction %q is not open", agentrun.ErrInvalid, interactionID)
	}
	kind := agentrun.InteractionApproval
	if req.approval == "" {
		kind = agentrun.InteractionQuestion
	}
	if !kind.Accepts(r.Status) {
		c.mu.Unlock()
		return fmt.Errorf("%w: invalid status %q for %s", agentrun.ErrInvalid, r.Status, kind)
	}
	req.responding = true
	c.mu.Unlock()
	var result any
	switch req.approval {
	case "command":
		result = codexCommandDecision(r)
	case "file_change":
		result = codexFileDecision(r)
	case "permissions":
		result = codexPermissionsResponse(r)
	case "":
		result = codexQuestionResponse(r, req.texts)
	default:
		return fmt.Errorf("%w: unknown request kind %q", agentrun.ErrInvalid, req.approval)
	}
	return c.finishResponse(interactionID, req, kind, r.Status, c.server.reply(req.id, result))
}

func (c *codexConn) SetPermissionMode(ctx context.Context, p agentrun.PermissionMode) error {
	perm := codexPermission(p)
	params := map[string]any{"threadId": c.thread}
	if perm.policy != nil {
		params["sandboxPolicy"] = perm.policy
	}
	if perm.approval != nil {
		params["approvalPolicy"] = perm.approval
	}
	if perm.reviewer != "" {
		params["approvalsReviewer"] = perm.reviewer
	}
	_, err := c.server.call(ctx, "thread/settings/update", params)
	if err != nil {
		return fmt.Errorf("set codex permission: %w", err)
	}
	return nil
}

func (c *codexConn) Interrupt(ctx context.Context) error {
	c.mu.Lock()
	reqs := make([]*codexRequest, 0, len(c.requests))
	for _, req := range c.requests {
		reqs = append(reqs, req)
	}
	turnID := c.turn.id
	c.mu.Unlock()
	if turnID == "" {
		return agentrun.ErrNoRunningTurn
	}
	for _, req := range reqs {
		var empty any
		switch req.approval {
		case "command":
			empty = map[string]any{"decision": "decline"}
		case "file_change":
			empty = map[string]any{"decision": "decline"}
		case "permissions":
			empty = map[string]any{"permissions": map[string]any{}}
		case "":
			answers := make(map[string]map[string][]string, len(req.texts))
			for id := range req.texts {
				answers[id] = map[string][]string{"answers": {}}
			}
			empty = map[string]any{"answers": answers}
		}
		if err := c.server.reply(req.id, empty); err != nil {
			c.logger.Warn("answer codex request before interrupt", "error", err)
		}
	}
	_, err := c.server.call(ctx, "turn/interrupt", map[string]any{"threadId": c.thread, "turnId": turnID})
	if err != nil {
		return fmt.Errorf("interrupt codex turn: %w", err)
	}
	return nil
}

// Terminate signals the shared app-server, which ends every thread it hosts.
func (c *codexConn) Terminate(ctx context.Context, sig process.Signal) error {
	if err := c.server.child.Signal(ctx, sig); err != nil {
		return fmt.Errorf("terminate codex app-server: %w", err)
	}
	return nil
}

// OwnsProcess implements adapterkit.Conn.
func (c *codexConn) OwnsProcess() bool { return c.owned }

// Close detaches the thread and stops its app-server when the connection owns it.
func (c *codexConn) Close(ctx context.Context) error {
	c.mu.Lock()
	c.closing = true
	running := c.turn.id != ""
	c.mu.Unlock()
	defer c.server.detach(c.thread, c)
	if c.owned {
		return c.adapter.stopOwned(ctx, c.server)
	}
	if running {
		if err := c.Interrupt(ctx); err != nil && !errors.Is(err, agentrun.ErrNoRunningTurn) {
			return fmt.Errorf("stop closed codex turn: %w", err)
		}
	}
	c.mu.Lock()
	persisted := c.persisted
	c.mu.Unlock()
	if !persisted {
		return nil
	}
	// A loaded thread ignores the config of a later thread/resume (V20.1), so the next open could
	// not apply a changed launch. Unloading is best effort: a failure only keeps the old config.
	if _, err := c.server.call(ctx, "thread/unsubscribe", map[string]any{"threadId": c.thread}); err != nil {
		c.logger.WarnContext(ctx, "unsubscribe closed codex thread", "thread", c.thread, "error", err)
	}
	return nil
}

// The provider can acknowledge the resolution before its reply returns. Keep the user's
// status when the response was written, or close as cancelled if the provider resolved it
// independently and the write failed.
func (c *codexConn) finishResponse(
	interactionID string, req *codexRequest, kind agentrun.InteractionKind, status agentrun.InteractionStatus, writeErr error,
) error {
	c.mu.Lock()
	if writeErr != nil && !req.providerResolved {
		req.responding = false
		c.mu.Unlock()
		return writeErr
	}
	delete(c.requests, interactionID)
	c.mu.Unlock()
	if writeErr != nil {
		status = agentrun.InteractionCancelled
	}
	c.emit(&agentrun.Event{Type: agentrun.EventInteractionResolved, Interaction: &agentrun.Interaction{ID: interactionID, Kind: kind, Status: status}})
	return writeErr
}

func codexContent(in *agentrun.Input) ([]any, error) {
	var text strings.Builder
	text.WriteString(in.Text)
	content := []any{}
	for _, attachment := range in.Attachments {
		if strings.HasPrefix(attachment.MimeType, "image/") {
			content = append(content, map[string]any{"type": "localImage", "path": attachment.Path})
		} else {
			fmt.Fprintf(&text, "\n%s", attachment.Path)
		}
	}
	content = append([]any{map[string]any{"type": "text", "text": text.String()}}, content...)
	return content, nil
}

func codexCommandDecision(r agentrun.Response) map[string]any {
	if r.Status != agentrun.InteractionApproved {
		return map[string]any{"decision": "decline"}
	}
	if r.Scope == agentrun.ScopeSession {
		return map[string]any{"decision": "acceptForSession"}
	}
	return map[string]any{"decision": "accept"}
}

func codexFileDecision(r agentrun.Response) map[string]any {
	if r.Status != agentrun.InteractionApproved {
		return map[string]any{"decision": "decline"}
	}
	if r.Scope == agentrun.ScopeSession {
		return map[string]any{"decision": "acceptForSession"}
	}
	return map[string]any{"decision": "accept"}
}

func codexPermissionsResponse(r agentrun.Response) map[string]any {
	perms := map[string]any{}
	if r.Status == agentrun.InteractionApproved {
		perms = map[string]any{"fileSystem": map[string]any{}, "network": map[string]any{}}
	}
	result := map[string]any{"permissions": perms}
	if r.Scope == agentrun.ScopeSession {
		result["scope"] = "session"
	}
	return result
}

func codexQuestionResponse(r agentrun.Response, texts map[string]string) map[string]any {
	answers := make(map[string]map[string][]string, len(texts))
	for id := range texts {
		labels := r.Answers[id]
		if r.Status == agentrun.InteractionCancelled {
			labels = []string{}
		}
		answers[id] = map[string][]string{"answers": labels}
	}
	return map[string]any{"answers": answers}
}

func (c *codexConn) startNativeTurn(ctx context.Context, in *agentrun.Input) error {
	if in.Compact {
		if _, err := c.server.call(ctx, "thread/compact/start", map[string]any{"threadId": c.thread}); err != nil {
			return fmt.Errorf("compact codex thread: %w", err)
		}
		return nil
	}
	content, err := codexContent(in)
	if err != nil {
		return err
	}
	params := map[string]any{"threadId": c.thread, "input": content}
	for key, value := range map[string]string{"model": in.Model, "effort": in.ReasoningEffort, "serviceTier": in.ServiceTier} {
		if value != "" {
			params[key] = value
		}
	}
	_, err = c.server.call(ctx, "turn/start", params)
	if err != nil {
		return fmt.Errorf("start codex turn: %w", err)
	}
	c.mu.Lock()
	c.persisted = true
	c.mu.Unlock()
	return nil
}
