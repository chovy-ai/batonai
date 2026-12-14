// Package daemonproxyimpl reverse-proxies local daemon Connect RPCs, business /stream WebSockets,
// and forwards main-process NativeRequests to the server.
package daemonproxyimpl

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"log/slog"
	"net/http"
	"net/textproto"
	"strings"
	"sync"
	"sync/atomic"

	"github.com/chovy-ai/batonai/sandboxes/internal/agent"
	"github.com/chovy-ai/batonai/sandboxes/internal/agent/daemonproxy"
	"github.com/chovy-ai/batonai/sandboxes/internal/runtime"
	"github.com/chovy-ai/batonai/shared/envelope"
	"github.com/chovy-ai/batonai/shared/errs"
)

const routeBase = "/agent/v1/daemon"

// Proxy reverse-proxies authenticated server calls to the local daemon without inspecting payloads.
type Proxy struct {
	provider   daemonproxy.InstanceProvider
	onActivity func(daemonproxy.Activity)
	logger     *slog.Logger

	draining      atomic.Bool
	activeStreams atomic.Int32
	activeRPCs    atomic.Int32
}

var _ daemonproxy.Proxy = (*Proxy)(nil)

// New constructs a daemon reverse proxy.
func New(provider daemonproxy.InstanceProvider, onActivity func(daemonproxy.Activity), logger *slog.Logger) *Proxy {
	if logger == nil {
		logger = slog.New(slog.DiscardHandler)
	}
	return &Proxy{
		provider:   provider,
		onActivity: onActivity,
		logger:     logger.With("module", "daemonproxy"),
	}
}

// SetDraining toggles rejection of new streams and turn-creating RPCs (§9.11.5).
func (p *Proxy) SetDraining(draining bool) {
	p.draining.Store(draining)
}

// Activity returns the current counts of active proxied streams and in-flight RPCs.
func (p *Proxy) Activity() daemonproxy.Activity {
	return daemonproxy.Activity{
		ActiveStreams: int(p.activeStreams.Load()),
		ActiveRPCs:    int(p.activeRPCs.Load()),
	}
}

// ServeHTTP dispatches /agent/v1/daemon/* requests to either the business /stream proxy or Connect/HTTP proxy.
func (p *Proxy) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	subPath, ok := stripProxyPrefix(r.URL.Path)
	if !ok {
		http.NotFound(w, r)
		return
	}
	allowed, forbidden := classifyRoute(subPath)
	if forbidden {
		http.Error(w, "forbidden daemon route", http.StatusForbidden)
		return
	}
	if !allowed {
		http.NotFound(w, r)
		return
	}
	if subPath == "/stream" {
		p.serveStream(w, r)
		return
	}
	p.serveHTTPProxy(w, r, subPath)
}

func (p *Proxy) serveHTTPProxy(w http.ResponseWriter, r *http.Request, subPath string) {
	if p.draining.Load() && isTurnCreatingProcedure(subPath) {
		writeJSONEnvelope(w, r, http.StatusOK, runtime.ErrDraining)
		return
	}
	inst := p.provider.Current()
	if inst == nil {
		writeJSONEnvelope(w, r, http.StatusOK, agent.ErrDaemonUnavailable)
		return
	}

	p.activeRPCs.Add(1)
	p.notifyActivity()
	defer func() {
		p.activeRPCs.Add(-1)
		p.notifyActivity()
	}()

	targetURL := inst.BaseURL + subPath
	if r.URL.RawQuery != "" {
		targetURL += "?" + r.URL.RawQuery
	}
	ctx := r.Context()
	outReq, err := http.NewRequestWithContext(ctx, r.Method, targetURL, r.Body) //nolint:gosec // targetURL is bound to the local loopback daemon instance with an allowlisted subpath.
	if err != nil {
		p.logger.ErrorContext(ctx, "create proxy request failed", "path", subPath, "error", err)
		writeJSONEnvelope(w, r, http.StatusOK, errs.ErrInternal)
		return
	}
	copyProxyRequestHeaders(outReq.Header, r.Header, inst.Token)
	outReq.ContentLength = r.ContentLength

	res, err := inst.HTTPClient.Do(outReq) //nolint:gosec // Requests are forwarded exclusively to the pinned loopback daemon.
	if err != nil {
		if errors.Is(ctx.Err(), context.Canceled) {
			return
		}
		p.logger.WarnContext(ctx, "proxy request to daemon failed", "path", subPath, "error", err)
		writeJSONEnvelope(w, r, http.StatusOK, agent.ErrDaemonUnavailable)
		return
	}
	defer func(reqCtx context.Context) {
		if closeErr := res.Body.Close(); closeErr != nil {
			p.logger.DebugContext(reqCtx, "close daemon response body", "error", closeErr)
		}
	}(ctx)

	copyProxyResponseHeaders(w.Header(), res.Header)
	w.WriteHeader(res.StatusCode)
	if _, copyErr := io.Copy(w, res.Body); copyErr != nil && !errors.Is(ctx.Err(), context.Canceled) {
		p.logger.DebugContext(ctx, "copy daemon response body", "path", subPath, "error", copyErr)
	}
}

