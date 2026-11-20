package processimpl

import "github.com/chovy-ai/batonai/daemon/internal/platform/process"

// SupervisorCommand is the daemon's private self-exec entry point.
const SupervisorCommand = "__process-supervisor"

// command carries one start request or one signal request for an existing group. Before a
// command that starts a child with stdio, the daemon sends the child's stdin, stdout and stderr
// descriptors over the rights socket with SCM_RIGHTS, tagged with the execution ID (rights.go).
type command struct {
	Seq         uint64         `json:"seq"`
	ExecutionID string         `json:"execution_id"`
	Spec        *process.Spec  `json:"spec,omitempty"`
	TraceParent string         `json:"traceparent,omitempty"`
	Signal      process.Signal `json:"signal,omitempty"`
}

type response struct {
	Seq         uint64              `json:"seq"`
	ExecutionID string              `json:"execution_id,omitempty"`
	Exit        *process.ExitStatus `json:"exit,omitempty"`
	Ready       bool                `json:"ready,omitempty"`
	Msg         string              `json:"msg,omitempty"`
}
