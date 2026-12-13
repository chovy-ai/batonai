// Package daemonproxy defines the reverse proxy and native-request bridge contracts for agent sandboxes.
package daemonproxy

import (
	"context"
	"net/http"

	"github.com/chovy-ai/batonai/sandboxes/internal/agent/daemonprocess"
	daemonv1 "github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1"
)

// RoutePrefix is the URL prefix under which the agent sandbox proxies the local daemon (§9.11.6).
const RoutePrefix = "/agent/v1/daemon/"

// Activity summarizes active proxy traffic used for idle calculation (§9.11.8).
type Activity struct {
	ActiveStreams int
	ActiveRPCs    int
}

// InstanceProvider supplies the currently running local daemon instance, or nil if unavailable.
type InstanceProvider interface {
	Current() *daemonprocess.Instance
}

// NativeReporter forwards daemon NativeRequests to the server (§9.11.6).
type NativeReporter interface {
	ReportNativeRequest(ctx context.Context, sandboxID string, req *daemonv1.NativeRequest) error
}

// Proxy serves reverse-proxied daemon Connect RPCs and business /stream connections.
type Proxy interface {
	http.Handler
	SetDraining(draining bool)
	Activity() Activity
}

// NativeBridge maintains the sandbox's main-process /stream connection to forward NativeRequests.
type NativeBridge interface {
	Start(ctx context.Context)
	NotifyDaemonReady(inst *daemonprocess.Instance)
	Stop()
}
