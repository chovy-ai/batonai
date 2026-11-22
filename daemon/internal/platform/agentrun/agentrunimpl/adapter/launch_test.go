package adapter

import (
	"errors"
	"reflect"
	"testing"

	"github.com/chovy-ai/batonai/daemon/internal/platform/agentrun"
)

func TestValidateLaunchProtectsProviderOwnedInputs(t *testing.T) {
	t.Parallel()
	for _, tc := range []struct {
		name     string
		provider agentrun.Provider
		args     []string
		env      map[string]string
	}{
		{name: "claude resume", provider: agentrun.ProviderClaude, args: []string{"--resume=ref"}},
		{name: "claude prompt", provider: agentrun.ProviderClaude, args: []string{"--append-system-prompt", "custom"}},
		{name: "claude snapshot", provider: agentrun.ProviderClaude, args: []string{"--system-prompt-snapshot=on"}},
		{name: "claude home", provider: agentrun.ProviderClaude, env: map[string]string{"CLAUDE_CONFIG_DIR": "custom"}},
		{name: "codex transport", provider: agentrun.ProviderCodex, args: []string{"--listen", "stdio://"}},
		{name: "codex config", provider: agentrun.ProviderCodex, args: []string{"-c", "mcp_servers.one.command='custom'"}},
		{name: "codex memories", provider: agentrun.ProviderCodex, args: []string{"--enable=memories"}},
		{name: "daemon variables", provider: agentrun.ProviderCodex, env: map[string]string{"BATONAI_HOME": "custom"}},
	} {
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()
			if err := ValidateLaunch(tc.provider, &agentrun.Launch{Args: tc.args, Env: tc.env}); !errors.Is(err, agentrun.ErrInvalid) {
				t.Fatalf("validate launch = %v", err)
			}
		})
	}
	valid := &agentrun.Launch{
		Args:       []string{"-c", "model='example'"},
		Env:        map[string]string{"OPENAI_API_KEY": "fixture"},
		MCPServers: []agentrun.MCPServer{{Name: "example", Env: map[string]string{"BATONAI_SESSION_ID": "fixture"}}},
	}
	if err := ValidateLaunch(agentrun.ProviderCodex, valid); err != nil {
		t.Fatal(err)
	}
}

func TestMergeEnvLetsLaunchOverrideLoginAndDaemon(t *testing.T) {
	t.Parallel()
	got := MergeEnv([]string{"API_KEY=daemon", "PATH=path", "BASE_URL=daemon"},
		map[string]string{"API_KEY": "login", "BASE_URL": "login"},
		map[string]string{"API_KEY": "launch"})
	want := []string{"API_KEY=launch", "PATH=path", "BASE_URL=login"}
	if !reflect.DeepEqual(got, want) {
		t.Fatalf("merged environment = %v", got)
	}
}
