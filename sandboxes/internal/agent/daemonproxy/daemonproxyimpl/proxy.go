// Package daemonproxyimpl reverse-proxies the executor's externally allowed Connect RPCs.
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
	"sync/atomic"

	"github.com/chovy-ai/batonai/sandboxes/internal/agent"
	"github.com/chovy-ai/batonai/sandboxes/internal/agent/daemonproxy"
	"github.com/chovy-ai/batonai/sandboxes/internal/runtime"
	"github.com/chovy-ai/batonai/shared/envelope"
	"github.com/chovy-ai/batonai/shared/errs"
)

const routeBase = "/agent/v1/daemon"

// Proxy reverse-proxies authenticated server calls to the local executor without inspecting payloads.
type Proxy struct {
	provider   daemonproxy.InstanceProvider
	onActivity func(daemonproxy.Activity)
	logger     *slog.Logger

	draining   atomic.Bool
	activeRPCs atomic.Int32
}

var _ daemonproxy.Proxy = (*Proxy)(nil)

// New constructs the executor reverse proxy.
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

// SetDraining toggles rejection of turn-creating RPCs (§9.11.5).
func (p *Proxy) SetDraining(draining bool) {
	p.draining.Store(draining)
}

// Activity returns the current count of in-flight proxied RPCs.
func (p *Proxy) Activity() daemonproxy.Activity {
	return daemonproxy.Activity{ActiveRPCs: int(p.activeRPCs.Load())}
}

// ServeHTTP forwards allowed /agent/v1/daemon/* Connect requests to the executor.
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
	outReq, err := http.NewRequestWithContext(ctx, r.Method, targetURL, r.Body) //nolint:gosec // targetURL is bound to the executor instance's socket pair with an allowlisted subpath.
	if err != nil {
		p.logger.ErrorContext(ctx, "create proxy request failed", "path", subPath, "error", err)
		writeJSONEnvelope(w, r, http.StatusOK, errs.ErrInternal)
		return
	}
	copyProxyRequestHeaders(outReq.Header, r.Header, inst.Token)
	outReq.ContentLength = r.ContentLength

	res, err := inst.HTTPClient.Do(outReq) //nolint:gosec // Requests are forwarded exclusively over the executor's socket pair.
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

	if res.ContentLength > maxResponseBytes {
		p.logger.ErrorContext(ctx, "executor response too large", "path", subPath, "bytes", res.ContentLength)
		writeJSONEnvelope(w, r, http.StatusOK, agent.ErrDaemonUnavailable)
		return
	}
	copyProxyResponseHeaders(w.Header(), res.Header)
	w.WriteHeader(res.StatusCode)
	n, copyErr := io.Copy(w, io.LimitReader(res.Body, maxResponseBytes+1))
	if copyErr != nil && !errors.Is(ctx.Err(), context.Canceled) {
		p.logger.DebugContext(ctx, "copy daemon response body", "path", subPath, "error", copyErr)
	}
	if n > maxResponseBytes {
		// The status line is gone; abort the response so the server sees a failed call rather
		// than a truncated body.
		p.logger.ErrorContext(ctx, "executor response too large", "path", subPath, "bytes", n)
		panic(http.ErrAbortHandler)
	}
}

// maxResponseBytes bounds a forwarded executor response. The executor runs as the agent user, so
// its responses are external input (architecture §9.11.10); the forwarded calls (models, probes,
// titles, provider login) are small.
const maxResponseBytes = 4 << 20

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
	if strings.HasPrefix(subPath, "/batonai.lab.") || strings.HasPrefix(subPath, "/grpc.reflection.") {
		return false, true
	}
	service, ok := strings.CutPrefix(subPath, "/batonai.executor.v1.")
	if !ok {
		return false, false
	}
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
	case "/batonai.executor.v1.ExecutorService/Open",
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
