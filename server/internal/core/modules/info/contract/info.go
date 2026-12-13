// Package contract defines read-only facts about the running core process.
package contract

import "time"

// Snapshot describes the process. StartedAt is in UTC.
type Snapshot struct {
	Version   string
	StartedAt time.Time
}

// Service returns process facts. It never fails, has no side effects and is safe for concurrent use.
type Service interface {
	Get() Snapshot
}
