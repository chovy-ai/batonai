// Package daemonprocess defines the local daemon process supervisor contract for agent sandboxes.
package daemonprocess

import (
	"context"
	"crypto/tls"
	"net/http"
)

// DefaultOrigin is the fixed synthetic browser origin used when the sandbox proxies renderer streams.
const DefaultOrigin = "https://sandbox.batonai.internal"

// Instance holds the immutable connection details of a running local daemon process.
type Instance struct {
	Port       int
	PID        int
	Version    string
	BaseURL    string
	WSURL      string
	Token      string
	Origin     string
	CertSHA256 string
	CertPEM    string
	TLSConfig  *tls.Config
	HTTPClient *http.Client
}

// State snapshots the supervisor's current daemon health.
type State struct {
	Running  bool
	Reason   string
	Instance *Instance
}

// Callbacks receives lifecycle notifications from the daemon supervisor.
type Callbacks struct {
	OnReady func(inst *Instance)
	OnExit  func(reason string, willRestart bool)
}

// Manager starts, supervises, restarts, and stops the sandbox's local daemon process.
type Manager interface {
	Start(ctx context.Context) error
	Current() *Instance
	State() State
	Stop(ctx context.Context) error
}
