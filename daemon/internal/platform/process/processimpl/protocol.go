package processimpl

import "github.com/chovy-ai/batonai/daemon/internal/platform/process"

// SupervisorCommand is the daemon's private self-exec entry point.
const SupervisorCommand = "__process-supervisor"

// command carries one start request or one signal request for an existing group. Before a
// command that starts a child with stdio, the daemon sends the child's stdin, stdout and stderr
// descriptors over the rights socket with SCM_RIGHTS, tagged with the execution ID (rights.go).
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
