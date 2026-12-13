package claude

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun/adapterkit"
	"github.com/chovy-ai/batonai/daemon/internal/infra/process"
)

type launchHooks struct {
	release func()
	redact  adapterkit.Redactor
}

// RuntimeSkills lists skills installed under the local Claude configuration.
func (a *Adapter) RuntimeSkills(ctx context.Context) ([]agentrun.RuntimeSkill, error) {
	home, err := adapterkit.LocalDir(a.localHome, ".claude")
	if err != nil {
		return nil, fmt.Errorf("resolve claude home: %w", err)
	}
	skills, err := adapterkit.ReadRuntimeSkills(ctx, filepath.Join(home, "skills"))
	if err != nil {
		return nil, fmt.Errorf("list claude runtime skills: %w", err)
	}
	return skills, nil
}

func (a *Adapter) openProcess(ctx context.Context, proc *process.Spec, spec *adapterkit.OpenSpec, ref claudeRef, emit adapterkit.Emit) (*claudeConn, error) {
	var c *claudeConn
	start := func(release func()) error {
		var err error
		c, err = a.launchSession(ctx, proc, spec, ref, emit, release)
		return err
	}
	var custom map[string]string
	if spec.Launch != nil {
		custom = spec.Launch.Env
	}
	if spec.Home == "" {
		if l := spec.Launch; l != nil && len(l.Skills)+len(l.DisabledRuntimeSkills) != 0 {
			return nil, fmt.Errorf("claude skill configuration requires a home: %w", agentrun.ErrInvalid)
		}
		proc.Env = adapterkit.MergeEnv(proc.Env, custom)
		if err := start(nil); err != nil {
			return nil, err
		}
		return c, nil
	}
	local, err := adapterkit.LocalDir(a.localHome, ".claude")
	if err != nil {
		return nil, fmt.Errorf("resolve claude home: %w", err)
	}
	err = a.homes.Start(spec.Home, local, func(root *os.Root, idle bool) error {
		login, err := claudeLoginEnv(local)
		if err != nil {
			return err
		}
		proc.Env = adapterkit.MergeEnv(proc.Env, login, custom, map[string]string{"CLAUDE_CONFIG_DIR": spec.Home})
		skills, err := a.RuntimeSkills(ctx)
		if err != nil {
			return fmt.Errorf("scan claude skills: %w", err)
		}
		if err := adapterkit.InstallSkills(root, spec.Launch, skills, idle); err != nil {
			return fmt.Errorf("install claude skills: %w", err)
		}
		if err := adapterkit.WriteHomeFile(root, "settings.json", []byte("{\"autoMemoryEnabled\": false}\n")); err != nil {
			return fmt.Errorf("write managed claude settings: %w", err)
		}
		return nil
	}, start)
	if err != nil {
		return nil, fmt.Errorf("open managed claude process: %w", err)
	}
	return c, nil
}

func (a *Adapter) launchSession(ctx context.Context, proc *process.Spec, spec *adapterkit.OpenSpec, ref claudeRef, emit adapterkit.Emit, release func()) (*claudeConn, error) {
	args, err := a.sessionArgs(ctx, proc, &spec.Spec, ref)
	if err != nil {
		if release != nil {
			release()
		}
		return nil, err
	}
	proc.Args = args
	hooks := launchHooks{release: release, redact: adapterkit.ProviderRedactor(proc.Env, spec.MCPServers)}
	return a.launch(ctx, proc, ref, emit, spec.OnExit, spec.Session, hooks)
}

func (a *Adapter) sessionArgs(ctx context.Context, proc *process.Spec, spec *agentrun.Spec, ref claudeRef) ([]string, error) {
	snapshotOff := false
	if spec.Home != "" || spec.Launch != nil {
		var err error
		snapshotOff, err = a.supportsSnapshotOff(ctx, proc)
		if err != nil {
			return nil, err
		}
	}
	return claudeArgs(spec, ref, snapshotOff)
}

// supportsSnapshotOff caches a successful help probe for the resolved executable.
func (a *Adapter) supportsSnapshotOff(ctx context.Context, proc *process.Spec) (bool, error) {
	a.snapshotMu.Lock()
	defer a.snapshotMu.Unlock()
	if a.snapshotPath == proc.Path {
		return a.snapshotOff, nil
	}
	help := &process.Spec{Path: proc.Path, Dir: proc.Dir, Env: proc.Env, Args: []string{"--help"}}
	out, err := adapterkit.RunOnce(ctx, a.procs, a.clock, help, 10*time.Second)
	if err != nil {
		return false, fmt.Errorf("check claude system prompt snapshot support: %w", err)
	}
	if out.Status.Code != 0 || out.Status.Signal != 0 {
		return false, fmt.Errorf("check claude system prompt snapshot support: exit code %d signal %d", out.Status.Code, out.Status.Signal)
	}
	a.snapshotPath = proc.Path
	a.snapshotOff = strings.Contains(out.Stdout, snapshotFlag+" ")
	if !a.snapshotOff {
		a.logger.WarnContext(ctx, "claude system prompt snapshots remain enabled: CLI help does not list the snapshot flag", "path", proc.Path)
	}
	return a.snapshotOff, nil
}

func claudeLoginEnv(path string) (map[string]string, error) {
	data, err := adapterkit.ReadLocalFile(path, "settings.json")
	if errors.Is(err, os.ErrNotExist) {
		return map[string]string{}, nil
	}
	if err != nil {
		return nil, fmt.Errorf("read local claude settings: %w", err)
	}
	var settings struct {
		Env map[string]string `json:"env"`
	}
	if err := json.Unmarshal(data, &settings); err != nil {
		return nil, fmt.Errorf("decode local claude settings: %w", err)
	}
	login := make(map[string]string)
	for name, value := range settings.Env {
		if strings.HasPrefix(name, "ANTHROPIC_") || strings.HasPrefix(name, "CLAUDE_CODE_USE_") ||
			name == "HTTP_PROXY" || name == "HTTPS_PROXY" || name == "NO_PROXY" {
			login[name] = value
		}
	}
	return login, nil
}
