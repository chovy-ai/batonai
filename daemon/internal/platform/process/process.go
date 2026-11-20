// Package process provides daemon-owned execution and exit callbacks.
//
// Executions run as process groups under a supervisor that terminates them when the daemon dies.
// Callers that request stdio own the returned streams: they must keep reading stdout and stderr,
// or the child blocks once a pipe buffer fills, and they must close all three streams. An
// execution is finished only after both the exit callback and EOF on its output streams.
package process

import (
	"context"
	"io"
	"syscall"
)

// Spec describes the executable, arguments, environment and working directory. A nil Env
// inherits the daemon's environment; credentials are always removed and TRACEPARENT is set.
type Spec struct {
	Path string   `json:"path"`
	Args []string `json:"args"`
	Env  []string `json:"env"`
	Dir  string   `json:"cwd"`
	// Stdio connects stdin, stdout and stderr to the returned Handle; otherwise all three
	// are connected to /dev/null.
	Stdio bool `json:"stdio"`
}

// Handle identifies one execution. The streams are nil unless Spec.Stdio was set; closing
// Stdin signals end of input to the child.
type Handle struct {
	ID     string
	Stdin  io.WriteCloser
	Stdout io.ReadCloser
	Stderr io.ReadCloser
}

// Signal is sent to an entire execution group.
type Signal = syscall.Signal

// ExitStatus records the status reported by the operating system.
type ExitStatus struct {
	Code   int    `json:"exit_code"`
	Signal Signal `json:"signal"`
}

// Sink is scoped to one execution and released after its exit callback.
type Sink interface {
	OnExit(ctx context.Context, executionID string, status ExitStatus) error
}

// Manager starts guarded process groups. Calls are concurrency-safe. Start returns an error
// when the supervisor is unavailable or the executable cannot be started; no streams are
// left open in that case.
//
//go:generate go tool mockgen -destination=processtest/mock.go -package=processtest github.com/chovy-ai/batonai/daemon/internal/platform/process Manager,Sink
type Manager interface {
	Start(ctx context.Context, spec *Spec, sink Sink) (Handle, error)
	Signal(ctx context.Context, executionID string, signal Signal) error
}
