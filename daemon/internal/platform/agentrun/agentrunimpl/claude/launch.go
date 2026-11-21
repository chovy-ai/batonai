package claude

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"

	"github.com/chovy-ai/batonai/daemon/internal/platform/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/platform/agentrun/agentrunimpl/adapter"
	"github.com/chovy-ai/batonai/daemon/internal/platform/process"
)

type launchHooks struct {
	release func()
	redact  adapter.Redactor
}

// RuntimeSkills lists skills installed under the local Claude configuration.
func (a *Adapter) RuntimeSkills(ctx context.Context) ([]agentrun.RuntimeSkill, error) {
	home, err := adapter.LocalDir(a.localHome, ".claude")
	if err != nil {
		return nil, fmt.Errorf("resolve claude home: %w", err)
	}
	skills, err := adapter.ReadRuntimeSkills(ctx, filepath.Join(home, "skills"))
	if err != nil {
		return nil, fmt.Errorf("list claude runtime skills: %w", err)
	}
	return skills, nil
}

func (a *Adapter) openProcess(ctx context.Context, proc *process.Spec, spec *adapter.OpenSpec, ref claudeRef, emit adapter.Emit) (*claudeConn, error) {
	var c *claudeConn
	start := func(release func()) error {
		var err error
		hooks := launchHooks{release: release, redact: adapter.ProviderRedactor(proc.Env, spec.MCPServers)}
		c, err = a.launch(ctx, proc, ref, emit, spec.OnExit, spec.Session, hooks)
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
		proc.Env = adapter.MergeEnv(proc.Env, custom)
		if err := start(nil); err != nil {
			return nil, err
		}
		return c, nil
	}
	local, err := adapter.LocalDir(a.localHome, ".claude")
	if err != nil {
		return nil, fmt.Errorf("resolve claude home: %w", err)
	}
	err = a.homes.Start(spec.Home, local, func(root *os.Root, idle bool) error {
		login, err := claudeLoginEnv(local)
		if err != nil {
			return err
		}
		proc.Env = adapter.MergeEnv(proc.Env, login, custom, map[string]string{"CLAUDE_CONFIG_DIR": spec.Home})
		skills, err := a.RuntimeSkills(ctx)
		if err != nil {
			return fmt.Errorf("scan claude skills: %w", err)
		}
		if err := adapter.InstallSkills(root, spec.Launch, skills, idle); err != nil {
			return fmt.Errorf("install claude skills: %w", err)
		}
		if err := adapter.WriteHomeFile(root, "settings.json", []byte("{\"autoMemoryEnabled\": false}\n")); err != nil {
			return fmt.Errorf("write managed claude settings: %w", err)
		}
		return nil
	}, start)
	if err != nil {
		return nil, fmt.Errorf("open managed claude process: %w", err)
	}
	return c, nil
}

func claudeLoginEnv(path string) (map[string]string, error) {
	data, err := adapter.ReadLocalFile(path, "settings.json")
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
