// Package antigravity is the Antigravity ACP adapter: one shared `agy acp --stdio` server
// speaking JSON-RPC 2.0 over stdio, with dedicated servers for managed agent homes.
package antigravity

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"sync"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun/adapterkit"
	"github.com/chovy-ai/batonai/daemon/internal/infra/process"
	"github.com/chovy-ai/batonai/daemon/internal/shared/clock"
	"github.com/chovy-ai/batonai/daemon/internal/shared/config"
	"github.com/chovy-ai/batonai/daemon/internal/shared/idgen"
)

// antigravityMinVersion is the oldest agy CLI supporting ACP stdio sessions and configOptions.
const antigravityMinVersion = "1.5.0"

// Adapter manages the shared ACP server and per-home ACP servers for managed agents.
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
	server   *acpServer
	owned    map[*acpServer]struct{}
	stopping bool
	tier     string
}

var (
	_ adapterkit.Adapter            = (*Adapter)(nil)
	_ adapterkit.Stopper            = (*Adapter)(nil)
	_ adapterkit.RuntimeSkillLister = (*Adapter)(nil)
	_ adapterkit.TitleGenerator     = (*Adapter)(nil)
	_ adapterkit.UsageReader        = (*Adapter)(nil)
)

// New constructs the Antigravity ACP adapter; it starts no process until Probe, Models or Open.
func New(procs process.Manager, clk clock.Clock, ids idgen.Generator, cli config.AgentCLI, logger *slog.Logger) *Adapter {
	return &Adapter{
		procs: procs, clock: clk, ids: ids, logger: logger,
		localHome: cli.LocalHome, localAgentsHome: cli.LocalAgentsHome,
		exe: adapterkit.Executable{Procs: procs, Clock: clk, Name: "agy", Configured: cli.Path, Minimum: antigravityMinVersion},
	}
}

// Probe implements adapterkit.Adapter.
func (a *Adapter) Probe(ctx context.Context) (agentrun.Runtime, error) {
	rt, err := a.exe.Probe(ctx)
	if err != nil {
		return agentrun.Runtime{}, fmt.Errorf("probe antigravity: %w", err)
	}
	a.mu.Lock()
	a.path = ""
	if rt.Available {
		a.path = rt.Path
	}
	a.mu.Unlock()
	return rt, nil
}

// Models implements adapterkit.Adapter. It opens a short-lived ACP session to read model and
// thought_level configOptions and immediately closes it.
func (a *Adapter) Models(ctx context.Context) ([]agentrun.Model, error) {
	path, s, err := a.getServer(ctx)
	if err != nil {
		return nil, err
	}
	raw, err := s.call(ctx, "session/new", map[string]any{
		"cwd":        os.TempDir(),
		"mcpServers": []any{},
	})
	if err != nil {
		return nil, fmt.Errorf("list antigravity models: %w", err)
	}
	var resp acpSessionResult
	if err := json.Unmarshal(raw, &resp); err != nil {
		return nil, fmt.Errorf("parse antigravity session/new: %w", err)
	}
	if resp.SessionID != "" {
		if _, closeErr := s.call(context.WithoutCancel(ctx), "session/close", map[string]any{"sessionId": resp.SessionID}); closeErr != nil {
			a.logger.WarnContext(ctx, "close antigravity model probe session", "session_id", resp.SessionID, "error", closeErr)
		}
	}
	a.recordTier(resp.tierName())
	models := parseACPModels(&resp)
	a.logger.DebugContext(ctx, "antigravity models loaded", "path", path, "count", len(models))
	return models, nil
}

