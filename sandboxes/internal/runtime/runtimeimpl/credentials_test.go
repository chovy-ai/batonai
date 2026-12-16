package runtimeimpl_test

import (
	"os"
	"path/filepath"
	"testing"

	"github.com/chovy-ai/batonai/sandboxes/internal/runtime/runtimeimpl"
)

func TestEnsureCredentialsWritesOnceAndFileWins(t *testing.T) {
	t.Parallel()
	home := t.TempDir()
	if err := runtimeimpl.PrepareHome(home, nil); err != nil {
		t.Fatalf("PrepareHome: %v", err)
	}

	if _, _, err := runtimeimpl.EnsureCredentials(home, "", "key"); err == nil {
		t.Fatal("first start without a token: want error")
	}

	creds, ignored, err := runtimeimpl.EnsureCredentials(home, "tok-1", "key-1")
	if err != nil || ignored || creds.SandboxToken != "tok-1" || creds.ControlKey != "key-1" {
		t.Fatalf("first EnsureCredentials = %+v, %v, %v", creds, ignored, err)
	}
	info, err := os.Stat(filepath.Join(home, "sandbox", "credentials"))
	if err != nil {
		t.Fatalf("stat credentials: %v", err)
	}
	if info.Mode().Perm() != 0o400 {
		t.Fatalf("credentials mode = %v, want 0400", info.Mode().Perm())
	}

	creds, ignored, err = runtimeimpl.EnsureCredentials(home, "", "")
	if err != nil || ignored || creds.SandboxToken != "tok-1" || creds.ControlKey != "key-1" {
		t.Fatalf("restart without env = %+v, %v, %v", creds, ignored, err)
	}

	creds, ignored, err = runtimeimpl.EnsureCredentials(home, "tok-2", "key-1")
	if err != nil || !ignored || creds.SandboxToken != "tok-1" {
		t.Fatalf("restart with other env = %+v, %v, %v; want file values and ignored", creds, ignored, err)
	}
}

func TestPrepareHomeWithoutOwnerCreatesLayout(t *testing.T) {
	t.Parallel()
	home := filepath.Join(t.TempDir(), "batonai")
	if err := runtimeimpl.PrepareHome(home, nil); err != nil {
		t.Fatalf("PrepareHome: %v", err)
	}
	for _, sub := range []string{"sandbox", "daemon", "home", "workspaces"} {
		if info, err := os.Stat(filepath.Join(home, sub)); err != nil || !info.IsDir() {
			t.Fatalf("%s: %v", sub, err)
		}
	}
}

func TestPrepareHomeWithOwnerRequiresRoot(t *testing.T) {
	t.Parallel()
	if os.Geteuid() == 0 {
		t.Skip("running as root")
	}
	owner := &runtimeimpl.Owner{Name: "node", UID: 1000, GID: 1000}
	if err := runtimeimpl.PrepareHome(t.TempDir(), owner); err == nil {
		t.Fatal("PrepareHome with owner as non-root: want error")
	}
}
