package runtimeimpl

import (
	"crypto/rand"
	"encoding/hex"
	"errors"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"strings"
)

const (
	diskIDFile    = "disk_id"
	diskIDTmpFile = "disk_id.tmp"
)

// EnsureDiskID returns the identity of the persistent disk under homeDir, written once to
// <home>/sandbox/disk_id on first start and read-only after. A new or wiped disk has no file and gets
// a new id; the server compares it on Register and closes conversations from the old disk (C27).
func EnsureDiskID(homeDir string) (id string, err error) {
	dir := filepath.Join(homeDir, "sandbox")
	if err := os.MkdirAll(dir, 0o700); err != nil {
		return "", fmt.Errorf("create sandbox dir: %w", err)
	}
	root, err := os.OpenRoot(dir)
	if err != nil {
		return "", fmt.Errorf("open sandbox dir: %w", err)
	}
	defer func() {
		if closeErr := root.Close(); closeErr != nil && err == nil {
			id, err = "", fmt.Errorf("close sandbox dir: %w", closeErr)
		}
	}()
	raw, err := root.ReadFile(diskIDFile)
	if err == nil {
		id = strings.TrimSpace(string(raw))
		if id == "" {
			return "", fmt.Errorf("read disk id: %s is empty", filepath.Join(dir, diskIDFile))
		}
		return id, nil
	}
	if !errors.Is(err, fs.ErrNotExist) {
		return "", fmt.Errorf("read disk id: %w", err)
	}
	var buf [16]byte
	if _, err := rand.Read(buf[:]); err != nil {
		return "", fmt.Errorf("generate disk id: %w", err)
	}
	id = hex.EncodeToString(buf[:])
	// Write a temp file and rename it, so a crash never leaves an empty disk_id behind.
	if err := root.WriteFile(diskIDTmpFile, []byte(id), 0o400); err != nil {
		return "", fmt.Errorf("write disk id: %w", err)
	}
	if err := root.Rename(diskIDTmpFile, diskIDFile); err != nil {
		return "", fmt.Errorf("install disk id: %w", err)
	}
	return id, nil
}
