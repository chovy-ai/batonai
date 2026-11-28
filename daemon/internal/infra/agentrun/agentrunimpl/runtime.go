package agentrunimpl

import (
	"context"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
)

//go:generate go tool mockgen -destination=../../../../cmd/daemon/agent_runtime_mock_test.go -package=main -build_constraint=dev github.com/chovy-ai/batonai/daemon/internal/infra/agentrun/agentrunimpl Runtime

// Runtime drives provider processes for the durable session service.
type Runtime interface {
	RuntimeSkills(ctx context.Context, provider agentrun.Provider) ([]agentrun.RuntimeSkill, error)
	RuntimeMCPServers(ctx context.Context, provider agentrun.Provider) ([]agentrun.RuntimeMCPServer, error)
	Models(ctx context.Context, provider agentrun.Provider) ([]agentrun.Model, error)
	Probe(ctx context.Context, provider agentrun.Provider) (agentrun.Runtime, error)
	ListHistory(ctx context.Context, provider agentrun.Provider, cursor string) (agentrun.NativeHistoryPage, error)
	ForkHistory(ctx context.Context, provider agentrun.Provider, id string) (agentrun.NativeHistory, error)
	Start(ctx context.Context, spec *agentrun.Spec, sink agentrun.Sink) (session string, err error)
	Fork(ctx context.Context, spec *agentrun.ForkSpec, sink agentrun.Sink) (session string, err error)
	Send(ctx context.Context, session string, in *agentrun.Input) error  // starts a turn when idle; ErrBusy otherwise
	Steer(ctx context.Context, session string, in *agentrun.Input) error // adds input to the running turn
	Respond(ctx context.Context, session, interactionID string, r agentrun.Response) error
	SetPermissionMode(ctx context.Context, session string, p agentrun.PermissionMode) error
	Interrupt(ctx context.Context, session string) error // ends the running turn; the session stays open
	Close(ctx context.Context, session string) error
}
