// Package processimpl runs the daemon's child-process supervisor and client.
package processimpl

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"net"
	"net/http"
	"os"
	"sync"
	"syscall"
	"time"

	"github.com/goforj/wire"

	"github.com/chovy-ai/batonai/daemon/internal/infra/process"
	"github.com/chovy-ai/batonai/daemon/internal/infra/store"
	"github.com/chovy-ai/batonai/daemon/internal/shared/idgen"
	"github.com/chovy-ai/batonai/daemon/internal/shared/lifecycle"
	"github.com/chovy-ai/batonai/daemon/internal/shared/proc"
	"github.com/chovy-ai/batonai/daemon/internal/shared/safego"
	"github.com/chovy-ai/batonai/daemon/internal/shared/trace"
	"github.com/chovy-ai/batonai/shared/handshake"
)

// Location supplies the daemon's runtime and log directories.
type Location interface {
	Run() string
	Logs() string
}

type exitSink struct {
	sink        process.Sink
	traceParent string
}

// Manager associates each daemon execution with its own result sink.
type Manager struct {
	location    Location
	ids         idgen.Generator
	tracer      trace.Tracer
	logger      *slog.Logger
	mu          sync.Mutex
	sequence    uint64
	pending     map[uint64]chan response
	sinks       map[string]exitSink
	input       *os.File
	output      *os.File
	rights      *net.UnixConn
	decoder     *json.Decoder
	peer        *os.Process
	done        chan struct{}
	stopping    bool
	consumeOnce sync.Once
	receiveErr  error
}

// ProviderSet binds the process-management contract to the daemon's supervisor.
var ProviderSet = wire.NewSet(New, wire.Bind(new(process.Manager), new(*Manager)))

var (
	_ process.Manager   = (*Manager)(nil)
	_ lifecycle.Starter = (*Manager)(nil)
	_ lifecycle.Runner  = (*Manager)(nil)
	_ lifecycle.Stopper = (*Manager)(nil)
)

// New assembles a manager before any resources are allocated.
func New(location Location, ids idgen.Generator, tracer trace.Tracer, logger *slog.Logger) *Manager {
	return &Manager{
		location: location, ids: ids, tracer: tracer, logger: logger.With("module", "process"),
		pending: make(map[uint64]chan response), sinks: make(map[string]exitSink), done: make(chan struct{}),
	}
}

// Starting verifies the supervisor handshake before the daemon accepts work.
func (m *Manager) Starting(ctx context.Context) error {
	if err := m.startSupervisor(ctx); err != nil {
		return &handshake.ProcessError{Reason: handshake.ProcessUnavailable, Err: err}
	}
	return nil
}

// Running dispatches replies and exits until the child supervisor terminates.
func (m *Manager) Running(ctx context.Context) error {
	m.consume(ctx)
	<-m.done
	return m.receiveErr
}

// Stopping closes the command pipe and waits for child groups to be terminated.
func (m *Manager) Stopping(ctx context.Context, _ error) error {
	m.mu.Lock()
	m.stopping = true
	err := errors.Join(m.input.Close(), m.rights.Close())
	m.mu.Unlock()
	m.consume(ctx)
	select {
	case <-m.done:
		if err != nil {
			return fmt.Errorf("close supervisor command pipe: %w", err)
		}
		return m.receiveErr
	case <-ctx.Done():
		return fmt.Errorf("wait for supervisor cleanup: %w", errors.Join(err, ctx.Err()))
	}
}

