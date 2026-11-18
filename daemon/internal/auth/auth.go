// Package auth defines the loopback HTTP request authentication boundary.
package auth

import "net/http"

// Middleware validates local requests. Wrap is concurrency-safe and does not mutate the request.
// Invalid hosts return 403; invalid bearer credentials return 401. Preflight requires a valid host.
//
//go:generate go tool mockgen -destination=authtest/mock.go -package=authtest github.com/chovy-ai/batonai/daemon/internal/auth Middleware
type Middleware interface {
	Wrap(http.Handler) http.Handler
	// WrapHost applies the same loopback host/port checks to WebSocket upgrades.
	WrapHost(http.Handler) http.Handler
	// Authorized checks for exactly one valid bearer credential.
	Authorized(*http.Request) bool
}
