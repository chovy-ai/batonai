// Package runtime adapts infra/agentrun, credential, httpserver, stream and filestore to the
// conversation engine's Runtime, Publisher and Files interfaces.
//
// Runtime keeps the only in-memory state of the module: the agentrun handle of every open native
// session (native_session_id → handle). Provider calls are addressed by native session; a missing
// handle fails with agentrun.ErrUnknownSession, so callers treat "never opened", "forgotten" and
// "closed by agentrun" alike. Every provider call refuses to run inside a store write transaction
// (store.ErrInWriteTx). Publisher pushes committed changes to stream subscribers; Files stores and
// retains session files under owner "session/<id>". All three types are safe for concurrent use.
package runtime

import (
	"context"
	"errors"
	"fmt"
	"sync"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/infra/credential"
	"github.com/chovy-ai/batonai/daemon/internal/infra/httpserver"
	"github.com/chovy-ai/batonai/daemon/internal/infra/store"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/conversation"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/turn"
)

// Runtime drives agentrun by native session and owns the handle map.
type Runtime struct {
	agents      agentrun.Service
	credentials credential.Service
	listener    httpserver.Server
	executable  string

	mu      sync.Mutex
	handles map[string]string
}

var _ conversation.Runtime = (*Runtime)(nil)

// New builds the adapter without IO. credentials, listener and executable may be nil or empty
// when no daemon-owned tool server is launched (tests).
func New(agents agentrun.Service, credentials credential.Service, listener httpserver.Server, executable string) *Runtime {
	return &Runtime{agents: agents, credentials: credentials, listener: listener, executable: executable, handles: map[string]string{}}
}

// Tooling is how daemon-owned tool servers reach this daemon: the executable, the listener's
// HTTPS endpoint and certificate fingerprint, and the credential signer. Fields stay empty while
// a dependency is missing or the listener is not bound yet.
func (r *Runtime) Tooling() turn.Tooling {
	out := turn.Tooling{Executable: r.executable}
	if r.credentials != nil {
		out.Sign = r.credentials.Sign
	}
	if r.listener != nil && r.listener.Addr().IsValid() {
		out.Endpoint = "https://" + r.listener.Addr().String()
		out.CertSHA256, _ = r.listener.Certificate()
	}
	return out
}

// ValidateLaunch checks adapter-owned launch arguments; it does no IO.
func (r *Runtime) ValidateLaunch(provider agentrun.Provider, launch *agentrun.Launch) error {
	if err := r.agents.ValidateLaunch(provider, launch); err != nil {
		return fmt.Errorf("validate provider launch: %w", err)
	}
	return nil
}

// Handle reports the open handle of a native session.
func (r *Runtime) Handle(nativeID string) (string, bool) {
	r.mu.Lock()
	defer r.mu.Unlock()
	handle, ok := r.handles[nativeID]
	return handle, ok
}

// Open returns the native session's handle, starting it with spec and sink when none is open.
// opened reports a new handle.
func (r *Runtime) Open(ctx context.Context, nativeID string, spec *agentrun.Spec, sink conversation.Sink) (handle string, opened bool, err error) {
	if store.InWriteTx(ctx) {
		return "", false, fmt.Errorf("open provider session: %w", store.ErrInWriteTx)
	}
	if handle, ok := r.Handle(nativeID); ok {
		return handle, false, nil
	}
	handle, err = r.agents.Start(ctx, spec, agentrun.SinkFunc(sink))
	if err != nil {
		return "", false, fmt.Errorf("start provider session: %w", err)
	}
	r.mu.Lock()
	existing, raced := r.handles[nativeID]
	if !raced {
		r.handles[nativeID] = handle
	}
	r.mu.Unlock()
	if raced {
		return existing, false, r.closeHandle(ctx, handle)
	}
	return handle, true, nil
}

// Forget drops the handle of a native session without closing it.
func (r *Runtime) Forget(nativeID string) {
	r.mu.Lock()
	delete(r.handles, nativeID)
	r.mu.Unlock()
}

// Close forgets and closes the native session's handle; a missing handle is not an error.
func (r *Runtime) Close(ctx context.Context, nativeID string) error {
	if store.InWriteTx(ctx) {
		return fmt.Errorf("close provider session: %w", store.ErrInWriteTx)
	}
	r.mu.Lock()
	handle, ok := r.handles[nativeID]
	delete(r.handles, nativeID)
	r.mu.Unlock()
	if !ok {
		return nil
	}
	return r.closeHandle(ctx, handle)
}

// CloseHandle closes a handle already forgotten with Forget.
func (r *Runtime) CloseHandle(ctx context.Context, handle string) error {
	if store.InWriteTx(ctx) {
		return fmt.Errorf("close provider session: %w", store.ErrInWriteTx)
	}
	return r.closeHandle(ctx, handle)
}

