package runtimeimpl

import (
	"encoding/json"
	"errors"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"strings"
)

const (
	credentialsFile    = "credentials"
	credentialsTmpFile = "credentials.tmp"
)

// Credentials are the sandbox's permanent credentials towards the server (§9.11.10).
type Credentials struct {
	SandboxToken string `json:"sandbox_token"`
	ControlKey   string `json:"control_key"`
}

// EnsureCredentials returns the sandbox credentials kept in <home>/sandbox/credentials (mode 0400).
//
// The file is authoritative once written: a later start reads it and ignores envToken and envKey
// (envIgnored reports that the environment carried different values). On the first start the file
// does not exist yet and both environment values are required; they are written with a temp file
// and rename, so a crash never leaves a partial file. Call PrepareHome first so the directory is
// root-only when the sandbox runs with a RunAs user.
func EnsureCredentials(homeDir, envToken, envKey string) (creds Credentials, envIgnored bool, err error) {
	root, err := os.OpenRoot(filepath.Join(homeDir, SandboxDir))
	if err != nil {
		return Credentials{}, false, fmt.Errorf("open sandbox dir: %w", err)
	}
	defer func() {
		if closeErr := root.Close(); closeErr != nil && err == nil {
			creds, envIgnored, err = Credentials{}, false, fmt.Errorf("close sandbox dir: %w", closeErr)
		}
	}()

	creds, found, err := readCredentials(root)
	if err != nil {
		return Credentials{}, false, err
	}
	if found {
		envIgnored = (envToken != "" && envToken != creds.SandboxToken) || (envKey != "" && envKey != creds.ControlKey)
		return creds, envIgnored, nil
	}
	if envToken == "" || envKey == "" {
		return Credentials{}, false, errors.New("BATONAI_SANDBOX_TOKEN and BATONAI_SANDBOX_CONTROL_KEY are required on first start")
	}
	creds = Credentials{SandboxToken: envToken, ControlKey: envKey}
	if err := writeCredentials(root, creds); err != nil {
		return Credentials{}, false, err
	}
	return creds, false, nil
}

func readCredentials(root *os.Root) (Credentials, bool, error) {
	raw, err := root.ReadFile(credentialsFile)
	if errors.Is(err, fs.ErrNotExist) {
		return Credentials{}, false, nil
	}
	if err != nil {
		return Credentials{}, false, fmt.Errorf("read credentials file: %w", err)
	}
	var creds Credentials
	if err := json.Unmarshal(raw, &creds); err != nil {
		return Credentials{}, false, fmt.Errorf("decode credentials file: %w", err)
	}
	creds.SandboxToken = strings.TrimSpace(creds.SandboxToken)
	creds.ControlKey = strings.TrimSpace(creds.ControlKey)
	if creds.SandboxToken == "" || creds.ControlKey == "" {
		return Credentials{}, false, errors.New("read credentials file: sandbox_token and control_key are required")
	}
	return creds, true, nil
}

func writeCredentials(root *os.Root, creds Credentials) error {
	raw, err := json.Marshal(creds)
	if err != nil {
		return fmt.Errorf("encode credentials: %w", err)
	}
	// A crash may have left a read-only temp file behind.
	if err := root.Remove(credentialsTmpFile); err != nil && !errors.Is(err, fs.ErrNotExist) {
		return fmt.Errorf("remove stale credentials temp file: %w", err)
	}
	if err := root.WriteFile(credentialsTmpFile, raw, 0o400); err != nil {
		return fmt.Errorf("write credentials file: %w", err)
	}
	if err := root.Rename(credentialsTmpFile, credentialsFile); err != nil {
		return fmt.Errorf("install credentials file: %w", err)
	}
	return nil
}
