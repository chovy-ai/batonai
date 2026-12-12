package codex

import (
	"slices"
	"testing"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun/agentrunimpl/adapter"
)

func TestCodexThreadLaunchMemoryAndDreaming(t *testing.T) {
	t.Parallel()
	spec := &adapter.OpenSpec{}
	spec.Provider = agentrun.ProviderCodex
	spec.PermissionMode = agentrun.PermissionModeAuto
	spec.Launch = &agentrun.Launch{
		WritableDirs:        []string{"/tmp/mem/repo", "/tmp/mem/repo"},
		DisableNativeMemory: true,
		DisableNetwork:      true,
	}
	params := map[string]any{}
	codexApplySettings(params, &spec.Spec)
	if err := applyThreadLaunch(params, spec); err != nil {
		t.Fatalf("applyThreadLaunch: %v", err)
	}
	if params["sandbox"] != "workspace-write" || params["approvalPolicy"] != "never" {
		t.Fatalf("unexpected dreaming sandbox params: %v", params)
	}
	cfg, ok := params["config"].(map[string]any)
	if !ok {
		t.Fatalf("expected config map in params: %v", params)
	}
	if cfg["features.memories"] != false {
		t.Fatalf("expected features.memories=false, got %v", cfg["features.memories"])
	}
	if cfg["sandbox_workspace_write.network_access"] != false {
		t.Fatalf("expected network_access=false, got %v", cfg["sandbox_workspace_write.network_access"])
	}
	roots, ok := cfg["sandbox_workspace_write.writable_roots"].([]string)
	if !ok || !slices.Equal(roots, []string{"/tmp/mem/repo"}) {
		t.Fatalf("writable_roots = %#v, want [/tmp/mem/repo]", cfg["sandbox_workspace_write.writable_roots"])
	}
}
