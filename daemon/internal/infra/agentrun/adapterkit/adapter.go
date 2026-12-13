// Package adapterkit holds what agentrunimpl and the provider packages under infra/providers
// share: the strategy interfaces, the resident child process with line-delimited JSON stdio, and
// executable lookup.
//
// Only agentrunimpl and infra/providers/* import it. It imports neither, so each provider stays an
// independent package that only the composition root registers with agentrun.
package adapterkit

import (
	"context"
	"errors"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/infra/process"
)

// ErrNativeForkUnsupported reports that a provider cannot create an independent native branch
// from an existing session; agentrun falls back to a fresh session seeded with reference history.
var ErrNativeForkUnsupported = errors.New("native session fork is not supported")

// Emit queues one event for the session. It blocks while the session's queue is full, which
// stops the caller from reading its child's output (backpressure); it returns without queuing
// once the session has stopped.
type Emit func(*agentrun.Event)

// OpenSpec asks an adapter to start, resume or fork a native session. Spec.NativeRef is the
// latest reference reported through session.updated; Fork is set only for a Fork that has not yet
// reported a reference.
type OpenSpec struct {
	agentrun.Spec
	Session string
	Fork    *ForkSource
	// OnExit tells the manager that c's process ended and c must not be reused. The adapter
	// calls it before emitting session.failed, and never after Close.
	OnExit func(c Conn)
}

// ForkSource is the session and turn boundary a fork copies.
type ForkSource struct{ Ref, TurnRef string }

// Adapter is the per-provider strategy. Open errors that carry a reason are *agentrun.FailureError.
type Adapter interface {
	Models(ctx context.Context) ([]agentrun.Model, error)
	Probe(ctx context.Context) (agentrun.Runtime, error)
	Open(ctx context.Context, spec *OpenSpec, emit Emit) (Conn, error)
}

// RuntimeSkillLister is implemented by providers with discoverable local skills.
type RuntimeSkillLister interface {
	RuntimeSkills(ctx context.Context) ([]agentrun.RuntimeSkill, error)
}

// RuntimeMCPServerLister reads global provider configuration without connecting to servers.
type RuntimeMCPServerLister interface {
	RuntimeMCPServers(ctx context.Context) ([]agentrun.RuntimeMCPServer, error)
}

// History reads provider records and creates a separate native branch without sending any prompt.
type History interface {
	ListHistory(ctx context.Context, cursor string) (agentrun.NativeHistoryPage, error)
	ForkHistory(ctx context.Context, id string) (agentrun.NativeHistory, error)
}

// TitleGenerator runs a single maintenance request without opening a conversation session.
type TitleGenerator interface {
	GenerateTitle(context.Context, string, string) (string, error)
}

// Stopper is implemented by adapters that hold shared resources, such as Codex's app-server.
type Stopper interface {
	Stop(ctx context.Context) error
}

// Conn is one open native session. Methods may be called concurrently. A Conn emits
// session.failed when its process ends unexpectedly and never emits after Close returns.
type Conn interface {
	// OwnsProcess reports whether Close stops the provider process.
	OwnsProcess() bool
	Send(ctx context.Context, in *agentrun.Input) error
	Steer(ctx context.Context, in *agentrun.Input) error
	Respond(ctx context.Context, interactionID string, r agentrun.Response) error
	SetPermissionMode(ctx context.Context, p agentrun.PermissionMode) error
	// Interrupt answers open questions with empty answers, then sends the protocol interrupt.
	Interrupt(ctx context.Context) error
	// Terminate signals the process group serving this session when an interrupt is ignored.
	Terminate(ctx context.Context, sig process.Signal) error
	Close(ctx context.Context) error
}

// Truncate shortens s to at most n bytes for log fields.
func Truncate(s string, n int) string {
	if len(s) <= n {
		return s
	}
	return s[:n] + "…"
}

// BackgroundTasks controls provider jobs that can remain active after the foreground turn.
type BackgroundTasks interface {
	StopTasks(ctx context.Context, ids []string) error
}
