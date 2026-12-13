// Package claude is the Claude Code adapter: one resident `claude -p` stream-json process per
// session, with approvals and native questions over the stdio permission prompt tool.
package claude

import (
	"context"
	"encoding/json"
	"fmt"
	"log/slog"
	"os"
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

// claudeMinVersion is the oldest Claude Code with stream-json control requests (chovy-multica).
const claudeMinVersion = "2.0.0"

// Adapter runs one resident `claude -p` stream-json process per open session.
type Adapter struct {
	procs     process.Manager
	clock     clock.Clock
	ids       idgen.Generator
	logger    *slog.Logger
	exe       adapterkit.Executable
	localHome string
	homes     adapterkit.Homes

	mu   sync.Mutex
	path string // the last available adapterkit.Executable

	snapshotMu   sync.Mutex
	snapshotPath string
	snapshotOff  bool
}

// New constructs the adapter; it starts no process until Probe, Models or Open.
func New(procs process.Manager, clk clock.Clock, ids idgen.Generator, cli config.AgentCLI, logger *slog.Logger) *Adapter {
	return &Adapter{
		procs: procs, clock: clk, ids: ids, logger: logger, localHome: cli.LocalHome,
		exe: adapterkit.Executable{Procs: procs, Clock: clk, Name: "claude", Configured: cli.Path, Minimum: claudeMinVersion},
	}
}

// Probe implements adapterkit.
func (a *Adapter) Probe(ctx context.Context) (agentrun.Runtime, error) {
	rt, err := a.exe.Probe(ctx)
	if err != nil {
		return agentrun.Runtime{}, fmt.Errorf("probe claude: %w", err)
	}
	a.mu.Lock()
	a.path = ""
	if rt.Available {
		a.path = rt.Path
	}
	a.mu.Unlock()
	return rt, nil
}

// Models implements adapterkit. The initialize response lists the models and their efforts.
func (a *Adapter) Models(ctx context.Context) ([]agentrun.Model, error) {
	path, err := a.executable(ctx)
	if err != nil {
		return nil, err
	}
	proc := &process.Spec{Path: path, Args: append(claudeBaseArgs(), "--no-session-persistence"), Env: claudeEnv(path)}
	c, err := a.launch(ctx, proc, claudeRef{}, func(*agentrun.Event) {}, nil, "probe", launchHooks{redact: adapterkit.ProviderRedactor(proc.Env, nil)})
	if err != nil {
		return nil, err
	}
	models := claudeModels(c.initResult)
	if err := c.Close(ctx); err != nil {
		a.logger.WarnContext(ctx, "stop claude model probe", "error", err)
	}
	return models, nil
}

// Open implements adapter: a new session gets a pre-generated ID, a fork resumes its source with
// --fork-session, and anything else resumes NativeRef.
func (a *Adapter) Open(ctx context.Context, spec *adapterkit.OpenSpec, emit adapterkit.Emit) (adapterkit.Conn, error) {
	path, err := a.executable(ctx)
	if err != nil {
		return nil, err
	}
	ref, err := a.openRef(spec)
	if err != nil {
		return nil, err
	}
	proc := &process.Spec{Path: path, Dir: spec.Cwd, Env: claudeEnv(path)}
	c, err := a.openProcess(ctx, proc, spec, ref, emit)
	if err != nil {
		if ref.resumes() && spec.Home == "" {
			return nil, &agentrun.FailureError{Reason: agentrun.FailureResumeRejected, Err: err}
		}
		return nil, err
	}
	if ref.Pending || spec.NativeRef == "" {
		emit(&agentrun.Event{Type: agentrun.EventSessionUpdated, NativeRef: ref.encode()})
	}
	return c, nil
}

func (a *Adapter) executable(ctx context.Context) (string, error) {
	a.mu.Lock()
	path := a.path
	a.mu.Unlock()
	if path != "" {
		return path, nil
	}
	rt, err := a.Probe(ctx)
	if err != nil {
		return "", fmt.Errorf("find claude: %w", err)
	}
	if !rt.Available {
		return "", fmt.Errorf("find claude: %w: %s", agentrun.ErrUnavailable, rt.Reason)
	}
	return rt.Path, nil
}

func (a *Adapter) openRef(spec *adapterkit.OpenSpec) (claudeRef, error) {
	if spec.Fork != nil {
		source, err := decodeClaudeRef(spec.Fork.Ref)
		if err != nil {
			return claudeRef{}, err
		}
		if source.Pending {
			return claudeRef{}, fmt.Errorf("%w: the source session has no completed turn", agentrun.ErrInvalid)
		}
		id, err := a.ids.New()
		if err != nil {
			return claudeRef{}, fmt.Errorf("generate claude session id: %w", err)
		}
		return claudeRef{Session: id.String(), Pending: true, ForkFrom: source.Session, ForkAt: spec.Fork.TurnRef}, nil
	}
	if spec.NativeRef != "" {
		return decodeClaudeRef(spec.NativeRef)
	}
	id, err := a.ids.New()
	if err != nil {
		return claudeRef{}, fmt.Errorf("generate claude session id: %w", err)
	}
	return claudeRef{Session: id.String(), Pending: true}, nil
}

// claudeRef is Claude's NativeRef. Pending means Claude has not written the session yet, so it
// is opened again with --session-id (and the fork source) instead of --resume.
type claudeRef struct {
	Session  string `json:"session"`
	Pending  bool   `json:"pending,omitempty"`
	ForkFrom string `json:"fork_from,omitempty"`
	ForkAt   string `json:"fork_at,omitempty"`
}

func (r claudeRef) resumes() bool { return !r.Pending || r.ForkFrom != "" }

func (r claudeRef) encode() string {
	data, err := json.Marshal(r)
	if err != nil {
		panic(fmt.Sprintf("encode claude ref: %v", err)) // unreachable: strings and a bool always encode
	}
	return string(data)
}

func decodeClaudeRef(ref string) (claudeRef, error) {
	var r claudeRef
	if err := json.Unmarshal([]byte(ref), &r); err != nil || r.Session == "" {
		return claudeRef{}, fmt.Errorf("%w: claude session reference %q", agentrun.ErrInvalid, ref)
	}
	return r, nil
}

func claudeBaseArgs() []string {
	return []string{
		"-p", "--input-format", "stream-json", "--output-format", "stream-json", "--verbose",
		"--include-partial-messages", "--permission-prompt-tool", "stdio",
	}
}

const snapshotFlag = "--system-prompt-snapshot"

func claudeArgs(spec *agentrun.Spec, ref claudeRef, snapshotOff bool) ([]string, error) {
	args := append(claudeBaseArgs(), "--allow-dangerously-skip-permissions")
	if snapshotOff {
		args = append(args, snapshotFlag, "off")
	}
	if spec.Model != "" && spec.Model != "default" {
		args = append(args, "--model", spec.Model)
	}
	if spec.ReasoningEffort != "" {
		args = append(args, "--effort", spec.ReasoningEffort)
	}
	if mode := claudeMode(spec.PermissionMode); mode != "" && spec.PermissionMode != agentrun.PermissionModeDefault {
		args = append(args, "--permission-mode", mode)
	}
	if spec.Instructions != "" {
		args = append(args, "--append-system-prompt", spec.Instructions)
	}
	if len(spec.MCPServers) > 0 {
		cfg, err := claudeMCPConfig(spec.MCPServers)
		if err != nil {
			return nil, err
		}
		args = append(args, "--mcp-config", cfg)
	}
	if spec.Home != "" || (spec.Launch != nil && spec.Launch.IsolateMCP) {
		args = append(args, "--strict-mcp-config")
	}
	args = appendClaudeLaunchArgs(args, spec)
	return appendClaudeRefArgs(args, ref), nil
}

func appendClaudeLaunchArgs(args []string, spec *agentrun.Spec) []string {
	launch := spec.Launch
	if launch == nil {
		return args
	}
	if spec.Home == "" && launch.DisableNativeMemory {
		args = append(args, "--settings", `{"autoMemoryEnabled":false}`)
	}
	for _, dir := range claudeAddDirs(launch) {
		args = append(args, "--add-dir", dir)
	}
	if len(launch.AllowedTools) > 0 {
		args = append(args, "--allowedTools", strings.Join(launch.AllowedTools, ","))
	}
	if disallowed := claudeDisallowedTools(launch); len(disallowed) > 0 {
		args = append(args, "--disallowedTools", strings.Join(disallowed, ","))
	}
	return append(args, launch.Args...)
}

func appendClaudeRefArgs(args []string, ref claudeRef) []string {
	switch {
	case ref.ForkFrom != "":
		args = append(args, "--resume", ref.ForkFrom, "--fork-session", "--session-id", ref.Session)
		if ref.ForkAt != "" {
			args = append(args, "--resume-session-at", ref.ForkAt)
		}
	case ref.Pending:
		args = append(args, "--session-id", ref.Session)
	default:
		args = append(args, "--resume", ref.Session)
	}
	return args
}

func claudeAddDirs(launch *agentrun.Launch) []string {
	seen := make(map[string]bool, len(launch.WritableDirs)+len(launch.ReadOnlyDirs))
	dirs := make([]string, 0, len(launch.WritableDirs)+len(launch.ReadOnlyDirs))
	for _, list := range [][]string{launch.WritableDirs, launch.ReadOnlyDirs} {
		for _, dir := range list {
			if dir == "" || seen[dir] {
				continue
			}
			seen[dir] = true
			dirs = append(dirs, dir)
		}
	}
	return dirs
}

func claudeDisallowedTools(launch *agentrun.Launch) []string {
	var tools []string
	if launch.DisableNativeSubagents {
		tools = append(tools, "Agent", "Task")
	}
	if launch.DisableNetwork {
		tools = append(tools, "WebFetch", "WebSearch")
	}
	return tools
}

func claudeMode(p agentrun.PermissionMode) string {
	switch p {
	case agentrun.PermissionModeAuto:
		return "auto"
	case agentrun.PermissionModeFullAccess:
		return "bypassPermissions"
	case agentrun.PermissionModeDefault:
		return "default"
	default:
		return "default" // rejected earlier by the manager's validation
	}
}

func claudeMCPConfig(servers []agentrun.MCPServer) (string, error) {
	entries := make(map[string]any, len(servers))
	for _, s := range servers {
		if s.NativeConfig != nil {
			entries[s.Name] = s.NativeConfig
			continue
		}
		if s.URL != "" {
			entries[s.Name] = map[string]any{"type": "http", "url": s.URL}
			continue
		}
		entries[s.Name] = map[string]any{"command": s.Command, "args": s.Args, "env": s.Env}
	}
	data, err := json.Marshal(map[string]any{"mcpServers": entries})
	if err != nil {
		return "", fmt.Errorf("encode claude mcp config: %w", err)
	}
	return string(data), nil
}

// claudeEnv removes the markers that make a nested Claude Code think it runs inside another
// session, and puts the adapterkit.Executable's directory first on PATH so an npm-installed CLI finds the
// node it was installed with.
func claudeEnv(path string) []string {
	base := os.Environ()
	env := make([]string, 0, len(base))
	for _, entry := range base {
		key, value, _ := strings.Cut(entry, "=")
		switch {
		case key == "CLAUDECODE", key == "CLAUDE_CODE_ENTRYPOINT", key == "CLAUDE_CODE_EXECPATH",
			key == "CLAUDE_CODE_SESSION_ID", key == "CLAUDE_CODE_SSE_PORT", strings.HasPrefix(key, "CLAUDECODE_"):
		case key == "PATH":
			env = append(env, "PATH="+filepath.Dir(path)+string(os.PathListSeparator)+value)
		default:
			env = append(env, entry)
		}
	}
	return env
}

type claudeModelInfo struct {
	Value            string   `json:"value"`
	DisplayName      string   `json:"displayName"`
	Description      string   `json:"description"`
	SupportsFastMode bool     `json:"supportsFastMode"`
	SupportsEffort   bool     `json:"supportsEffort"`
	EffortLevels     []string `json:"supportedEffortLevels"`
}

func claudeModels(init json.RawMessage) []agentrun.Model {
	var resp struct {
		Models []claudeModelInfo `json:"models"`
	}
	if err := json.Unmarshal(init, &resp); err != nil {
		return []agentrun.Model{}
	}
	models := make([]agentrun.Model, 0, len(resp.Models))
	for _, m := range resp.Models {
		model := agentrun.Model{ID: m.Value, Name: m.DisplayName, Description: m.Description, Default: m.Value == "default"}
		if m.SupportsFastMode {
			model.ServiceTiers = []agentrun.ServiceTier{{ID: "default", Name: "Default"}, {ID: "fast", Name: "Fast"}}
			model.DefaultServiceTier = "default"
		}
		if m.SupportsEffort {
			for _, level := range m.EffortLevels {
				model.ReasoningEfforts = append(model.ReasoningEfforts, agentrun.ReasoningEffort{ID: level})
			}
		}
		models = append(models, model)
	}
	return models
}
