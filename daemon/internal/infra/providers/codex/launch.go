package codex

import (
	"context"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun/adapterkit"
	"github.com/chovy-ai/batonai/daemon/internal/infra/process"
)

// RuntimeSkills lists skills installed for Codex and in the system user skill directory.
func (a *Adapter) RuntimeSkills(ctx context.Context) ([]agentrun.RuntimeSkill, error) {
	local, user, err := a.localSkills(ctx)
	if err != nil {
		return nil, err
	}
	return append(local, user...), nil
}

func (a *Adapter) localSkills(ctx context.Context) ([]agentrun.RuntimeSkill, []agentrun.RuntimeSkill, error) {
	local, err := adapterkit.LocalDir(a.localHome, ".codex")
	if err != nil {
		return nil, nil, fmt.Errorf("resolve codex home: %w", err)
	}
	user, err := adapterkit.LocalDir(a.localAgentsHome, ".agents")
	if err != nil {
		return nil, nil, fmt.Errorf("resolve system skills home: %w", err)
	}
	codexSkills, err := adapterkit.ReadRuntimeSkills(ctx, filepath.Join(local, "skills"))
	if err != nil {
		return nil, nil, fmt.Errorf("read codex runtime skills: %w", err)
	}
	userSkills, err := adapterkit.ReadRuntimeSkills(ctx, filepath.Join(user, "skills"))
	if err != nil {
		return nil, nil, fmt.Errorf("read system runtime skills: %w", err)
	}
	return codexSkills, userSkills, nil
}

func (a *Adapter) managedServer(ctx context.Context, spec *adapterkit.OpenSpec) (*codexServer, codexRef, error) {
	path, err := a.executable(ctx)
	if err != nil {
		return nil, codexRef{}, err
	}
	local, err := adapterkit.LocalDir(a.localHome, ".codex")
	if err != nil {
		return nil, codexRef{}, fmt.Errorf("resolve codex home: %w", err)
	}
	proc := &process.Spec{Path: path, Dir: spec.Cwd, Args: serverArgs(), Env: pathFirstEnv(path)}
	var server *codexServer
	var ref codexRef
	err = a.homes.Start(spec.Home, local, func(root *os.Root, idle bool) error {
		return a.prepareLaunch(ctx, root, local, idle, proc, spec)
	}, func(release func()) error {
		var err error
		server, err = startCodexServer(ctx, a.procs, a.clock, proc, a.logger, release, adapterkit.ProviderRedactor(proc.Env, spec.MCPServers))
		if err != nil {
			return err
		}
		ref, err = a.openManagedThread(ctx, server, spec)
		return err
	})
	if err != nil {
		return nil, codexRef{}, fmt.Errorf("open managed codex app-server: %w", err)
	}
	return server, ref, nil
}

func (a *Adapter) openManagedThread(ctx context.Context, server *codexServer, spec *adapterkit.OpenSpec) (codexRef, error) {
	if !a.trackServer(server) {
		return codexRef{}, errors.Join(agentrun.ErrUnavailable, server.stop(context.WithoutCancel(ctx)))
	}
	ref, err := a.open(ctx, server, spec)
	if err != nil {
		return codexRef{}, errors.Join(err, a.stopOwned(context.WithoutCancel(ctx), server))
	}
	return ref, nil
}

func (a *Adapter) prepareLaunch(ctx context.Context, root *os.Root, local string, idle bool, proc *process.Spec, spec *adapterkit.OpenSpec) error {
	localSkills, userSkills, err := a.localSkills(ctx)
	if err != nil {
		return err
	}
	// Codex installs its bundled skills in every HOME; disable those copies by path.
	localSkills, bundled := splitBundledSkills(localSkills, local, root.Name())
	custom, err := writeConfig(root, local, spec.Launch, append(userSkills, bundled...))
	if err != nil {
		return err
	}
	if err := adapterkit.InstallSkills(root, spec.Launch, localSkills, idle); err != nil {
		return fmt.Errorf("install codex skills: %w", err)
	}
	if err := linkAuth(root, local); err != nil {
		return err
	}
	if spec.Launch != nil {
		proc.Args = append(proc.Args, spec.Launch.Args...)
	}
	proc.Env = adapterkit.MergeEnv(proc.Env, custom, map[string]string{"CODEX_HOME": spec.Home})
	return nil
}

func splitBundledSkills(skills []agentrun.RuntimeSkill, local, home string) (linked, bundled []agentrun.RuntimeSkill) {
	base := filepath.Join("skills", ".system")
	prefix := filepath.Join(local, base) + string(os.PathSeparator)
	for _, skill := range skills {
		if path, ok := strings.CutPrefix(skill.Path, prefix); ok {
			skill.Path = filepath.Join(home, base, path)
			bundled = append(bundled, skill)
		} else {
			linked = append(linked, skill)
		}
	}
	return linked, bundled
}

func (a *Adapter) trackServer(s *codexServer) bool {
	a.mu.Lock()
	defer a.mu.Unlock()
	if a.stopping {
		return false
	}
	if a.owned == nil {
		a.owned = make(map[*codexServer]struct{})
	}
	a.owned[s] = struct{}{}
	return true
}

func (a *Adapter) stopOwned(ctx context.Context, s *codexServer) error {
	if err := s.stop(ctx); err != nil {
		return fmt.Errorf("stop owned codex app-server: %w", err)
	}
	a.forgetOwned(s)
	return nil
}

func (a *Adapter) forgetOwned(s *codexServer) {
	a.mu.Lock()
	defer a.mu.Unlock()
	delete(a.owned, s)
}

func (a *Adapter) openServer(ctx context.Context, spec *adapterkit.OpenSpec) (*codexServer, codexRef, error) {
	if spec.Home != "" {
		return a.managedServer(ctx, spec)
	}
	// The shared app-server takes MCP servers per thread (thread/start, resume and fork config);
	// everything else in a launch changes the process and needs its own home.
	if l := spec.Launch; l != nil && (len(l.Env)+len(l.Args)+len(l.Skills)+len(l.DisabledRuntimeSkills) > 0) {
		return nil, codexRef{}, fmt.Errorf("process-specific codex launch requires a home: %w", agentrun.ErrInvalid)
	}
	_, server, err := a.getServer(ctx)
	if err != nil {
		return nil, codexRef{}, err
	}
	ref, err := a.open(ctx, server, spec)
	return server, ref, err
}

func (a *Adapter) attachThread(ctx context.Context, s *codexServer, c *codexConn) error {
	if err := s.attach(c.thread, c); err != nil {
		if c.owned {
			return errors.Join(err, a.stopOwned(context.WithoutCancel(ctx), s))
		}
		return err
	}
	return nil
}
