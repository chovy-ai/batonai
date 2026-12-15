package home

import (
	"errors"
	"os"
	"path/filepath"
	"testing"
)

func TestResolveRoots(t *testing.T) {
	t.Parallel()
	user := func() (string, error) { return "/Users/fixture", nil }
	cwd, err := os.Getwd()
	if err != nil {
		t.Fatal(err)
	}
	for _, tc := range []struct{ override, channel, want string }{
		{"", "release", "/Users/fixture/.baton"},
		{"", "dev", "/Users/fixture/.baton-dev"},
		{"", "", "/Users/fixture/.baton-dev"},
		{"/tmp/explicit", "release", "/tmp/explicit"},
		{"relative home", "release", filepath.Join(cwd, "relative home")},
	} {
		got, err := resolve(tc.override, tc.channel, user)
		if err != nil || got.Root != tc.want {
			t.Errorf("resolve(%q, %q) = %q, %v; want %q", tc.override, tc.channel, got.Root, err, tc.want)
		}
	}
}

func TestLockCreatesPrivateTreeForUnusualPaths(t *testing.T) {
	t.Parallel()
	for _, name := range []string{"with space", "数据 目录"} {
		paths := Paths{Root: filepath.Join(t.TempDir(), name)}
		release, err := paths.Lock()
		if err != nil {
			t.Fatal(err)
		}
		for _, dir := range []string{paths.Root, paths.Data(), paths.TLS(), paths.Logs(), paths.Run()} {
			info, err := os.Stat(dir)
			if err != nil || !info.IsDir() || info.Mode().Perm() != 0o700 {
				t.Errorf("%s: %v %v", dir, info, err)
			}
		}
		if _, err := paths.Lock(); !errors.Is(err, ErrLocked) {
			t.Errorf("second lock: %v", err)
		}
		if err := release(); err != nil {
			t.Fatal(err)
		}
	}
}

func TestEnsureRuntimeCreatesRuntimeTreeWithoutLock(t *testing.T) {
	t.Parallel()
	paths := Paths{Root: filepath.Join(t.TempDir(), "executor")}
	if err := paths.EnsureRuntime(); err != nil {
		t.Fatal(err)
	}
	for _, dir := range []string{paths.Root, paths.TLS(), paths.Logs(), paths.Run()} {
		info, err := os.Stat(dir)
		if err != nil || !info.IsDir() || info.Mode().Perm() != 0o700 {
			t.Errorf("%s: %v %v", dir, info, err)
		}
	}
	if _, err := os.Stat(paths.Data()); !os.IsNotExist(err) {
		t.Errorf("data dir should not be created by EnsureRuntime: %v", err)
	}
}

func TestLockRejectsFileHome(t *testing.T) {
	t.Parallel()
	file := filepath.Join(t.TempDir(), "file")
	if err := os.WriteFile(file, nil, 0o600); err != nil {
		t.Fatal(err)
	}
	if _, err := (Paths{Root: file}).Lock(); err == nil {
		t.Fatal("file accepted as daemon home")
	}
}
