package antigravity

import (
	"context"
	"errors"
	"fmt"
	"maps"
	"os"
	"path/filepath"
	"slices"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun/adapterkit"
	"github.com/chovy-ai/batonai/daemon/internal/infra/process"
)

// RuntimeSkills lists skills installed in ~/.gemini/skills and ~/.agents/skills.
func (a *Adapter) RuntimeSkills(ctx context.Context) ([]agentrun.RuntimeSkill, error) {
	local, user, err := a.localSkills(ctx)
	if err != nil {
		return nil, err
	}
	return append(local, user...), nil
}

func (a *Adapter) localSkills(ctx context.Context) ([]agentrun.RuntimeSkill, []agentrun.RuntimeSkill, error) {
	local, err := adapterkit.LocalDir(a.localHome, ".gemini")
	if err != nil {
		return nil, nil, fmt.Errorf("resolve antigravity home: %w", err)
	}
	user, err := adapterkit.LocalDir(a.localAgentsHome, ".agents")
	if err != nil {
		return nil, nil, fmt.Errorf("resolve system skills home: %w", err)
	}
	geminiSkills, err := adapterkit.ReadRuntimeSkills(ctx, filepath.Join(local, "skills"))
	if err != nil {
		return nil, nil, fmt.Errorf("read antigravity runtime skills: %w", err)
	}
	userSkills, err := adapterkit.ReadRuntimeSkills(ctx, filepath.Join(user, "skills"))
	if err != nil {
		return nil, nil, fmt.Errorf("read system runtime skills: %w", err)
	}
	return geminiSkills, userSkills, nil
}

func processSpecificLaunch(l *agentrun.Launch) bool {
	return l != nil && (len(l.Env)+len(l.Args)+len(l.Skills)+len(l.DisabledRuntimeSkills) > 0)
}

func (a *Adapter) openServer(ctx context.Context, spec *adapterkit.OpenSpec) (*acpServer, acpSessionResult, acpRef, error) {
	if spec.Home != "" {
		return a.managedServer(ctx, spec)
	}
	// Shared ACP server supports per-session mcpServers, instructions, and allowedTools.
	// Process-level launch overrides (env, args, skills) require an isolated home.
	if processSpecificLaunch(spec.Launch) {
		return nil, acpSessionResult{}, acpRef{}, fmt.Errorf("process-specific antigravity launch requires a home: %w", agentrun.ErrInvalid)
	}
	_, server, err := a.getServer(ctx)
	if err != nil {
		return nil, acpSessionResult{}, acpRef{}, err
	}
	res, ref, err := a.openSession(ctx, server, spec)
	return server, res, ref, err
}

func (a *Adapter) managedServer(ctx context.Context, spec *adapterkit.OpenSpec) (*acpServer, acpSessionResult, acpRef, error) {
	path, err := a.executable(ctx)
	if err != nil {
		return nil, acpSessionResult{}, acpRef{}, err
	}
	local, err := adapterkit.LocalDir(a.localHome, ".gemini")
	if err != nil {
		return nil, acpSessionResult{}, acpRef{}, fmt.Errorf("resolve antigravity home: %w", err)
	}
	args := append(serverArgs(), "--gemini-dir", spec.Home)
	proc := &process.Spec{Path: path, Dir: spec.Cwd, Args: args, Env: pathFirstEnv(path)}
	var server *acpServer
	var res acpSessionResult
	var ref acpRef
	err = a.homes.Start(spec.Home, local, func(root *os.Root, idle bool) error {
		return a.prepareLaunch(ctx, root, idle, proc, spec)
	}, func(release func()) error {
		var startErr error
		server, startErr = startACPServer(ctx, a.procs, a.clock, proc, a.logger, release, adapterkit.ProviderRedactor(proc.Env, spec.MCPServers))
		if startErr != nil {
			return startErr
		}
		res, ref, startErr = a.openManagedSession(ctx, server, spec)
		return startErr
	})
	if err != nil {
		return nil, acpSessionResult{}, acpRef{}, fmt.Errorf("open managed antigravity acp server: %w", err)
	}
	return server, res, ref, nil
}