func (p *Proxy) notifyActivity() {
	if p.onActivity != nil {
		p.onActivity(p.Activity())
	}
}

func stripProxyPrefix(path string) (string, bool) {
	if !strings.HasPrefix(path, routeBase+"/") {
		return "", false
	}
	sub := strings.TrimPrefix(path, routeBase)
	if sub == "" || !strings.HasPrefix(sub, "/") {
		return "", false
	}
	return sub, true
}

func classifyRoute(subPath string) (allowed, forbidden bool) {
	if subPath == "/stream" {
		return true, false
	}
	if subPath == "/files" || strings.HasPrefix(subPath, "/files/") {
		return true, false
	}
	if strings.HasPrefix(subPath, "/batonai.lab.") || strings.HasPrefix(subPath, "/grpc.reflection.") {
		return false, true
	}
	if service, ok := strings.CutPrefix(subPath, "/batonai.executor.v1."); ok {
		return classifyExecutorRoute(service)
	}
	if !strings.HasPrefix(subPath, "/batonai.daemon.v1.") {
		return false, false
	}
	service := strings.TrimPrefix(subPath, "/batonai.daemon.v1.")
	serviceName, method, hasMethod := strings.Cut(service, "/")
	if !hasMethod || method == "" || strings.Contains(method, "/") {
		return false, false
	}
	if strings.HasSuffix(serviceName, "ToolService") {
		return false, true
	}
	return true, false
}

func classifyExecutorRoute(service string) (allowed, forbidden bool) {
	serviceName, method, hasMethod := strings.Cut(service, "/")
	if !hasMethod || method == "" || strings.Contains(method, "/") {
		return false, false
	}
	switch serviceName {
	case "ExecutorService":
		// Local-only executor reporting/status methods must never be exposed externally (§5.4).
		if method == "GetStatus" || method == "StreamEvents" || method == "AckEvents" {
			return false, true
		}
		return true, false
	case "ProviderAuthService":
		return true, false
	default:
		return false, false
	}
}

func isTurnCreatingProcedure(subPath string) bool {
	switch subPath {
	case "/batonai.daemon.v1.AgentConversationService/CreateConversation",
		"/batonai.daemon.v1.AgentConversationService/CompactConversation",
		"/batonai.daemon.v1.AgentConversationService/Submit",
		"/batonai.daemon.v1.AgentConversationService/Steer",
		"/batonai.executor.v1.ExecutorService/Open",
		"/batonai.executor.v1.ExecutorService/Send":
		return true
	default:
		return false
	}
}

func copyProxyRequestHeaders(dst, src http.Header, daemonToken string) {
	hopByHop := connectionHopHeaders(src)
	for key, values := range src {
		canonical := textproto.CanonicalMIMEHeaderKey(key)
		if isHopByHop(canonical) || hopByHop[canonical] {
			continue
		}
		if canonical == "Authorization" || canonical == "Origin" || canonical == "Host" {
			continue
		}
		for _, v := range values {
			dst.Add(canonical, v)
		}
	}
	dst.Set("Authorization", "Bearer "+daemonToken)
}

func copyProxyResponseHeaders(dst, src http.Header) {
	hopByHop := connectionHopHeaders(src)
	for key, values := range src {
		canonical := textproto.CanonicalMIMEHeaderKey(key)
		if isHopByHop(canonical) || hopByHop[canonical] {
			continue
		}
		for _, v := range values {
			dst.Add(canonical, v)
		}
	}
}

func connectionHopHeaders(h http.Header) map[string]bool {
	out := make(map[string]bool)
	for _, value := range h.Values("Connection") {
		for field := range strings.SplitSeq(value, ",") {
			name := textproto.CanonicalMIMEHeaderKey(strings.TrimSpace(field))
			if name != "" {
				out[name] = true
			}
		}
	}
	return out
}

func isHopByHop(canonical string) bool {
	switch canonical {
	case "Connection", "Keep-Alive", "Proxy-Authenticate", "Proxy-Authorization",
		"Te", "Trailers", "Transfer-Encoding", "Upgrade":
		return true
	default:
		return false
	}
}

func writeJSONEnvelope(w http.ResponseWriter, r *http.Request, status int, coded *errs.Error) {
	traceID := strings.TrimSpace(r.Header.Get(envelope.TraceHeader))
	w.Header().Set("Content-Type", "application/json")
	if traceID != "" {
		w.Header().Set(envelope.TraceHeader, traceID)
	}
	w.WriteHeader(status)
	payload := struct {
		Code    int32  `json:"code"`
		Msg     string `json:"msg"`
		TraceID string `json:"trace_id"`
	}{
		Code:    coded.Code(),
		Msg:     coded.Error(),
		TraceID: traceID,
	}
	if err := json.NewEncoder(w).Encode(payload); err != nil {
		return
	}
}

// safeConn serializes concurrent WebSocket writes on a gorilla/websocket connection.
type safeConn struct {
	mu sync.Mutex
}

func (s *safeConn) withLock(fn func() error) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	return fn()
}