// Start starts one execution and registers the caller's sink before dispatch. With Spec.Stdio
// the daemon creates the pipes, passes the child's ends to the supervisor and returns its own.
func (m *Manager) Start(ctx context.Context, spec *process.Spec, sink process.Sink) (process.Handle, error) {
	if store.InWriteTx(ctx) {
		return process.Handle{}, fmt.Errorf("start process: %w", store.ErrInWriteTx)
	}
	if spec == nil || sink == nil {
		return process.Handle{}, errors.New("execution specification and exit sink are required")
	}
	id, err := m.ids.New()
	if err != nil {
		return process.Handle{}, fmt.Errorf("assign execution ID: %w", err)
	}
	executionID := id.String()
	var child, parent []*os.File
	if spec.Stdio {
		if child, parent, err = stdioPipes(); err != nil {
			return process.Handle{}, err
		}
	}
	m.mu.Lock()
	m.sinks[executionID] = exitSink{sink: sink, traceParent: trace.Parent(ctx)}
	m.mu.Unlock()
	err = m.request(ctx, command{ExecutionID: executionID, Spec: spec, TraceParent: trace.Parent(ctx)}, child)
	if closeErr := closeFiles(child); closeErr != nil && err == nil {
		m.logger.WarnContext(ctx, "close child stdio copies failed", "execution_id", executionID, "error", closeErr)
	}
	if err != nil {
		m.abandon(ctx, executionID)
		return process.Handle{}, errors.Join(err, closeFiles(parent))
	}
	handle := process.Handle{ID: executionID}
	if spec.Stdio {
		handle.Stdin, handle.Stdout, handle.Stderr = parent[0], parent[1], parent[2]
	}
	return handle, nil
}

// Signal delivers a signal to the execution group.
func (m *Manager) Signal(ctx context.Context, executionID string, signal process.Signal) error {
	if store.InWriteTx(ctx) {
		return fmt.Errorf("signal process: %w", store.ErrInWriteTx)
	}
	return m.request(ctx, command{ExecutionID: executionID, Signal: signal}, nil)
}

// abandon forgets a failed start and stops the execution if cancellation raced the supervisor.
func (m *Manager) abandon(ctx context.Context, executionID string) {
	m.mu.Lock()
	delete(m.sinks, executionID)
	m.mu.Unlock()
	if ctx.Err() == nil {
		return
	}
	cancelCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), time.Second)
	defer cancel()
	if signalErr := m.Signal(cancelCtx, executionID, syscall.SIGTERM); signalErr != nil {
		m.logger.WarnContext(ctx, "stop cancelled execution failed", "execution_id", executionID, "error", signalErr)
	}
}

func (m *Manager) startSupervisor(ctx context.Context) error {
	executable, err := os.Executable()
	if err != nil {
		return fmt.Errorf("find supervisor executable: %w", err)
	}
	if err := m.launch(executable); err != nil {
		return err
	}
	deadline, hasDeadline := ctx.Deadline()
	if hasDeadline {
		if err := m.output.SetReadDeadline(deadline); err != nil {
			return m.failStartup(fmt.Errorf("bound supervisor handshake: %w", err))
		}
	}
	var ready response
	if err := m.decoder.Decode(&ready); err != nil {
		return m.failStartup(fmt.Errorf("read supervisor handshake: %w", err))
	}
	if !ready.Ready {
		return m.failStartup(fmt.Errorf("supervisor refused startup: %s", ready.Msg))
	}
	if err := m.output.SetReadDeadline(time.Time{}); err != nil {
		return m.failStartup(fmt.Errorf("clear supervisor deadline: %w", err))
	}
	return nil
}

func (m *Manager) launch(executable string) error {
	readCmd, writeCmd, err := os.Pipe()
	if err != nil {
		return fmt.Errorf("open supervisor command pipe: %w", err)
	}
	readReply, writeReply, err := os.Pipe()
	if err != nil {
		return errors.Join(err, readCmd.Close(), writeCmd.Close())
	}
	rights, peerRights, err := socketPair()
	if err != nil {
		return errors.Join(err, readCmd.Close(), writeCmd.Close(), readReply.Close(), writeReply.Close())
	}
	peer, startErr := proc.Start(executable, []string{SupervisorCommand, m.location.Run(), m.location.Logs()}, proc.ChildEnv(os.Environ(), ""), "",
		[]*os.File{readCmd, writeReply, os.Stderr, peerRights})
	closeErr := errors.Join(readCmd.Close(), writeReply.Close(), peerRights.Close())
	if startErr != nil {
		return fmt.Errorf("launch supervisor: %w", errors.Join(startErr, closeErr, writeCmd.Close(), readReply.Close(), rights.Close()))
	}
	m.peer, m.input, m.output, m.rights, m.decoder = peer, writeCmd, readReply, rights, json.NewDecoder(readReply)
	if closeErr != nil {
		return m.failStartup(fmt.Errorf("close copied supervisor pipes: %w", closeErr))
	}
	return nil
}

