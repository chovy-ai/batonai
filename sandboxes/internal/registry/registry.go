// Package registry defines the client contract for sandbox registration and status reporting.
package registry

import (
	"context"
	"crypto/rand"
	"encoding/binary"
	"errors"
	"time"

	"github.com/chovy-ai/batonai/sandboxes/internal/runtime"
)

const (
	initialBackoff = 500 * time.Millisecond
	maxBackoff     = 30 * time.Second
)

// ErrRejected reports that the server permanently rejected the sandbox kind or protocol version.
var ErrRejected = errors.New("sandbox registration rejected by server")

// ErrNotFound reports that the server does not recognize this sandbox record (code 302001).
// It is retryable briefly during startup while the server commits the sandbox row, and becomes
// fatal after the runner's not-found grace window expires.
var ErrNotFound = errors.New("sandbox not found on server")

// Client registers the sandbox with the server and reports its status (§9.11.5).
type Client interface {
	// Register announces the process; diskID identifies the persistent disk (C27).
	Register(ctx context.Context, kind, version string, protocol uint32, diskID string) (string, error)
	ReportStatus(ctx context.Context, status runtime.Status) error
}

// Backoff computes bounded exponential backoff starting at 0.5s up to 30s with jitter (§9.11.5).
func Backoff(attempt int) time.Duration {
	delay := initialBackoff
	for range max(attempt, 0) {
		if delay >= maxBackoff {
			delay = maxBackoff
			break
		}
		delay *= 2
		if delay > maxBackoff {
			delay = maxBackoff
		}
	}
	return applyJitter(delay)
}

func applyJitter(base time.Duration) time.Duration {
	var buf [8]byte
	if _, err := rand.Read(buf[:]); err != nil {
		return base
	}
	fraction := float64(binary.LittleEndian.Uint64(buf[:])%1000) / 1000.0
	factor := 0.75 + 0.5*fraction
	jittered := time.Duration(float64(base) * factor)
	if jittered > maxBackoff {
		return maxBackoff
	}
	return jittered
}
