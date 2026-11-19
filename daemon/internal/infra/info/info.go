// Package info provides immutable information about the running daemon process.
package info

import (
	"os"
	"time"

	"github.com/chovy-ai/batonai/shared/buildinfo"
)

// Snapshot describes the process. StartedAt is in UTC.
type Snapshot struct {
	Version   string
	PID       int64
	StartedAt time.Time
}

// Current captures immutable metadata at daemon startup.
func Current() Snapshot {
	return Snapshot{Version: buildinfo.Version, PID: int64(os.Getpid()), StartedAt: time.Now().UTC()}
}
