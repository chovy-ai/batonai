// Package sessionsync defines the contract that keeps the server in step with the executor's sessions.
//
// It relays execution events over WebSocket, hands Resume/Ack cursors back to the executor, and
// observes executor status for idle tracking.
package sessionsync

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

// Syncer streams execution events from the local executor over WebSocket to the server gateway,
// forwards Resume/Ack frames back into the executor, and reports executor status for idle tracking.
type Syncer interface {
	Start(ctx context.Context)
	MarkRegistered()
	NotifyExecutorReady(inst *daemonprocess.Instance)
	Stop()
}
