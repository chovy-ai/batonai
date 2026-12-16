// Package daemonproxy defines the reverse proxy contract for the agent sandbox's executor.
package daemonproxy

import (
	"net/http"

	"github.com/chovy-ai/batonai/sandboxes/internal/agent/daemonprocess"
)

// RoutePrefix is the URL prefix under which the agent sandbox proxies the executor (§9.11.6).
const RoutePrefix = "/agent/v1/daemon/"

// Activity summarizes active proxy traffic used for idle calculation (§9.11.8).
type Activity struct {
	ActiveRPCs int
}

// InstanceProvider supplies the currently running executor instance, or nil if unavailable.
type InstanceProvider interface {
	Current() *daemonprocess.Instance
}

// Proxy serves reverse-proxied executor Connect RPCs: the read-only queries and provider login
// the server calls through the sandbox (cloud-agent-design 5.2, server-design S25).
type Proxy interface {
	http.Handler
	SetDraining(draining bool)
	Activity() Activity
}