func (m *Manager) failStartup(err error) error {
	shutdown := errors.Join(m.input.Close(), m.output.Close(), m.rights.Close())
	_, waitErr := m.peer.Wait()
	return errors.Join(err, shutdown, waitErr)
}

func (m *Manager) consume(ctx context.Context) {
	m.consumeOnce.Do(func() {
		safego.Go(func() {
			m.receiveErr = m.receive(ctx)
			close(m.done)
		}, func(recovered any) {
			m.receiveErr = safego.Recovered(recovered)
			close(m.done)
		})
	})
}

func (m *Manager) receive(ctx context.Context) (err error) {
	defer func() {
		state, waitErr := m.peer.Wait()
		if waitErr == nil && !state.Success() {
			waitErr = fmt.Errorf("supervisor exited with %s", state)
		}
		err = errors.Join(err, waitErr, m.output.Close())
	}()
	for {
		var reply response
		if err := m.decoder.Decode(&reply); err != nil {
			if errors.Is(err, os.ErrClosed) || ctx.Err() != nil {
				return nil
			}
			return fmt.Errorf("read supervisor response: %w", err)
		}
		m.dispatch(ctx, reply)
	}
}

func (m *Manager) dispatch(ctx context.Context, reply response) {
	m.mu.Lock()
	pending := m.pending[reply.Seq]
	sink := m.sinks[reply.ExecutionID]
	if reply.Exit != nil {
		delete(m.sinks, reply.ExecutionID)
	}
	m.mu.Unlock()
	if pending != nil {
		pending <- reply
	}
	if reply.Exit != nil && sink.sink != nil {
		headers := http.Header{"Traceparent": {sink.traceParent}}
		safego.Go(func() {
			callbackCtx, span := m.tracer.Start(context.WithoutCancel(ctx), "execution exit", headers)
			defer span.End()
			if err := sink.sink.OnExit(callbackCtx, reply.ExecutionID, *reply.Exit); err != nil {
				m.logger.WarnContext(callbackCtx, "execution exit callback failed", "execution_id", reply.ExecutionID, "error", err)
			}
		}, func(recovered any) {
			failure := safego.Recovered(recovered)
			m.logger.ErrorContext(ctx, "execution exit callback panicked", "execution_id", reply.ExecutionID, "error", failure, "stack", string(failure.Stack))
		})
	}
}

func (m *Manager) request(ctx context.Context, value command, files []*os.File) error {
	wait := make(chan response, 1)
	if err := m.send(ctx, &value, files, wait); err != nil {
		return err
	}
	defer func() {
		m.mu.Lock()
		delete(m.pending, value.Seq)
		m.mu.Unlock()
	}()
	select {
	case reply := <-wait:
		if reply.Msg != "" {
			return errors.New(reply.Msg)
		}
		return nil
	case <-ctx.Done():
		return fmt.Errorf("wait for supervisor response: %w", ctx.Err())
	case <-m.done:
		return errors.New("process supervisor stopped")
	}
}

func (m *Manager) send(ctx context.Context, value *command, files []*os.File, wait chan response) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	if m.stopping || m.input == nil {
		return errors.New("process supervisor unavailable")
	}
	if err := ctx.Err(); err != nil {
		return fmt.Errorf("submit process command: %w", err)
	}
	if files != nil {
		if err := sendFiles(m.rights, value.ExecutionID, files); err != nil {
			return err
		}
	}
	m.sequence++
	value.Seq = m.sequence
	if err := json.NewEncoder(m.input).Encode(value); err != nil {
		return fmt.Errorf("send supervisor command: %w", err)
	}
	m.pending[value.Seq] = wait
	return nil
}
