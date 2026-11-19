package processimpl

import "github.com/chovy-ai/batonai/daemon/internal/platform/process"

// SupervisorCommand is the daemon's private self-exec entry point.
const SupervisorCommand = "__process-supervisor"

type command struct {
	Seq    uint64
	ID     string
	Spec   *process.Spec
	Parent string
	Signal process.Signal
}

type response struct {
	Seq   uint64
	ID    string
	Exit  *process.ExitStatus
	Ready bool
	Error string
}
