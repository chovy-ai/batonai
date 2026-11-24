package codex

import (
	"os"
	"path/filepath"
	"reflect"
	"strings"
	"testing"

	"github.com/pelletier/go-toml/v2"

	"github.com/chovy-ai/batonai/daemon/internal/platform/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/platform/agentrun/agentrunimpl/adapter"
)

func TestManagedConfigInheritsWhitelistAndKeepsSessionEnvOutOfTOML(t *testing.T) {
	t.Parallel()
	local := t.TempDir()
	original := `model = "local-model"
model_reasoning_effort = "high"
model_provider = "fixture"
chatgpt_base_url = "https://example.invalid"
cli_auth_credentials_store = "file"
notify = ["hook"]
[model_providers.fixture]
name = "Local fixture"
base_url = "https://example.invalid/v1"
[features]
memories = true
[mcp_servers.personal]
command = "ignored"
[projects."/work"]
trust_level = "trusted"
`
	if err := os.WriteFile(filepath.Join(local, codexConfigFile), []byte(original), 0o600); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(local, codexAuthFile), []byte("{}"), 0o600); err != nil {
		t.Fatal(err)
	}
	root, err := os.OpenRoot(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		if err := root.Close(); err != nil {
			t.Error(err)
		}
	})
	disabled := filepath.Join(local, "user", "SKILL.md")
	replaced := filepath.Join(local, "duplicate", "SKILL.md")
	launch := &agentrun.Launch{
		Env: map[string]string{"CUSTOM_KEY": "custom-fixture-value"},
		MCPServers: []agentrun.MCPServer{
			{Name: "fixture", Command: "/fixture", Args: []string{"--fixture"}, Env: map[string]string{"BATONAI_SESSION_ID": "session-fixture-value"}},
			{Name: "http", URL: "https://example.invalid/mcp"},
		},
		AllowedTools:          []string{"mcp__fixture__check"},
		DisabledRuntimeSkills: []string{"disabled"},
		Skills:                []agentrun.Skill{{Name: "replaced"}},
	}
	env, err := writeConfig(root, local, launch, []agentrun.RuntimeSkill{
		{Name: "disabled", Path: disabled}, {Name: "replaced", Path: replaced},
	})
	if err != nil {
		t.Fatal(err)
	}
	if !reflect.DeepEqual(env, map[string]string{"CUSTOM_KEY": "custom-fixture-value", "BATONAI_SESSION_ID": "session-fixture-value"}) {
		t.Fatalf("unexpected process environment: %v", env)
	}
	data, err := root.ReadFile(codexConfigFile)
	if err != nil {
		t.Fatal(err)
	}
	if strings.Contains(string(data), "fixture-value") {
		t.Fatal("session values were written to shared config")
	}
	checkManagedConfig(t, data, disabled, replaced)
	if err := linkAuth(root, local); err != nil {
		t.Fatal(err)
	}
	if target, err := root.Readlink(codexAuthFile); err != nil || target != filepath.Join(local, codexAuthFile) {
		t.Fatalf("auth link = %q, %v", target, err)
	}
}

func checkManagedConfig(t *testing.T, data []byte, disabled, replaced string) {
	t.Helper()
	var cfg struct {
		Model    string
		Features map[string]bool
		Servers  map[string]struct {
			Command string
			URL     string
			EnvVars []string `toml:"env_vars"`
			Tools   map[string]map[string]string
		} `toml:"mcp_servers"`
		Skills struct {
			Config []struct {
				Path    string
				Enabled bool
			}
		}
	}
	if err := toml.Unmarshal(data, &cfg); err != nil {
		t.Fatal(err)
	}
	if cfg.Model != "local-model" || cfg.Features["memories"] || len(cfg.Features) != 1 ||
		strings.Contains(string(data), "notify") || strings.Contains(string(data), "projects") ||
		!strings.Contains(string(data), "model_providers.fixture") {
		t.Fatalf("incorrect inherited configuration:\n%s", data)
	}
	fixture := cfg.Servers["fixture"]
	if len(cfg.Servers) != 2 || fixture.Command != "/fixture" || cfg.Servers["http"].URL == "" ||
		!reflect.DeepEqual(fixture.EnvVars, []string{"BATONAI_SESSION_ID"}) || fixture.Tools["check"]["approval_mode"] != "approve" {
		t.Fatalf("incorrect MCP config: %+v", cfg.Servers)
	}
	skills := cfg.Skills.Config
	if len(skills) != 2 || skills[0].Path != disabled || skills[1].Path != replaced || skills[0].Enabled || skills[1].Enabled {
		t.Fatalf("incorrect disabled skills: %+v", skills)
	}
}

func TestCodexBundledSkillsUseManagedPaths(t *testing.T) {
	t.Parallel()
	local, managed := t.TempDir(), t.TempDir()
	custom := agentrun.RuntimeSkill{Name: "custom", Path: filepath.Join(local, "skills", "custom", "SKILL.md")}
	builtin := agentrun.RuntimeSkill{Name: "builtin", Path: filepath.Join(local, "skills", ".system", "builtin", "SKILL.md")}
	linked, bundled := splitBundledSkills([]agentrun.RuntimeSkill{custom, builtin}, local, managed)
	if len(linked) != 1 || linked[0] != custom || len(bundled) != 1 ||
		bundled[0].Path != filepath.Join(managed, "skills", ".system", "builtin", "SKILL.md") {
		t.Fatalf("linked = %+v, bundled = %+v", linked, bundled)
	}
}

func TestSharedServerTakesLaunchMCPPerThread(t *testing.T) {
	t.Parallel()
	launch := &agentrun.Launch{
		DisableNativeSubagents: true,
		MCPServers: []agentrun.MCPServer{{
			Name: "batonai_delegation", Command: "/bin/batonai", Args: []string{"mcp", "delegation"},
			Env: map[string]string{"BATONAI_TOKEN": "t1"},
		}},
		AllowedTools: []string{"mcp__batonai_delegation__delegation_create"},
	}
	params := map[string]any{}
	if err := applyThreadLaunch(params, &adapter.OpenSpec{Launch: launch}); err != nil {
		t.Fatal(err)
	}
	want := map[string]any{
		"features.multi_agent": false, "features.multi_agent_v2": false,
		"mcp_servers.batonai_delegation": map[string]any{
			"command": "/bin/batonai", "args": []string{"mcp", "delegation"},
			"env":   map[string]string{"BATONAI_TOKEN": "t1"},
			"tools": map[string]any{"delegation_create": map[string]string{"approval_mode": "approve"}},
		},
	}
	if !reflect.DeepEqual(params["config"], want) {
		t.Fatalf("thread config = %#v, want %#v", params["config"], want)
	}

	disabled := map[string]any{"features.multi_agent": false, "features.multi_agent_v2": false}
	for _, spec := range []*adapter.OpenSpec{
		{Home: "/home", Launch: launch},
		{Launch: &agentrun.Launch{DisableNativeSubagents: true}},
	} {
		params := map[string]any{}
		if err := applyThreadLaunch(params, spec); err != nil {
			t.Fatal(err)
		}
		if !reflect.DeepEqual(params["config"], disabled) {
			t.Fatalf("thread config without per-thread MCP servers = %#v, want %#v", params["config"], disabled)
		}
	}
}
