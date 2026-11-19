// Package native lets daemon modules request typed operating-system actions from Electron.
package native

import (
	"context"
	"errors"
)

// ErrInvalidRequest reports a missing ID or ambiguous operation.
var ErrInvalidRequest = errors.New("a native request needs an ID and exactly one operation")

// Notification requests a system notification with an optional internal destination.
type Notification struct {
	Title, Body, Destination string
}

// Badge sets the Dock badge to Count. Zero clears it.
type Badge struct{ Count uint32 }

// Tray sets the visibility and tooltip of the app tray icon.
type Tray struct {
	Visible bool
	Tooltip string
}

// Request carries exactly one operation and a caller-provided request ID.
type Request struct {
	ID           string
	Notification *Notification
	Badge        *Badge
	Tray         *Tray
}

// Result is the main process outcome for a native request.
type Result struct {
	ID, Error string
	Success   bool
}

// Requester queues native operations and records asynchronous replies. Calls are concurrency-safe.
//
//go:generate go tool mockgen -destination=nativetest/mock.go -package=nativetest github.com/chovy-ai/batonai/daemon/internal/platform/native Requester
type Requester interface {
	// Request returns before Electron executes the operation. It fails if invalid or shutting down.
	Request(context.Context, Request) error
	// RecordResult logs a reply received from the authenticated main process.
	RecordResult(context.Context, Result)
}
