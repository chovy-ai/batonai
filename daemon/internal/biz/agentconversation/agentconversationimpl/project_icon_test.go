package agentconversationimpl

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestProbeProjectIconFindsRootSVG(t *testing.T) {
	t.Parallel()
	dir := t.TempDir()
	svg := `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><rect width="16" height="16"/></svg>`
	if err := os.MkdirAll(filepath.Join(dir, "public"), 0o750); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(dir, "public", "favicon.svg"), []byte(svg), 0o600); err != nil {
		t.Fatal(err)
	}
	got := probeProjectIcon(dir)
	if !strings.HasPrefix(got, "data:image/svg+xml;base64,") {
		t.Fatalf("expected svg data URL, got %q", got)
	}
}

func TestProbeProjectIconFindsWorkspaceAppPNG(t *testing.T) {
	t.Parallel()
	dir := t.TempDir()
	appPublic := filepath.Join(dir, "apps", "web", "public")
	if err := os.MkdirAll(appPublic, 0o750); err != nil {
		t.Fatal(err)
	}
	pngBytes := append([]byte(pngMagic), 0, 0, 0, 0)
	if err := os.WriteFile(filepath.Join(appPublic, "favicon.png"), pngBytes, 0o600); err != nil {
		t.Fatal(err)
	}
	got := probeProjectIcon(dir)
	if !strings.HasPrefix(got, "data:image/png;base64,") {
		t.Fatalf("expected png data URL, got %q", got)
	}
}

func TestProbeProjectIconRejectsScriptSVGAndSymlinkEscape(t *testing.T) {
	t.Parallel()
	dir := t.TempDir()
	outside := t.TempDir()
	if err := os.WriteFile(filepath.Join(dir, "icon.svg"), []byte(`<svg><script>alert(1)</script></svg>`), 0o600); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(outside, "secret.svg"), []byte(`<svg></svg>`), 0o600); err != nil {
		t.Fatal(err)
	}
	if err := os.Symlink(filepath.Join(outside, "secret.svg"), filepath.Join(dir, "favicon.svg")); err != nil {
		t.Fatal(err)
	}
	if got := probeProjectIcon(dir); got != "" {
		t.Fatalf("expected empty result for unsafe svg/symlink, got %q", got)
	}
}
