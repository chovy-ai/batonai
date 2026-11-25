// Package info provides immutable information about the running daemon process.
package info

import (
	"log/slog"
	"os"
	"time"

	"github.com/chovy-ai/batonai/shared/buildinfo"
)

// Snapshot describes the process. StartedAt is in UTC.
type Snapshot struct {
	Version   string
	PID       int64
	Hostname  string
	StartedAt time.Time
}

// Current captures immutable metadata at daemon startup.
func Current(logger *slog.Logger) Snapshot {
	hostname, err := os.Hostname()
	if err != nil {
		logger.Warn("read daemon hostname", "error", err)
	}
	return Snapshot{Version: buildinfo.Version, PID: int64(os.Getpid()), Hostname: hostname, StartedAt: time.Now().UTC()}
}