func (a *Adapter) openManagedSession(ctx context.Context, server *acpServer, spec *adapterkit.OpenSpec) (acpSessionResult, acpRef, error) {
	if !a.trackServer(server) {
		return acpSessionResult{}, acpRef{}, errors.Join(agentrun.ErrUnavailable, server.stop(context.WithoutCancel(ctx)))
	}
	res, ref, err := a.openSession(ctx, server, spec)
	if err != nil {
		return acpSessionResult{}, acpRef{}, errors.Join(err, a.stopOwned(context.WithoutCancel(ctx), server))
	}
	return res, ref, nil
}

func (a *Adapter) prepareLaunch(ctx context.Context, root *os.Root, idle bool, proc *process.Spec, spec *adapterkit.OpenSpec) error {
	if spec.Launch == nil || !spec.Launch.IsolateMCP {
		if err := writeInheritedMCP(root, spec.Launch); err != nil {
			return err
		}
	}
	localSkills, _, err := a.localSkills(ctx)
	if err != nil {
		return err
	}
	if err := adapterkit.InstallSkills(root, spec.Launch, localSkills, idle); err != nil {
		return fmt.Errorf("install antigravity skills: %w", err)
	}
	if spec.Launch != nil {
		proc.Args = append(proc.Args, spec.Launch.Args...)
		if len(spec.Launch.Env) > 0 {
			proc.Env = adapterkit.MergeEnv(proc.Env, spec.Launch.Env)
		}
	}
	return nil
}

func (a *Adapter) trackServer(s *acpServer) bool {
	a.mu.Lock()
	defer a.mu.Unlock()
	if a.stopping {
		return false
	}
	if a.owned == nil {
		a.owned = make(map[*acpServer]struct{})
	}
	a.owned[s] = struct{}{}
	return true
}

func (a *Adapter) stopOwned(ctx context.Context, s *acpServer) error {
	if err := s.stop(ctx); err != nil {
		return fmt.Errorf("stop owned antigravity acp server: %w", err)
	}
	a.forgetOwned(s)
	return nil
}

func (a *Adapter) forgetOwned(s *acpServer) {
	a.mu.Lock()
	defer a.mu.Unlock()
	delete(a.owned, s)
}

func (a *Adapter) attachSession(ctx context.Context, s *acpServer, c *acpConn) error {
	if err := s.attach(c.acpSessionID, c); err != nil {
		if c.owned {
			return errors.Join(err, a.stopOwned(context.WithoutCancel(ctx), s))
		}
		return err
	}
	return nil
}

func acpAdditionalDirs(launch *agentrun.Launch) []string {
	if launch == nil {
		return nil
	}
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

// acpMCPServers converts BatonAI MCPServer specs to ACP's session/new & session/resume mcpServers list.
func acpMCPServers(servers []agentrun.MCPServer) []map[string]any {
	out := make([]map[string]any, 0, len(servers))
	for _, srv := range servers {
		if srv.NativeConfig != nil {
			continue
		}
		if srv.URL != "" {
			out = append(out, map[string]any{
				"type":    "http",
				"name":    srv.Name,
				"url":     srv.URL,
				"headers": []any{},
			})
			continue
		}
		env := make([]map[string]string, 0, len(srv.Env))
		for _, k := range slices.Sorted(maps.Keys(srv.Env)) {
			env = append(env, map[string]string{"name": k, "value": srv.Env[k]})
		}
		args := srv.Args
		if args == nil {
			args = []string{}
		}
		out = append(out, map[string]any{
			"name":    srv.Name,
			"command": srv.Command,
			"args":    args,
			"env":     env,
		})
	}
	return out
}
