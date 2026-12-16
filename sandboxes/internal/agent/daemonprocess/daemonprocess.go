// Package daemonprocess defines the executor process supervisor contract for agent sandboxes.
package daemonprocess

import (
	"context"
	"net/http"
	"time"
)

// Instance holds the immutable connection details of a running executor process. The executor
// serves one end of a socket pair the sandbox program created; HTTPClient sends every request over
// the single HTTP/2 connection on the other end, and BaseURL is only a placeholder host for
// building request URLs. The connection ends with the instance.
type Instance struct {
	PID        int
	Version    string
	InstanceID string
	StartedAt  time.Time
	BaseURL    string
	Token      string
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
