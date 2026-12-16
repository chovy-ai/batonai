package runtimeimpl

import (
	"os"
	"path/filepath"
	"testing"
)

func TestOwnDirRefusesSymlink(t *testing.T) {
	t.Parallel()
	dir := t.TempDir()
	target := filepath.Join(dir, "target")
	if err := os.WriteFile(target, []byte("x"), 0o600); err != nil {
		t.Fatalf("write target: %v", err)
	}
	link := filepath.Join(dir, "home")
	if err := os.Symlink(target, link); err != nil {
		t.Fatalf("symlink: %v", err)
	}
	if err := ownDir(link, os.Getuid(), os.Getgid(), 0o750); err == nil {
		t.Fatal("ownDir on a symlink: want error")
	}

	plain := filepath.Join(dir, "plain")
	if err := ownDir(plain, os.Getuid(), os.Getgid(), 0o750); err != nil {
		t.Fatalf("ownDir on a new directory: %v", err)
	}
}
