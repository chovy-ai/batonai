// Package runtime defines the sandbox lifecycle contract, configuration, and Kind interface.
package runtime

import (
	"context"
	"errors"
	"fmt"
	"net"
	"net/http"
	"net/url"
	"path/filepath"
	"strings"
	"time"

	"github.com/chovy-ai/batonai/shared/errs"
)

// ProtocolVersion is the sandbox protocol version sent during Register (§9.11.5).
const ProtocolVersion uint32 = 1

// Process lifecycle status values shared with §9.8 and §9.11.7.
const (
	StatusStarting = "starting"
	StatusRunning  = "running"
	StatusFailed   = "failed"
)

// DefaultBackgroundGrace is the default wait before reporting idle when only background tasks remain (§9.11.8).
const DefaultBackgroundGrace = 30 * time.Minute

// Sandbox business error codes in the 400 prefix (§9.11.11).
var (
	ErrNotReady = errs.New(400001, "sandbox_not_ready", "sandbox is not ready")
	ErrDraining = errs.New(400002, "sandbox_draining", "sandbox is draining")
)

// Status describes the current sandbox lifecycle and idle state.
type Status struct {
	Status string
	Idle   bool
	Reason string
}

// Route registers one HTTP handler mounted by a sandbox kind onto httpserver.
type Route struct {
	Pattern      string
	Handler      http.Handler
	RequireReady bool
}

// Kind is implemented by each sandbox kind such as "agent" (§9.11.3).
type Kind interface {
	Name() string
	Start(ctx context.Context) error
	Status() Status
	Routes() []Route
	Drain(ctx context.Context) error
	Stop(ctx context.Context) error
}

// Environment variables carrying the sandbox credentials. The sandbox program removes them from
// its own environment once loaded, so no child process inherits them (§9.11.10).
const (
	EnvSandboxToken = "BATONAI_SANDBOX_TOKEN"
	EnvControlKey   = "BATONAI_SANDBOX_CONTROL_KEY"
)

// Config holds the environment configuration injected into a sandbox process (§9.11.4).
//
// SandboxToken and ControlKey are what the environment carried and may be empty: the credentials
// file under the sandbox home is authoritative once written (runtimeimpl.EnsureCredentials).
type Config struct {
	ServerURL    string
	SandboxToken string
	ControlKey   string
	ListenAddr   string
	HomeDir      string
	// RunAs is the unprivileged user that runs the executor and agents. When set, the sandbox
	// program must run as root; it keeps the credentials and disk_id root-only (§9.11.10).
	RunAs           string
	BackgroundGrace time.Duration
}

// ParseConfig reads and validates sandbox environment variables (§9.11.4).
func ParseConfig(getenv func(string) string) (Config, error) {
	cfg := Config{
		ServerURL:       strings.TrimSpace(getenv("BATONAI_SERVER_URL")),
		SandboxToken:    strings.TrimSpace(getenv(EnvSandboxToken)),
		ControlKey:      strings.TrimSpace(getenv(EnvControlKey)),
		ListenAddr:      strings.TrimSpace(getenv("BATONAI_SANDBOX_LISTEN")),
		HomeDir:         strings.TrimSpace(getenv("BATONAI_SANDBOX_HOME")),
		RunAs:           strings.TrimSpace(getenv("BATONAI_SANDBOX_RUN_AS")),
		BackgroundGrace: DefaultBackgroundGrace,
	}
	if err := validateURL(cfg.ServerURL); err != nil {
		return Config{}, fmt.Errorf("BATONAI_SERVER_URL: %w", err)
	}
	if err := validateListenAddr(cfg.ListenAddr); err != nil {
		return Config{}, fmt.Errorf("BATONAI_SANDBOX_LISTEN: %w", err)
	}
	if cfg.HomeDir == "" || !filepath.IsAbs(cfg.HomeDir) {
		return Config{}, errors.New("BATONAI_SANDBOX_HOME must be an absolute path")
	}
	if raw := strings.TrimSpace(getenv("BATONAI_SANDBOX_BACKGROUND_GRACE")); raw != "" {
		grace, err := time.ParseDuration(raw)
		if err != nil || grace <= 0 {
			return Config{}, errors.New("BATONAI_SANDBOX_BACKGROUND_GRACE must be a positive duration")
		}
		cfg.BackgroundGrace = grace
	}
	return cfg, nil
}

// Runner coordinates sandbox startup, registration, status reporting, and graceful exit.
type Runner interface {
	Run(ctx context.Context) error
	NotifyStatusChange()
	SandboxID() string
}

func validateURL(raw string) error {
	if raw == "" {
		return errors.New("value is required")
	}
	parsed, err := url.Parse(raw)
	if err != nil {
		return fmt.Errorf("invalid URL: %w", err)
	}
	if (parsed.Scheme != "http" && parsed.Scheme != "https") || parsed.Host == "" {
		return errors.New("must be an http or https URL with host")
	}
	return nil
}

func validateListenAddr(addr string) error {
	if addr == "" {
		return errors.New("value is required")
	}
	_, port, err := net.SplitHostPort(addr)
	if err != nil || port == "" {
		return errors.New("must be in host:port form")
	}
	return nil
}
