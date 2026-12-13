package codex

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"sync"
	"sync/atomic"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun/adapterkit"
	"github.com/chovy-ai/batonai/daemon/internal/infra/process"
	"github.com/chovy-ai/batonai/daemon/internal/shared/clock"
	"github.com/chovy-ai/batonai/shared/buildinfo"
)

// codexServer is one `codex app-server` process speaking JSON-RPC 2.0 over stdio. Responses
// are paired with requests by ID; notifications and server requests go to the thread's handler.
type codexServer struct {
	child  *adapterkit.Child
	logger *slog.Logger
	redact adapterkit.Redactor
	nextID atomic.Int64

	mu      sync.Mutex
	pending map[int64]chan codexResult
	threads map[string]codexThreadHandler
	exited  bool
	exitErr error
	done    chan struct{}
}

type codexResult struct {
	result json.RawMessage
	err    error
}

// codexThreadHandler receives one thread's notifications and server requests on the reader
// goroutine; exited is called once when the app-server ends.
type codexThreadHandler interface {
	notify(method string, params json.RawMessage)
	request(id json.RawMessage, method string, params json.RawMessage)
	serverExited(err error)
}

type codexMessage struct {
	ID     json.RawMessage `json:"id,omitempty"`
	Method string          `json:"method,omitempty"`
	Params json.RawMessage `json:"params,omitempty"`
	Result json.RawMessage `json:"result,omitempty"`
	Error  *codexRPCError  `json:"error,omitempty"`
}

type codexRPCError struct {
	Code    int    `json:"code"`
	Message string `json:"message"`
}

func (e *codexRPCError) Error() string {
	return fmt.Sprintf("codex rpc error %d: %s", e.Code, e.Message)
}

// startCodexServer launches the app-server and completes the initialize handshake.
func startCodexServer(ctx context.Context, procs process.Manager, clk clock.Clock, spec *process.Spec, logger *slog.Logger, release func(), redact adapterkit.Redactor) (*codexServer, error) {
	s := &codexServer{
		logger: logger, redact: redact, pending: make(map[int64]chan codexResult), threads: make(map[string]codexThreadHandler),
		done: make(chan struct{}),
	}
	c, err := adapterkit.StartChild(ctx, procs, clk, spec, adapterkit.ChildHooks{
		OnLine: s.dispatch, OnExit: s.exit, OnPanic: func(err error) { s.exit(adapterkit.ChildExit{ReadErr: err}) }, OnStopped: release, Redact: redact,
	})
	if err != nil {
		return nil, &agentrun.FailureError{Reason: agentrun.FailureTransport, Err: err}
	}
	s.child = c
	_, err = s.call(ctx, "initialize", map[string]any{
		"clientInfo":   map[string]any{"name": "batonai", "title": "BatonAI", "version": buildinfo.Version},
		"capabilities": map[string]any{"experimentalApi": true},
	})
	if err == nil {
		err = s.notifyServer("initialized", nil)
	}
	if err != nil {
		return nil, errors.Join(fmt.Errorf("initialize codex app-server: %w", err), s.stop(context.WithoutCancel(ctx)))
	}
	return s, nil
}

// call sends a request and waits for its response.
func (s *codexServer) call(ctx context.Context, method string, params any) (json.RawMessage, error) {
	id := s.nextID.Add(1)
	wait := make(chan codexResult, 1)
	s.mu.Lock()
	if s.exited {
		err := s.exitErr
		s.mu.Unlock()
		return nil, &agentrun.FailureError{Reason: agentrun.FailureTransport, Err: fmt.Errorf("codex app-server exited: %w", err)}
	}
	s.pending[id] = wait
	s.mu.Unlock()
	if err := s.child.Write(map[string]any{"jsonrpc": "2.0", "id": id, "method": method, "params": params}); err != nil {
		s.drop(id)
		return nil, &agentrun.FailureError{Reason: agentrun.FailureTransport, Err: err}
	}
	select {
	case r := <-wait:
		if r.err != nil {
			return nil, fmt.Errorf("call %s: %w", method, r.err)
		}
		return r.result, nil
	case <-ctx.Done():
		s.drop(id)
		return nil, fmt.Errorf("call %s: %w", method, ctx.Err())
	}
}

func (s *codexServer) drop(id int64) {
	s.mu.Lock()
	delete(s.pending, id)
	s.mu.Unlock()
}

