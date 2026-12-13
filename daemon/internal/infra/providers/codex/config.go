package codex

import (
	"errors"
	"fmt"
	"maps"
	"os"
	"path/filepath"
	"slices"
	"strings"

	"github.com/pelletier/go-toml/v2"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun/adapterkit"
)

const (
	codexConfigFile = "config.toml"
	codexAuthFile   = "auth.json"
)

func writeConfig(root *os.Root, local string, launch *agentrun.Launch, userSkills []agentrun.RuntimeSkill) (map[string]string, error) {
	cfg, err := inheritedConfig(local)
	if err != nil {
		return nil, err
	}
	cfg["features"] = map[string]bool{"memories": false}
	env, err := applyLaunch(cfg, launch, userSkills)
	if err != nil {
		return nil, err
	}
	data, err := toml.Marshal(cfg)
	if err != nil {
		return nil, fmt.Errorf("encode managed codex configuration: %w", err)
	}
	if err := adapterkit.WriteHomeFile(root, codexConfigFile, data); err != nil {
		return nil, fmt.Errorf("write managed codex configuration: %w", err)
	}
	return env, nil
}

func inheritedConfig(local string) (map[string]any, error) {
	cfg := make(map[string]any)
	data, err := adapterkit.ReadLocalFile(local, codexConfigFile)
	if errors.Is(err, os.ErrNotExist) {
		return cfg, nil
	}
	if err != nil {
		return nil, fmt.Errorf("read local codex configuration: %w", err)
	}
	var installed map[string]any
	if err := toml.Unmarshal(data, &installed); err != nil {
		return nil, fmt.Errorf("decode local codex configuration: %w", err)
	}
	for _, key := range []string{
		"model", "model_reasoning_effort", "model_reasoning_summary", "service_tier", "personality",
		"model_provider", "model_providers", "openai_base_url", "chatgpt_base_url",
		"forced_login_method", "cli_auth_credentials_store",
	} {
		if value, ok := installed[key]; ok {
			cfg[key] = value
		}
	}
	return cfg, nil
}

func applyLaunch(cfg map[string]any, launch *agentrun.Launch, userSkills []agentrun.RuntimeSkill) (map[string]string, error) {
	if launch == nil {
		return map[string]string{}, nil
	}
	env := make(map[string]string, len(launch.Env))
	maps.Copy(env, launch.Env)
	servers := make(map[string]any, len(launch.MCPServers))
	for _, server := range launch.MCPServers {
		config, err := mcpConfig(env, &server, launch.AllowedTools)
		if err != nil {
			return nil, err
		}
		servers[server.Name] = config
	}
	if len(servers) != 0 {
		cfg["mcp_servers"] = servers
	}
	var disabled []map[string]any
	for _, skill := range userSkills {
		if adapterkit.SkillExcluded(launch, skill.Name) {
			disabled = append(disabled, map[string]any{"path": skill.Path, "enabled": false})
		}
	}
	if len(disabled) != 0 {
		cfg["skills"] = map[string]any{"config": disabled}
	}
	if sw := codexSandboxWorkspaceWrite(launch); len(sw) != 0 {
		cfg["sandbox_workspace_write"] = sw
	}
	return env, nil
}

func codexSandboxWorkspaceWrite(launch *agentrun.Launch) map[string]any {
	if launch == nil {
		return nil
	}
	sw := make(map[string]any)
	if roots := dedupeCodexDirs(launch.WritableDirs); len(roots) != 0 {
		sw["writable_roots"] = roots
	}
	if launch.DisableNetwork {
		sw["network_access"] = false
	}
	return sw
}

func dedupeCodexDirs(dirs []string) []string {
	seen := make(map[string]bool, len(dirs))
	out := make([]string, 0, len(dirs))
	for _, dir := range dirs {
		if dir == "" || seen[dir] {
			continue
		}
		seen[dir] = true
		out = append(out, dir)
	}
	return out
}

func mcpConfig(env map[string]string, server *agentrun.MCPServer, allowed []string) (map[string]any, error) {
	if server.NativeConfig != nil {
		return maps.Clone(server.NativeConfig), nil
	}
	cfg := make(map[string]any)
	if server.URL != "" {
		cfg["url"] = server.URL
	} else {
		cfg["command"] = server.Command
		if len(server.Args) != 0 {
			cfg["args"] = server.Args
		}
		for _, key := range slices.Sorted(maps.Keys(server.Env)) {
			value := server.Env[key]
			if current, ok := env[key]; ok && current != value {
				return nil, fmt.Errorf("conflicting codex MCP environment variable %q: %w", key, agentrun.ErrInvalid)
			}
			env[key] = value
		}
		if len(server.Env) != 0 {
			cfg["env_vars"] = slices.Sorted(maps.Keys(server.Env))
		}
	}
	tools := make(map[string]any)
	for _, name := range allowed {
		if tool, ok := strings.CutPrefix(name, "mcp__"+server.Name+"__"); ok && tool != "" {
			tools[tool] = map[string]string{"approval_mode": "approve"}
		}
	}
	if len(tools) != 0 {
		cfg["tools"] = tools
	}
	return cfg, nil
}

func linkAuth(root *os.Root, local string) error {
	source := filepath.Join(local, codexAuthFile)
	current, err := root.Readlink(codexAuthFile)
	switch {
	case err == nil && current == source:
		return nil
	case err == nil:
		return errors.New("managed codex auth link points to another source")
	case !errors.Is(err, os.ErrNotExist):
		return fmt.Errorf("read managed codex auth link: %w", err)
	}
	// A local auth file can appear after login. An isolated HOME may also use
	// the configured API key without a local auth file.
	if _, err := os.Stat(source); errors.Is(err, os.ErrNotExist) {
		return nil
	} else if err != nil {
		return fmt.Errorf("check local codex auth file: %w", err)
	}
	if err := root.Symlink(source, codexAuthFile); err != nil {
		return fmt.Errorf("link local codex auth file: %w", err)
	}
	return nil
}

// applyThreadLaunch configures the thread's tools. Shared app-servers take MCP credentials per
// thread. App-servers with a managed home already load MCP servers from config.toml.
func applyThreadLaunch(params map[string]any, spec *adapterkit.OpenSpec) error {
	launch := spec.Launch
	if launch == nil {
		return nil
	}
	servers := launch.MCPServers
	if spec.Home != "" {
		servers = nil
	}
	writableRoots := dedupeCodexDirs(launch.WritableDirs)
	if !launch.DisableNativeSubagents && !launch.DisableNativeMemory && !launch.DisableNetwork && len(writableRoots) == 0 && len(servers) == 0 {
		return nil
	}
	config := make(map[string]any)
	if launch.DisableNativeSubagents {
		config["features.multi_agent"] = false
		config["features.multi_agent_v2"] = false
	}
	if launch.DisableNativeMemory {
		config["features.memories"] = false
	}
	if len(writableRoots) > 0 {
		config["sandbox_workspace_write.writable_roots"] = writableRoots
	}
	if launch.DisableNetwork {
		config["sandbox_workspace_write.network_access"] = false
	}
	for i := range servers {
		server := &servers[i]
		cfg, err := mcpConfig(map[string]string{}, server, launch.AllowedTools)
		if err != nil {
			return err
		}
		if len(server.Env) != 0 {
			delete(cfg, "env_vars")
			cfg["env"] = maps.Clone(server.Env)
		}
		config["mcp_servers."+server.Name] = cfg
	}
	params["config"] = config
	return nil
}
