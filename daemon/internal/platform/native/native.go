// Package native lets daemon modules request typed operating-system actions from Electron.
package native

import (
	"errors"

	"github.com/chovy-ai/batonai/daemon/internal/platform/stream"
)

// ErrInvalidRequest reports a missing ID or ambiguous operation.
var ErrInvalidRequest = errors.New("a native request needs an ID and exactly one operation")

// Requester queues native operations and records asynchronous replies. Calls are concurrency-safe.
//
//go:generate go tool mockgen -destination=nativetest/mock.go -package=nativetest github.com/chovy-ai/batonai/daemon/internal/platform/native Requester
type Requester interface {
	// Request returns before Electron executes the operation. It fails if invalid or shutting down.
	Request(stream.NativeRequest) error
	// RecordResult logs a reply received from the authenticated main process.
	RecordResult(stream.NativeResult)
}
