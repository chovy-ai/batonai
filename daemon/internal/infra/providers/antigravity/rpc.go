package antigravity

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

// acpServer is one `agy acp --stdio` process speaking JSON-RPC 2.0 over stdio.
// Responses are paired with requests by ID; notifications and server requests route by sessionId.
type acpServer struct {
	child  *adapterkit.Child
	logger *slog.Logger
	redact adapterkit.Redactor
	nextID atomic.Int64

	mu       sync.Mutex
	pending  map[int64]chan acpResult
	sessions map[string]acpSessionHandler
	exited   bool
	exitErr  error
	done     chan struct{}
}

type acpResult struct {
	result json.RawMessage
	err    error
}

// acpSessionHandler receives one session's notifications and server requests on the reader
// goroutine; serverExited is called once when the ACP server process ends.
type acpSessionHandler interface {
	notify(method string, params json.RawMessage)
	request(id json.RawMessage, method string, params json.RawMessage)
	serverExited(err error)
}

type acpMessage struct {
	ID     json.RawMessage `json:"id,omitempty"`
	Method string          `json:"method,omitempty"`
	Params json.RawMessage `json:"params,omitempty"`
	Result json.RawMessage `json:"result,omitempty"`
	Error  *acpRPCError    `json:"error,omitempty"`
}

type acpRPCError struct {
	Code    int    `json:"code"`
	Message string `json:"message"`
}

func (e *acpRPCError) Error() string {
	return fmt.Sprintf("antigravity rpc error %d: %s", e.Code, e.Message)
}

// startACPServer launches `agy acp --stdio` and completes the ACP initialize handshake.
func startACPServer(ctx context.Context, procs process.Manager, clk clock.Clock, spec *process.Spec, logger *slog.Logger, release func(), redact adapterkit.Redactor) (*acpServer, error) {
	s := &acpServer{
		logger:   logger,
		redact:   redact,
		pending:  make(map[int64]chan acpResult),
		sessions: make(map[string]acpSessionHandler),
		done:     make(chan struct{}),
	}
	c, err := adapterkit.StartChild(ctx, procs, clk, spec, adapterkit.ChildHooks{
		OnLine:    s.dispatch,
		OnExit:    s.exit,
		OnPanic:   func(err error) { s.exit(adapterkit.ChildExit{ReadErr: err}) },
		OnStopped: release,
		Redact:    redact,
	})
	if err != nil {
		return nil, &agentrun.FailureError{Reason: agentrun.FailureTransport, Err: err}
	}
	s.child = c
	_, err = s.call(ctx, "initialize", map[string]any{
		"protocolVersion":    1,
		"clientCapabilities": map[string]any{},
		"clientInfo": map[string]any{
			"name":    "batonai",
			"title":   "BatonAI",
			"version": buildinfo.Version,
		},
	})
	if err != nil {
		return nil, errors.Join(fmt.Errorf("initialize antigravity acp server: %w", err), s.stop(context.WithoutCancel(ctx)))
	}
	return s, nil
}

// call sends a JSON-RPC request and waits for its response.
func (s *acpServer) call(ctx context.Context, method string, params any) (json.RawMessage, error) {
	id := s.nextID.Add(1)
	wait := make(chan acpResult, 1)
	s.mu.Lock()
	if s.exited {
		err := s.exitErr
		s.mu.Unlock()
		return nil, &agentrun.FailureError{Reason: agentrun.FailureTransport, Err: fmt.Errorf("antigravity acp server exited: %w", err)}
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

func (s *acpServer) drop(id int64) {
	s.mu.Lock()
	delete(s.pending, id)
	s.mu.Unlock()
}

func (s *acpServer) notifyServer(method string, params any) error {
	msg := map[string]any{"jsonrpc": "2.0", "method": method}
	if params != nil {
		msg["params"] = params
	}
	if err := s.child.Write(msg); err != nil {
		return &agentrun.FailureError{Reason: agentrun.FailureTransport, Err: err}
	}
	return nil
}

// reply answers a server-initiated JSON-RPC request.
func (s *acpServer) reply(id json.RawMessage, result any) error {
	if err := s.child.Write(map[string]any{"jsonrpc": "2.0", "id": id, "result": result}); err != nil {
		return &agentrun.FailureError{Reason: agentrun.FailureTransport, Err: err}
	}
	return nil
}

func (s *acpServer) replyError(id json.RawMessage, message string) {
	err := s.child.Write(map[string]any{"jsonrpc": "2.0", "id": id, "error": map[string]any{"code": -32601, "message": message}})
	if err != nil {
		s.logger.Warn("reply to antigravity request", "error", err)
	}
}

func (s *acpServer) attach(sessionID string, h acpSessionHandler) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.exited {
		return fmt.Errorf("attach antigravity session: %w", s.exitErr)
	}
	s.sessions[sessionID] = h
	return nil
}

func (s *acpServer) detach(sessionID string, h acpSessionHandler) {
	s.mu.Lock()
	if s.sessions[sessionID] == h {
		delete(s.sessions, sessionID)
	}
	s.mu.Unlock()
}

func (s *acpServer) alive() bool {
	s.mu.Lock()
	defer s.mu.Unlock()
	return !s.exited
}

func (s *acpServer) dispatch(line []byte) {
	var m acpMessage
	if err := json.Unmarshal(line, &m); err != nil {
		s.logger.Warn("skip antigravity output line", "error", err, "line", adapterkit.Truncate(s.redact.Text(string(line)), 200))
		return
	}
	if m.Method == "" {
		s.onResponse(&m)
		return
	}
	var scope struct {
		SessionID string `json:"sessionId"`
	}
	if err := json.Unmarshal(m.Params, &scope); err != nil {
		scope.SessionID = ""
	}
	s.mu.Lock()
	h := s.sessions[scope.SessionID]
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

func (s *acpServer) onResponse(m *acpMessage) {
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
		wait <- acpResult{err: m.Error}
		return
	}
	wait <- acpResult{result: m.Result}
}

func (s *acpServer) exit(e adapterkit.ChildExit) {
	s.mu.Lock()
	if s.exited {
		s.mu.Unlock()
		return
	}
	s.exited, s.exitErr = true, e.Err()
	for id, wait := range s.pending {
		wait <- acpResult{err: &agentrun.FailureError{Reason: agentrun.FailureTransport, Err: s.exitErr}}
		delete(s.pending, id)
	}
	handlers := make([]acpSessionHandler, 0, len(s.sessions))
	for _, h := range s.sessions {
		handlers = append(handlers, h)
	}
	s.sessions = map[string]acpSessionHandler{}
	err := s.exitErr
	s.mu.Unlock()
	close(s.done)
	for _, h := range handlers {
		h.serverExited(err)
	}
}

func (s *acpServer) stop(ctx context.Context) error {
	if err := s.child.Stop(ctx); err != nil {
		return fmt.Errorf("stop antigravity acp server: %w", err)
	}
	return nil
}

func serverArgs() []string {
	return []string{"acp", "--stdio"}
}

// pathFirstEnv puts the executable's directory first on PATH so child scripts resolve sibling binaries.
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
