// Package home resolves daemon paths and locks each local data root independently.
package home

import (
	"errors"
	"fmt"
	"os"
	"path/filepath"

	"github.com/gofrs/flock"
)

// ErrLocked reports that another daemon already holds the live data directory lock.
var ErrLocked = errors.New("daemon home is in use")

// Paths identifies one daemon's private directory tree.
type Paths struct{ Root string }

// Resolve chooses an absolute root from an explicit override or the build channel: ~/.baton for
// release builds and ~/.baton-dev otherwise (decision D22).
func Resolve(override, channel string) (Paths, error) {
	return resolve(override, channel, os.UserHomeDir)
}

func resolve(override, channel string, userHomeDir func() (string, error)) (Paths, error) {
	if override != "" {
		path, err := filepath.Abs(override)
		if err != nil {
			return Paths{}, fmt.Errorf("resolve daemon home: %w", err)
		}
		return Paths{Root: path}, nil
	}
	userHome, err := userHomeDir()
	if err != nil {
		return Paths{}, fmt.Errorf("find user home: %w", err)
	}
	name := ".baton-dev"
	if channel == "release" {
		name = ".baton"
	}
	return Paths{Root: filepath.Join(userHome, name)}, nil
}

// Data returns the directory for SQLite files, backup files, and attachments.
func (p Paths) Data() string { return filepath.Join(p.Root, "data") }

// DefaultWorkspace creates the private directory new local conversations use by default.
func (p Paths) DefaultWorkspace() (string, error) {
	path := filepath.Join(p.Root, "workspace")
	if err := ensurePrivate(path); err != nil {
		return "", fmt.Errorf("prepare default workspace: %w", err)
	}
	return path, nil
}

// TLS returns the certificate directory.
func (p Paths) TLS() string { return filepath.Join(p.Root, "tls") }

// Logs returns the structured log directory.
func (p Paths) Logs() string { return filepath.Join(p.Root, "logs") }

// Run returns the private runtime directory.
func (p Paths) Run() string { return filepath.Join(p.Root, "run") }

// Worktrees returns the directory storing per-issue git worktrees.
func (p Paths) Worktrees() string { return filepath.Join(p.Root, "worktrees") }

// IssueWorkspaces returns the directory storing isolated workspaces for issues without a repository.
func (p Paths) IssueWorkspaces() string { return filepath.Join(p.Root, "workspaces", "issues") }

// EnsureRuntime initializes the private runtime directories (root, tls, logs, run) without
// creating SQLite data directories or acquiring the local daemon lock.
func (p Paths) EnsureRuntime() error {
	for _, dir := range []string{p.Root, p.TLS(), p.Logs(), p.Run()} {
		if err := ensurePrivate(dir); err != nil {
			return err
		}
	}
	return nil
}

// Lock initializes the private directories and holds an OS lock until release or process exit.
func (p Paths) Lock() (release func() error, err error) {
	if err := ensurePrivate(p.Root); err != nil {
		return nil, err
	}
	lock := flock.New(filepath.Join(p.Root, "daemon.lock"), flock.SetPermissions(0o600))
	locked, err := lock.TryLock()
	if err != nil {
		return nil, fmt.Errorf("lock daemon home: %w", err)
	}
	if !locked {
		return nil, ErrLocked
	}
	dirs := []string{p.Data(), p.TLS(), p.Logs(), p.Run(), filepath.Join(p.Data(), "backups"), filepath.Join(p.Data(), "files")}
	for _, dir := range dirs {
		if err := ensurePrivate(dir); err != nil {
			return nil, errors.Join(err, lock.Unlock())
		}
	}
	return func() error {
		if err := lock.Unlock(); err != nil {
			return fmt.Errorf("unlock daemon home: %w", err)
		}
		return nil
	}, nil
}

func ensurePrivate(path string) error {
	if err := os.MkdirAll(path, 0o700); err != nil {
		return fmt.Errorf("create daemon directory: %w", err)
	}
	info, err := os.Lstat(path)
	if err != nil {
		return fmt.Errorf("inspect daemon directory: %w", err)
	}
	if !info.IsDir() {
		return fmt.Errorf("daemon path %q is not a directory", path)
	}
	return nil
}