// Stop implements adapterkit.Stopper: it stops all owned servers and the shared ACP server.
func (a *Adapter) Stop(ctx context.Context) error {
	a.mu.Lock()
	a.stopping = true
	servers := make([]*acpServer, 0, len(a.owned)+1)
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

// Open implements adapterkit.Adapter. ACP does not support native session/fork, so fork requests
// return adapterkit.ErrNativeForkUnsupported and let agentrun apply its provider-neutral fallback.
func (a *Adapter) Open(ctx context.Context, spec *adapterkit.OpenSpec, emit adapterkit.Emit) (adapterkit.Conn, error) {
	if spec.Fork != nil {
		return nil, adapterkit.ErrNativeForkUnsupported
	}
	s, res, ref, err := a.openServer(ctx, spec)
	if err != nil {
		return nil, err
	}
	a.recordTier(res.tierName())
	var allowedTools []string
	if spec.Launch != nil {
		allowedTools = slices.Clone(spec.Launch.AllowedTools)
	}
	c := &acpConn{
		adapter:      a,
		server:       s,
		owned:        spec.Home != "" || processSpecificLaunch(spec.Launch),
		acpSessionID: ref.Session,
		session:      spec.Session,
		emit:         emit,
		onExit:       spec.OnExit,
		logger:       a.logger,
		permMode:     spec.PermissionMode,
		allowedTools: allowedTools,
		currentModel: res.currentModel(),
		currentEff:   res.currentThoughtLevel(),
		requests:     make(map[string]*acpRequest),
		itemIDs:      make(map[string]string),
		startedTools: make(map[string]bool),
		doneTools:    make(map[string]bool),
		toolKinds:    make(map[string]string),
		toolTitles:   make(map[string]string),
		toolInputs:   make(map[string]json.RawMessage),
	}
	if err := a.attachSession(ctx, s, c); err != nil {
		return nil, err
	}
	if err := c.applyInitialSettings(ctx, &spec.Spec); err != nil {
		s.detach(c.acpSessionID, c)
		if c.owned {
			return nil, errors.Join(err, a.stopOwned(context.WithoutCancel(ctx), s))
		}
		return nil, err
	}
	if encoded := ref.encode(); encoded != spec.NativeRef {
		emit(&agentrun.Event{Type: agentrun.EventSessionUpdated, NativeRef: encoded})
	}
	return c, nil
}

func (a *Adapter) openSession(ctx context.Context, s *acpServer, spec *adapterkit.OpenSpec) (acpSessionResult, acpRef, error) {
	params := map[string]any{
		"cwd":        acpCwd(spec.Cwd),
		"mcpServers": acpMCPServers(spec.MCPServers),
	}
	if dirs := acpAdditionalDirs(spec.Launch); len(dirs) > 0 {
		params["additionalDirectories"] = dirs
	}
	if spec.Instructions != "" {
		params["_meta"] = map[string]any{
			"antigravity": map[string]any{
				"systemPrompt": map[string]any{
					"append": spec.Instructions,
				},
			},
		}
	}
	method := "session/new"
	if spec.NativeRef != "" {
		ref, err := decodeACPRef(spec.NativeRef)
		if err != nil {
			return acpSessionResult{}, acpRef{}, err
		}
		method = "session/resume"
		params["sessionId"] = ref.Session
	}
	raw, err := s.call(ctx, method, params)
	if err != nil {
		if method == "session/resume" && spec.Home == "" {
			return acpSessionResult{}, acpRef{}, &agentrun.FailureError{Reason: agentrun.FailureResumeRejected, Err: fmt.Errorf("resume antigravity session: %w", err)}
		}
		return acpSessionResult{}, acpRef{}, fmt.Errorf("call %s: %w", method, err)
	}
	var resp acpSessionResult
	if err := json.Unmarshal(raw, &resp); err != nil {
		return acpSessionResult{}, acpRef{}, fmt.Errorf("parse %s response: %w", method, err)
	}
	if resp.SessionID == "" {
		sid, ok := params["sessionId"].(string)
		if !ok || sid == "" {
			return acpSessionResult{}, acpRef{}, fmt.Errorf("%s returned empty sessionId", method)
		}
		resp.SessionID = sid
	}
	return resp, acpRef{Session: resp.SessionID}, nil
}

type acpRef struct {
	Session string `json:"session"`
}

func (r acpRef) encode() string {
	data, err := json.Marshal(r)
	if err != nil {
		panic(fmt.Sprintf("encode antigravity ref: %v", err))
	}
	return string(data)
}

func decodeACPRef(ref string) (acpRef, error) {
	var r acpRef
	if err := json.Unmarshal([]byte(ref), &r); err != nil || r.Session == "" {
		return acpRef{}, fmt.Errorf("%w: antigravity session reference %q", agentrun.ErrInvalid, ref)
	}
	return r, nil
}

func acpCwd(dir string) string {
	if dir == "" {
		return "/"
	}
	if !filepath.IsAbs(dir) {
		return "/" + dir
	}
	return dir
}

func acpMode(p agentrun.PermissionMode) string {
	switch p {
	case agentrun.PermissionModeAuto, agentrun.PermissionModeFullAccess:
		return "auto"
	case agentrun.PermissionModeDefault:
		return "default"
	default:
		return "default"
	}
}

func (a *Adapter) executable(ctx context.Context) (string, error) {
	a.mu.Lock()
	path := a.path
	a.mu.Unlock()
	if path == "" {
		path = a.exe.Find(ctx)
		if path == "" {
			return "", &agentrun.FailureError{Reason: agentrun.FailureProvider, Err: fmt.Errorf("%w: antigravity %s", agentrun.ErrUnavailable, agentrun.RuntimeNotInstalled)}
		}
	}
	return path, nil
}

func (a *Adapter) getServer(ctx context.Context) (string, *acpServer, error) {
	path, err := a.executable(ctx)
	if err != nil {
		return "", nil, err
	}
	a.mu.Lock()
	defer a.mu.Unlock()
	if a.stopping {
		return "", nil, fmt.Errorf("start antigravity acp server: %w", agentrun.ErrUnavailable)
	}
	if a.server != nil && a.server.alive() {
		return path, a.server, nil
	}
	proc := &process.Spec{Path: path, Args: serverArgs(), Env: pathFirstEnv(path)}
	s, err := startACPServer(ctx, a.procs, a.clock, proc, a.logger, nil, adapterkit.ProviderRedactor(proc.Env, nil))
	if err != nil {
		return "", nil, err
	}
	a.server, a.path = s, path
	a.logger.InfoContext(ctx, "antigravity acp server started", "path", path)
	return path, s, nil
}

func (a *Adapter) recordTier(tier string) {
	if tier == "" {
		return
	}
	a.mu.Lock()
	a.tier = tier
	a.mu.Unlock()
}

type acpSessionResult struct {
	SessionID     string            `json:"sessionId"`
	Models        *acpModelsInfo    `json:"models,omitempty"`
	Modes         *acpModesInfo     `json:"modes,omitempty"`
	ConfigOptions []acpConfigOption `json:"configOptions,omitempty"`
	Meta          *acpSessionMeta   `json:"_meta,omitempty"`
}

type acpModelsInfo struct {
	AvailableModels []acpModelEntry `json:"availableModels"`
	CurrentModelID  string          `json:"currentModelId"`
}

type acpModelEntry struct {
	ModelID     string `json:"modelId"`
	Name        string `json:"name"`
	Description string `json:"description,omitempty"`
}

type acpModesInfo struct {
	CurrentModeID  string         `json:"currentModeId"`
	AvailableModes []acpModeEntry `json:"availableModes"`
}

type acpModeEntry struct {
	ID          string `json:"id"`
	Name        string `json:"name"`
	Description string `json:"description,omitempty"`
}

type acpConfigOption struct {
	ID           string            `json:"id"`
	Name         string            `json:"name"`
	Category     string            `json:"category,omitempty"`
	Type         string            `json:"type,omitempty"`
	CurrentValue string            `json:"currentValue"`
	Options      []acpSelectOption `json:"options,omitempty"`
}

type acpSelectOption struct {
	Value       string `json:"value"`
	Name        string `json:"name"`
	Description string `json:"description,omitempty"`
}

type acpSessionMeta struct {
	Antigravity *struct {
		Tier json.RawMessage `json:"tier,omitempty"`
	} `json:"antigravity,omitempty"`
}

func (r *acpSessionResult) tierName() string {
	if r == nil || r.Meta == nil || r.Meta.Antigravity == nil || len(r.Meta.Antigravity.Tier) == 0 {
		return ""
	}
	var obj struct {
		Name string `json:"name"`
		ID   string `json:"id"`
	}
	if err := json.Unmarshal(r.Meta.Antigravity.Tier, &obj); err == nil {
		if obj.Name != "" {
			return obj.Name
		}
		return obj.ID
	}
	var s string
	if err := json.Unmarshal(r.Meta.Antigravity.Tier, &s); err == nil {
		return s
	}
	return ""
}

func (r *acpSessionResult) findConfig(id string) *acpConfigOption {
	for i := range r.ConfigOptions {
		if r.ConfigOptions[i].ID == id || r.ConfigOptions[i].Category == id {
			return &r.ConfigOptions[i]
		}
	}
	return nil
}

func (r *acpSessionResult) currentModel() string {
	if opt := r.findConfig("model"); opt != nil && opt.CurrentValue != "" {
		return opt.CurrentValue
	}
	if r.Models != nil {
		return r.Models.CurrentModelID
	}
	return ""
}

func (r *acpSessionResult) currentThoughtLevel() string {
	if opt := r.findConfig("thought_level"); opt != nil {
		return opt.CurrentValue
	}
	return ""
}

type effortEntry struct {
	id    string
	label string
}

func orderedEfforts() []effortEntry {
	return []effortEntry{
		{id: "low", label: "Low"},
		{id: "medium", label: "Medium"},
		{id: "high", label: "High"},
		{id: "xhigh", label: "Extra"},
		{id: "max", label: "Max"},
	}
}

func effortLabel(id string) (string, bool) {
	for _, entry := range orderedEfforts() {
		if entry.id == id {
			return entry.label, true
		}
	}
	return "", false
}

// parseACPModels combines configOptions(model, thought_level) with models.availableModels so
// every model carries its exact supported reasoning effort levels without extra RPC roundtrips.
func parseACPModels(resp *acpSessionResult) []agentrun.Model {
	modelOpt := resp.findConfig("model")
	if modelOpt == nil || len(modelOpt.Options) == 0 {
		return parseFallbackModels(resp.Models)
	}
	thoughtOpt := resp.findConfig("thought_level")
	var available []acpModelEntry
	if resp.Models != nil {
		available = resp.Models.AvailableModels
	}
	out := make([]agentrun.Model, 0, len(modelOpt.Options))
	for _, base := range modelOpt.Options {
		isDefault := base.Value == modelOpt.CurrentValue
		efforts, defEffort := resolveModelEfforts(base.Value, isDefault, available, thoughtOpt)
		out = append(out, agentrun.Model{
			ID:                     base.Value,
			Name:                   base.Name,
			Description:            base.Description,
			Default:                isDefault,
			ReasoningEfforts:       efforts,
			DefaultReasoningEffort: defEffort,
		})
	}
	return out
}

func parseFallbackModels(info *acpModelsInfo) []agentrun.Model {
	if info == nil {
		return nil
	}
	out := make([]agentrun.Model, 0, len(info.AvailableModels))
	for _, entry := range info.AvailableModels {
		out = append(out, agentrun.Model{
			ID:          entry.ModelID,
			Name:        entry.Name,
			Description: entry.Description,
			Default:     entry.ModelID == info.CurrentModelID,
		})
	}
	return out
}

func resolveModelEfforts(baseID string, isDefault bool, available []acpModelEntry, thoughtOpt *acpConfigOption) ([]agentrun.ReasoningEffort, string) {
	efforts, firstEffort := effortsForModel(baseID, available)
	if len(efforts) == 0 && isDefault && thoughtOpt != nil {
		efforts = effortsFromConfig(thoughtOpt.Options)
	}
	if len(efforts) == 0 {
		return nil, ""
	}
	if isDefault && thoughtOpt != nil && hasEffort(efforts, thoughtOpt.CurrentValue) {
		return efforts, thoughtOpt.CurrentValue
	}
	if firstEffort != "" {
		return efforts, firstEffort
	}
	return efforts, efforts[0].ID
}

func effortsFromConfig(options []acpSelectOption) []agentrun.ReasoningEffort {
	out := make([]agentrun.ReasoningEffort, 0, len(options))
	for _, opt := range options {
		desc := opt.Description
		if desc == "" {
			desc = opt.Name
		}
		out = append(out, agentrun.ReasoningEffort{ID: opt.Value, Description: desc})
	}
	return out
}

func effortsForModel(baseID string, available []acpModelEntry) ([]agentrun.ReasoningEffort, string) {
	prefix := baseID + "-"
	found := make(map[string]string)
	first := ""
	for _, entry := range available {
		suffix, ok := strings.CutPrefix(entry.ModelID, prefix)
		if !ok {
			continue
		}
		label, valid := effortLabel(suffix)
		if !valid {
			continue
		}
		if first == "" {
			first = suffix
		}
		found[suffix] = label
	}
	if len(found) == 0 {
		return nil, ""
	}
	efforts := make([]agentrun.ReasoningEffort, 0, len(found))
	for _, entry := range orderedEfforts() {
		if label, ok := found[entry.id]; ok {
			efforts = append(efforts, agentrun.ReasoningEffort{ID: entry.id, Description: label})
		}
	}
	return efforts, first
}

func hasEffort(efforts []agentrun.ReasoningEffort, id string) bool {
	for _, effort := range efforts {
		if effort.ID == id {
			return true
		}
	}
	return false
}