func (s *codexServer) notifyServer(method string, params any) error {
	msg := map[string]any{"jsonrpc": "2.0", "method": method}
	if params != nil {
		msg["params"] = params
	}
	if err := s.child.Write(msg); err != nil {
		return &agentrun.FailureError{Reason: agentrun.FailureTransport, Err: err}
	}
	return nil
}

// reply answers a server request.
func (s *codexServer) reply(id json.RawMessage, result any) error {
	if err := s.child.Write(map[string]any{"jsonrpc": "2.0", "id": id, "result": result}); err != nil {
		return &agentrun.FailureError{Reason: agentrun.FailureTransport, Err: err}
	}
	return nil
}

func (s *codexServer) replyError(id json.RawMessage, message string) {
	err := s.child.Write(map[string]any{"jsonrpc": "2.0", "id": id, "error": map[string]any{"code": -32601, "message": message}})
	if err != nil {
		s.logger.Warn("reply to codex request", "error", err)
	}
}

func (s *codexServer) attach(thread string, h codexThreadHandler) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.exited {
		return fmt.Errorf("attach codex thread: %w", s.exitErr)
	}
	s.threads[thread] = h
	return nil
}

func (s *codexServer) detach(thread string, h codexThreadHandler) {
	s.mu.Lock()
	if s.threads[thread] == h {
		delete(s.threads, thread)
	}
	s.mu.Unlock()
}

func (s *codexServer) alive() bool {
	s.mu.Lock()
	defer s.mu.Unlock()
	return !s.exited
}

func (s *codexServer) dispatch(line []byte) {
	var m codexMessage
	if err := json.Unmarshal(line, &m); err != nil {
		s.logger.Warn("skip codex output line", "error", err, "line", adapterkit.Truncate(s.redact.Text(string(line)), 200))
		return
	}
	if m.Method == "" {
		s.onResponse(&m)
		return
	}
	var scope struct {
		ThreadID string `json:"threadId"`
	}
	if err := json.Unmarshal(m.Params, &scope); err != nil {
		scope.ThreadID = "" // params without a thread object go to no handler
	}
	s.mu.Lock()
	h := s.threads[scope.ThreadID]
	s.mu.Unlock()
	switch {
	case h != nil && m.ID != nil:
		h.request(m.ID, m.Method, m.Params)
	case h != nil:
		h.notify(m.Method, m.Params)
	case m.ID != nil:
		s.replyError(m.ID, "no client handles "+m.Method)
	default:
	}
}

func (s *codexServer) onResponse(m *codexMessage) {
	id, err := strconv.ParseInt(string(m.ID), 10, 64)
	if err != nil {
		return
	}
	s.mu.Lock()
	wait, ok := s.pending[id]
	delete(s.pending, id)
	s.mu.Unlock()
	if !ok {
		return
	}
	if m.Error != nil {
		m.Error.Message = s.redact.Text(m.Error.Message)
		wait <- codexResult{err: m.Error}
		return
	}
	wait <- codexResult{result: m.Result}
}

func (s *codexServer) exit(e adapterkit.ChildExit) {
	s.mu.Lock()
	if s.exited {
		s.mu.Unlock()
		return
	}
	s.exited, s.exitErr = true, e.Err()
	for id, wait := range s.pending {
		wait <- codexResult{err: &agentrun.FailureError{Reason: agentrun.FailureTransport, Err: s.exitErr}}
		delete(s.pending, id)
	}
	threads := make([]codexThreadHandler, 0, len(s.threads))
	for _, h := range s.threads {
		threads = append(threads, h)
	}
	s.threads = map[string]codexThreadHandler{}
	err := s.exitErr
	s.mu.Unlock()
	close(s.done)
	for _, h := range threads {
		h.serverExited(err)
	}
}

func (s *codexServer) stop(ctx context.Context) error {
	if err := s.child.Stop(ctx); err != nil {
		return fmt.Errorf("stop codex app-server: %w", err)
	}
	return nil
}

func serverArgs() []string {
	return []string{"app-server", "--listen", "stdio://", "--enable", "default_mode_request_user_input"}
}

// pathFirstEnv puts the adapterkit.Executable's directory first on PATH, so an npm-installed CLI finds the
// node it was installed with.
func pathFirstEnv(path string) []string {
	base := os.Environ()
	env := make([]string, 0, len(base))
	for _, entry := range base {
		if value, ok := strings.CutPrefix(entry, "PATH="); ok {
			entry = "PATH=" + filepath.Dir(path) + string(os.PathListSeparator) + value
		}
		env = append(env, entry)
	}
	return env
}
