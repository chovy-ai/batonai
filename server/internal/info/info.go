// Package info provides immutable information about the running server process.
package info

import "time"

// Snapshot describes the process. StartedAt is in UTC.
type Snapshot struct {
	Version   string
	PID       int64
	StartedAt time.Time
}

// Service returns process metadata. It is safe for concurrent use and has no side effects.
type Service interface{ GetInfo() Snapshot }