// Send starts a turn on the native session.
func (r *Runtime) Send(ctx context.Context, nativeID string, in *agentrun.Input) error {
	return r.call(ctx, nativeID, "send provider input", func(handle string) error { return r.agents.Send(ctx, handle, in) })
}

// Steer adds input to the native session's running turn.
func (r *Runtime) Steer(ctx context.Context, nativeID string, in *agentrun.Input) error {
	return r.call(ctx, nativeID, "steer provider turn", func(handle string) error { return r.agents.Steer(ctx, handle, in) })
}

// Respond answers a pending interaction of the native session.
func (r *Runtime) Respond(ctx context.Context, nativeID, interactionID string, response agentrun.Response) error {
	return r.call(ctx, nativeID, "deliver interaction answer", func(handle string) error {
		return r.agents.Respond(ctx, handle, interactionID, response)
	})
}

// SetPermissionMode changes the native session's permission mode.
func (r *Runtime) SetPermissionMode(ctx context.Context, nativeID string, mode agentrun.PermissionMode) error {
	return r.call(ctx, nativeID, "set provider permission mode", func(handle string) error {
		return r.agents.SetPermissionMode(ctx, handle, mode)
	})
}

// Interrupt ends the native session's running turn.
func (r *Runtime) Interrupt(ctx context.Context, nativeID string) error {
	return r.call(ctx, nativeID, "interrupt provider turn", func(handle string) error { return r.agents.Interrupt(ctx, handle) })
}

// StopBackgroundTasks asks the native session to stop the given provider tasks.
func (r *Runtime) StopBackgroundTasks(ctx context.Context, nativeID string, refs []string) error {
	return r.call(ctx, nativeID, "stop provider background tasks", func(handle string) error {
		return r.agents.StopBackgroundTasks(ctx, handle, refs)
	})
}

// Models lists the provider's models.
func (r *Runtime) Models(ctx context.Context, provider agentrun.Provider) ([]agentrun.Model, error) {
	if store.InWriteTx(ctx) {
		return nil, fmt.Errorf("list provider models: %w", store.ErrInWriteTx)
	}
	models, err := r.agents.Models(ctx, provider)
	if err != nil {
		return nil, fmt.Errorf("list provider models: %w", err)
	}
	return models, nil
}

// ReadUsage reads the provider account's quota for a scope.
func (r *Runtime) ReadUsage(ctx context.Context, provider agentrun.Provider, scope agentrun.UsageScope, force bool) (agentrun.AccountUsage, error) {
	if store.InWriteTx(ctx) {
		return agentrun.AccountUsage{}, fmt.Errorf("read provider usage: %w", store.ErrInWriteTx)
	}
	usage, err := r.agents.ReadUsage(ctx, provider, scope, force)
	if err != nil {
		return agentrun.AccountUsage{}, fmt.Errorf("read provider usage: %w", err)
	}
	return usage, nil
}

// GenerateTitle runs one title request; "" means the provider cannot generate one.
func (r *Runtime) GenerateTitle(ctx context.Context, provider agentrun.Provider, model, text string) (string, error) {
	if store.InWriteTx(ctx) {
		return "", fmt.Errorf("generate session title: %w", store.ErrInWriteTx)
	}
	title, err := r.agents.GenerateTitle(ctx, provider, model, text)
	if err != nil {
		return "", fmt.Errorf("generate session title: %w", err)
	}
	return title, nil
}

// VerifyToken reports whether token is the daemon's signature of subject; without a credential
// service every token is rejected.
func (r *Runtime) VerifyToken(subject, token string) bool {
	return r.credentials != nil && token != "" && r.credentials.Verify(subject, token)
}

func (r *Runtime) call(ctx context.Context, nativeID, what string, fn func(handle string) error) error {
	if store.InWriteTx(ctx) {
		return fmt.Errorf("%s: %w", what, store.ErrInWriteTx)
	}
	handle, ok := r.Handle(nativeID)
	if !ok {
		return fmt.Errorf("%s: %w", what, agentrun.ErrUnknownSession)
	}
	if err := fn(handle); err != nil {
		return fmt.Errorf("%s: %w", what, err)
	}
	return nil
}

func (r *Runtime) closeHandle(ctx context.Context, handle string) error {
	ctx, cancel := context.WithTimeout(context.WithoutCancel(ctx), conversation.CommandTimeout)
	defer cancel()
	if err := r.agents.Close(ctx, handle); err != nil && !errors.Is(err, agentrun.ErrUnknownSession) {
		return fmt.Errorf("close provider session: %w", err)
	}
	return nil
}
