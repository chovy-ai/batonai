// Package handshake defines the daemon's stdout handshake and process exit contract.
package handshake

import "time"

// ReadyBudget and ExitBudget bound the parent's wait for daemon startup and shutdown.
const (
	ReadyBudget = 30 * time.Second
	ExitBudget  = 10 * time.Second
)

// ReadyEvent and FatalEvent identify the two stdout handshake lines.
const (
	ReadyEvent = "ready"
	FatalEvent = "fatal"
)

// Ready is emitted once the app has started its lifecycle units.
//
// A process listening on loopback TCP reports Port and its TLS certificate. The sandbox executor
// serves a connection its parent passed in, so it reports Port 0 and no certificate.
type Ready struct {
	Event      string `json:"event"`
	Port       int    `json:"port"`
	Version    string `json:"version"`
	PID        int    `json:"pid"`
	CertSHA256 string `json:"cert_sha256"`
	CertPEM    string `json:"cert_pem"`
	InstanceID string `json:"instance_id,omitempty"`
	StartedAt  int64  `json:"started_at,omitempty"`
}

// Fatal reports a reason a daemon process exited unsuccessfully.
type Fatal struct {
	Event  string `json:"event"`
	Reason Reason `json:"reason"`
	Msg    string `json:"msg"`
}

// Reason is a stable, machine-readable failure cause.
type Reason string

// Failure reasons and the exit code groups are specified in architecture §9.3.16.
const (
	ConfigInvalid        Reason = "config_invalid"
	HomeLocked           Reason = "home_locked"
	HomeUnavailable      Reason = "home_unavailable"
	ListenFailed         Reason = "listen_failed"
	TLSUnavailable       Reason = "tls_unavailable"
	BackupFailed         Reason = "backup_failed"
	StartupTimeout       Reason = "startup_timeout"
	ProcessUnavailable   Reason = "process_supervisor_unavailable"
	DBNewerThanApp       Reason = "db_newer_than_app"
	DBCorrupted          Reason = "db_corrupted"
	MigrationFailed      Reason = "migration_failed"
	RuntimeUnrecoverable Reason = "runtime_unrecoverable"
)

// ExitCode gives the parent's restart decision grouped by failure reason.
func (r Reason) ExitCode() int {
	if r == ConfigInvalid || r == HomeLocked {
		return 2
	}
	if r == DBNewerThanApp || r == DBCorrupted || r == MigrationFailed {
		return 3
	}
	return 1
}

// ProcessError attaches a structured process failure reason to an underlying error.
type ProcessError struct {
	Reason Reason
	Err    error
}

func (f *ProcessError) Error() string { return f.Err.Error() }
func (f *ProcessError) Unwrap() error { return f.Err }
