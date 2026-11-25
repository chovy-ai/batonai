package server

import (
	"crypto/hmac"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/hex"
	"net/http"

	"github.com/chovy-ai/batonai/daemon/internal/shared/auth"
	"github.com/chovy-ai/batonai/daemon/internal/shared/config"
	"github.com/chovy-ai/batonai/daemon/internal/shared/rpc/reply"
	"github.com/chovy-ai/batonai/daemon/internal/shared/rpc/route"
	"github.com/chovy-ai/batonai/daemon/internal/shared/safego"
	"github.com/chovy-ai/batonai/daemon/internal/shared/trace"
	"github.com/chovy-ai/batonai/shared/errs"
)

// HTTPRoute is an ordinary HTTP route with bearer or file-key authentication.
type HTTPRoute = route.HTTP

func fileRoutes(routes []route.HTTP, credentials auth.Middleware, cfg config.Values, access *accessLog) http.Handler {
	mac := hmac.New(sha256.New, []byte(cfg.Token()))
	fileKey := ""
	// The context label is shared with the renderer's WebCrypto derivation.
	if _, err := mac.Write([]byte("batonai:file")); err == nil {
		fileKey = hex.EncodeToString(mac.Sum(nil))
	}
	mux := http.NewServeMux()
	for _, route := range routes {
		mux.HandleFunc(route.Pattern, access.wrapHTTP(route.Pattern, func(w http.ResponseWriter, r *http.Request) {
			if route.FileKey {
				keys := r.URL.Query()["key"]
				if fileKey != "" && len(keys) == 1 && subtle.ConstantTimeCompare([]byte(keys[0]), []byte(fileKey)) == 1 {
					route.Handler(w, r)
					return
				}
			} else if credentials.Authorized(r) {
				route.Handler(w, r)
				return
			}
			access.writeHTTPError(w, r, http.StatusUnauthorized, errs.ErrUnauthenticated)
		}))
	}
	return auth.WrapHost(withCORS(cfg.AllowedOrigins(), mux))
}

func (a *accessLog) wrapHTTP(pattern string, next http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		ctx, span := a.tracer.Start(r.Context(), pattern, r.Header)
		defer span.End()
		ctx, result := reply.Track(ctx, a.redact)
		r = r.WithContext(ctx)
		w.Header().Set(trace.Header, trace.ID(ctx))
		start := a.clock.Now()
		defer func() {
			if recovered := recover(); recovered != nil {
				a.writeHTTPError(w, r, http.StatusInternalServerError, safego.Recovered(recovered))
			}
			attrs := []any{"method", pattern, "elapsed_ms", a.clock.Now().Sub(start).Milliseconds()}
			if result.Err != nil {
				a.recordFailure(ctx, attrs, result.Coded, result.Err)
				return
			}
			a.logger.InfoContext(ctx, "HTTP request", append(attrs, "code", 0)...)
		}()
		next(w, r)
	}
}

func (a *accessLog) writeHTTPError(w http.ResponseWriter, r *http.Request, status int, err error) {
	if writeErr := reply.HTTP(w, r, status, nil, err); writeErr != nil {
		a.logger.WarnContext(r.Context(), "write HTTP failure", "error", writeErr)
	}
}
