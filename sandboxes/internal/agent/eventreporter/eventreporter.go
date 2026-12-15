// Package eventreporter defines the WebSocket execution-event uplink and executor status observer contract.
package eventreporter

import (
	"context"

	"github.com/chovy-ai/batonai/sandboxes/internal/agent/daemonprocess"
)

// ExecutorStatus summarizes local workload reported by ExecutorService.GetStatus (§5.4).
type ExecutorStatus struct {
	RunningTurns          int
	ActiveBackgroundTasks int
	ActiveLogins          int
	UnackedEvents         int64
}

// InstanceProvider supplies the currently running local executor instance.
type InstanceProvider interface {
	Current() *daemonprocess.Instance
}

// Reporter streams execution events from the local executor over WebSocket to the server gateway,
// forwards Resume/Ack frames back into the executor, and reports executor status for idle tracking.
type Reporter interface {
	Start(ctx context.Context)
	MarkRegistered()
	NotifyExecutorReady(inst *daemonprocess.Instance)
	Stop()
}
