package templatecfg

import (
	"os"
	"path/filepath"
	"testing"

	"github.com/chovy-ai/batonai/server/internal/core/modules/sandbox/contract"
)

func TestLoadRepoSandboxesCatalog(t *testing.T) {
	t.Parallel()
	// Locate deploy/sandboxes from server/internal/core/modules/sandbox/internal/data/templatecfg.
	repoSandboxes := filepath.Join("..", "..", "..", "..", "..", "..", "..", "..", "deploy", "sandboxes")
	templates, err := Load(LoadOptions{Dir: repoSandboxes})
	if err != nil {
		t.Fatalf("Load repo deploy/sandboxes: %v", err)
	}
	if len(templates) == 0 {
		t.Fatal("expected at least 1 template in deploy/sandboxes")
	}
	if templates[0].ID != "agent" || !templates[0].IsDefault || templates[0].VendorTemplateName != "batonai-agent" {
		t.Fatalf("expected default template first to be agent/batonai-agent, got %+v", templates[0])
	}
	for _, tpl := range templates {
		if tpl.Kind != contract.KindAgent || tpl.Vendor != contract.VendorAgent37 {
			t.Fatalf("unexpected kind/vendor on %+v", tpl)
		}
	}
}

func TestLoadDefaultOverridesAndJSON(t *testing.T) {
	t.Parallel()
	rawJSON := `[
		{"id":"agent","display_name":"Base","vendor_template_name":"batonai-agent","is_default":true,"tags":["node"]},
		{"id":"agent-go","display_name":"Go","vendor_template_name":"batonai-agent-go","instance_type":"vm","tags":["go"]}
	]`
	templates, err := Load(LoadOptions{
		TemplatesJSON:   rawJSON,
		DefaultTemplate: "agent-go",
	})
	if err != nil {
		t.Fatalf("Load JSON with default override: %v", err)
	}
	if len(templates) != 2 || templates[0].ID != "agent-go" || !templates[0].IsDefault || templates[0].InstanceType != "vm" {
		t.Fatalf("unexpected overridden catalog: %+v", templates)
	}
	if templates[1].IsDefault {
		t.Fatalf("previous default must be cleared: %+v", templates[1])
	}

	if _, err := Load(LoadOptions{TemplatesJSON: rawJSON, DefaultTemplate: "does-not-exist"}); err == nil {
		t.Fatal("expected error for unknown explicit DefaultTemplate")
	}

	// Legacy AGENT37_TEMPLATE_NAME pointing to a staging template keeps catalog intact and updates default vendor name.
	legacy, err := Load(LoadOptions{
		TemplatesJSON:         rawJSON,
		LegacyAgent37Template: "batonai-agent-staging",
	})
	if err != nil {
		t.Fatalf("Load with legacy template name: %v", err)
	}
	if legacy[0].ID != "agent" || legacy[0].VendorTemplateName != "batonai-agent-staging" {
		t.Fatalf("unexpected legacy override result: %+v", legacy[0])
	}
}

func TestLoadDirRejectsIDMismatch(t *testing.T) {
	t.Parallel()
	dir := t.TempDir()
	sub := filepath.Join(dir, "agent-rust")
	if err := os.MkdirAll(sub, 0o750); err != nil {
		t.Fatalf("mkdir: %v", err)
	}
	manifest := "id: wrong-id\ndisplay_name: Rust\nkind: agent\nis_default: true\nagent37:\n  template_name: batonai-agent-rust\n"
	if err := os.WriteFile(filepath.Join(sub, "template.yaml"), []byte(manifest), 0o600); err != nil {
		t.Fatalf("write manifest: %v", err)
	}
	if _, err := Load(LoadOptions{Dir: dir}); err == nil {
		t.Fatal("expected error when id != directory name")
	}
}
