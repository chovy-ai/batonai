// Package conversation is the module's session engine: the use-case orchestration over the pure
// session, queue, turn and interaction packages. It owns the per-session unit of work (one write
// transaction that allocates event seqs and, after commit, publishes, notifies observers and runs
// provider work), the queue host that opens turns, the send job, provider event ingestion,
// interrupts, steering and interaction answers. Storage, the provider runtime, files, jobs and
// pushes are interfaces implemented in internal/data.
//
// Provider IO never runs inside a write transaction. Work that needs the provider after commit is
// either delivered directly (interrupts and answers, whose errors the command returns when it owns
// the transaction) or queued on the job key "session/<id>" (sends, deferred interrupt completion,
// handle closes), which serializes it per session. Freed capacity is refilled on key
// "queue-capacity". All methods are safe for concurrent use; hook registration happens at
// composition time.
package conversation

import (
	"context"
	"fmt"
	"log/slog"
	"maps"
	"sync"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	"github.com/chovy-ai/batonai/daemon/internal/shared/clock"
	"github.com/chovy-ai/batonai/daemon/internal/shared/idgen"
	"github.com/chovy-ai/batonai/daemon/internal/shared/trace"
)

// Job keys of the module's background work.
const (
	jobSessionPrefix = "session/"
	jobCapacity      = "queue-capacity"
	jobTitle         = "title"
	jobPurge         = "event-purge"
)

// Deps are the engine's collaborators. MaxRunningTurns is agents.max_running_turns. Providers
// lists the registered providers (sessions are created only for these). Workspace returns the
// fixed cwd of main sessions (B6), creating it when needed; it runs outside transactions.
type Deps struct {
	Tx              Transaction
	Repo            Repository
	Clock           clock.Clock
	IDs             idgen.Generator
	Runtime         Runtime
	Publisher       Publisher
	Files           Files
	Attachments     Attachments
	Jobs            Jobs
	MaxRunningTurns int
	Providers       []contract.Provider
	Workspace       func() (string, error)
	Logger          *slog.Logger
}

// Engine owns session writes and provider event ingestion.
type Engine struct {
	tx         Transaction
	repo       Repository
	clock      clock.Clock
	ids        idgen.Generator
	runtime    Runtime
	publisher  Publisher
	files      Files
	attach     Attachments
	jobs       Jobs
	maxRunning int
	providers  []contract.Provider
	workspace  func() (string, error)
	logger     *slog.Logger
	deltas     *deltas

	mu           sync.RWMutex
	creation     contract.CreationHook
	sources      map[contract.TurnSlot]contract.TurnSource
	observers    []contract.SessionEventObserver
	beforeDelete []contract.BeforeDeleteHook
	title        func(ctx context.Context, sessionID string)
}

// New builds the engine without IO. The title job runs on asyncjobqueue key "title" unless
// SetTitleScheduler replaces it.
func New(deps *Deps) *Engine {
	e := &Engine{
		tx: deps.Tx, repo: deps.Repo, clock: deps.Clock, ids: deps.IDs, runtime: deps.Runtime,
		publisher: deps.Publisher, files: deps.Files, attach: deps.Attachments, jobs: deps.Jobs, maxRunning: deps.MaxRunningTurns,
		providers: append([]contract.Provider(nil), deps.Providers...), workspace: deps.Workspace,
		logger: deps.Logger.With("module", "agentconversation"), deltas: newDeltas(),
		sources: map[contract.TurnSlot]contract.TurnSource{},
	}
	e.title = e.scheduleTitle
	return e
}

// RegisterCreation registers the creation hook; a second registration panics.
func (e *Engine) RegisterCreation(hook contract.CreationHook) {
	e.mu.Lock()
	defer e.mu.Unlock()
	if e.creation != nil {
		panic("agentconversation: creation hook registered twice")
	}
	e.creation = hook
}

// RegisterTurnSource registers the source of one slot; an invalid or repeated slot panics.
func (e *Engine) RegisterTurnSource(slot contract.TurnSlot, src contract.TurnSource) {
	e.mu.Lock()
	defer e.mu.Unlock()
	if !slot.Valid() || src == nil || e.sources[slot] != nil {
		panic(fmt.Sprintf("agentconversation: turn source slot %d registered twice or invalid", slot))
	}
	e.sources[slot] = src
}

// ObserveEvents registers a post-commit observer of every session's events.
func (e *Engine) ObserveEvents(fn contract.SessionEventObserver) {
	e.mu.Lock()
	defer e.mu.Unlock()
	e.observers = append(e.observers, fn)
}

// BeforeDelete registers a hook run in registration order inside the delete transaction.
func (e *Engine) BeforeDelete(fn contract.BeforeDeleteHook) {
	e.mu.Lock()
	defer e.mu.Unlock()
	e.beforeDelete = append(e.beforeDelete, fn)
}

// BeforeDeleteHooks returns the registered delete hooks in registration order.
func (e *Engine) BeforeDeleteHooks() []contract.BeforeDeleteHook {
	e.mu.RLock()
	defer e.mu.RUnlock()
	return append([]contract.BeforeDeleteHook(nil), e.beforeDelete...)
}

// SetTitleScheduler installs the job started after a main session's turn completed without a new
// turn opening in the same unit. It runs after commit outside any transaction.
func (e *Engine) SetTitleScheduler(fn func(ctx context.Context, sessionID string)) {
	e.mu.Lock()
	defer e.mu.Unlock()
	e.title = fn
}

// Creation runs the creation hook; without one the input agent and the user's own Home apply.
func (e *Engine) Creation(ctx context.Context, in contract.CreationInput) (contract.CreationResult, error) {
	e.mu.RLock()
	hook := e.creation
	e.mu.RUnlock()
	if hook == nil {
		return contract.CreationResult{AgentID: in.AgentID}, nil
	}
	out, err := hook(ctx, in)
	if err != nil {
		return out, fmt.Errorf("run creation hook: %w", err)
	}
	return out, nil
}

func (e *Engine) turnSources() map[contract.TurnSlot]contract.TurnSource {
	e.mu.RLock()
	defer e.mu.RUnlock()
	out := make(map[contract.TurnSlot]contract.TurnSource, len(e.sources))
	maps.Copy(out, e.sources)
	return out
}

func (e *Engine) eventObservers() []contract.SessionEventObserver {
	e.mu.RLock()
	defer e.mu.RUnlock()
	return append([]contract.SessionEventObserver(nil), e.observers...)
}

func (e *Engine) titleScheduler() func(context.Context, string) {
	e.mu.RLock()
	defer e.mu.RUnlock()
	return e.title
}

func (e *Engine) newID() (string, error) {
	id, err := e.ids.New()
	if err != nil {
		return "", fmt.Errorf("assign conversation resource ID: %w", err)
	}
	return id.String(), nil
}

// enqueue runs fn on the session's job key with the caller's trace parent; the job queue logs
// failures.
func (e *Engine) enqueue(ctx context.Context, sessionID, what string, fn func(context.Context) error) {
	parent := trace.Parent(ctx)
	e.jobs.Enqueue(jobSessionPrefix+sessionID, func(ctx context.Context) error {
		if err := fn(trace.WithParent(ctx, parent)); err != nil {
			return fmt.Errorf("%s of session %s: %w", what, sessionID, err)
		}
		return nil
	})
}
