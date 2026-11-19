// Package process provides daemon-owned execution and exit callbacks.
package process

import (
	"context"
	"syscall"
)

// Spec describes the executable, arguments, environment and working directory.
type Spec struct {
	Path string
	Args []string
	Env  []string
	Dir  string
}

// Signal is sent to an entire execution group.
type Signal = syscall.Signal

// ExitStatus records the status reported by the operating system.
type ExitStatus struct {
	Code   int
	Signal Signal
}

// Sink is scoped to one execution and released after its exit callback.
type Sink interface {
	OnExit(ctx context.Context, id string, status ExitStatus) error
}

// Manager starts guarded process groups. Calls are concurrency-safe.
//
//go:generate go tool mockgen -destination=processtest/mock.go -package=processtest github.com/chovy-ai/batonai/daemon/internal/platform/process Manager,Sink
type Manager interface {
	Start(ctx context.Context, spec *Spec, sink Sink) (id string, err error)
	Signal(ctx context.Context, id string, signal Signal) error
}
