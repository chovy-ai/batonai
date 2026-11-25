// Package route defines pure Connect and HTTP route descriptors shared by modules and gateway/server.
package route

import (
	"net/http"

	"connectrpc.com/connect"
)

// Connect mounts one generated Connect service handler with shared server options.
type Connect func(opts ...connect.HandlerOption) (string, http.Handler)

// HTTP mounts one non-Connect HTTP handler on the daemon mux.
type HTTP struct {
	Pattern string
	Handler http.HandlerFunc
	// FileKey accepts an HMAC-signed file query token instead of the Bearer header.
	FileKey bool
}
