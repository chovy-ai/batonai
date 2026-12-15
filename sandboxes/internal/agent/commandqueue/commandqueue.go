// Package commandqueue defines the agent sandbox's local command queue, fed by server push and fallback pull.
//
// The server writes commands to conversation.command and pushes them (DeliverCommands); the sandbox
// also pulls on start, when the executor comes up and every 30 seconds (docs/domains/cloud-agent-design.md
// 7.1, C22, C25). Commands are stored in SQLite under the sandbox home, deduplicated by id, and run
// one conversation at a time in seq order. Turn commands are claimed from the server first (C23); a
// claimed turn is never run again by another executor instance (C24).
package commandqueue

import (
	"context"
	"errors"
	"fmt"

	"github.com/chovy-ai/batonai/sandboxes/internal/runtime"
)

// Command kinds written by the server's conversation module.
const (
	KindTurn                = "turn"
	KindSteer               = "steer"
	KindRespond             = "respond"
	KindInterrupt           = "interrupt"
	KindSetPermissionMode   = "set_permission_mode"
	KindStopBackgroundTasks = "stop_background_tasks"
	KindClose               = "close"
)

// Claim results returned by the server.
const (
	ClaimExecute   = "execute"
	ClaimCancelled = "cancelled"
)

// Command is one immutable server command. Payload is JSON of the executor request(s) for Kind
// without native_session_id, which comes from the command.
type Command struct {
	ID              string
	ConversationID  string
	Seq             int64
	Kind            string
	TurnID          string
	NativeSessionID string
	Payload         string
}

// ServerClient calls the server's command endpoints with the sandbox token.
type ServerClient interface {
	Pull(ctx context.Context, limit int) ([]Command, error)
	Ack(ctx context.Context, ids []string) error
	Claim(ctx context.Context, commandID, instanceID string) (string, error)
	// Fail reports that the executor rejected a claimed turn's Open or Send.
	Fail(ctx context.Context, commandID string, code int64, msg string) error
}

// ErrExecutorUnavailable means the executor is not running or did not answer; the command stays
// queued and is retried.
var ErrExecutorUnavailable = errors.New("executor unavailable")

// RejectedError is a business failure returned by the executor; retrying would not help.
type RejectedError struct {
	Code int64
	Msg  string
}

func (e *RejectedError) Error() string {
	return fmt.Sprintf("executor rejected command: code=%d msg=%s", e.Code, e.Msg)
}

// Executor runs commands against the local executor process.
type Executor interface {
	// InstanceID is the running executor instance, or "" when none is up.
	InstanceID() string
	// Run calls the executor for cmd. Errors are ErrExecutorUnavailable, *RejectedError or a
	// malformed-payload error.
	Run(ctx context.Context, cmd *Command) error
}

// Queue stores, pulls and runs commands.
type Queue interface {
	// Route mounts AgentCommandService.DeliverCommands on the sandbox HTTP server.
	Route() runtime.Route
	// Store saves commands (deduplicated by id) and returns the ids now stored.
	Store(ctx context.Context, cmds []Command) ([]string, error)
	// Start begins the pull and work loops; they wait for MarkRegistered before the first pull.
	Start(ctx context.Context)
	// MarkRegistered lets the loops run once Register succeeded, so the server has compared the
	// disk and closed conversations from a lost one before any of their commands is pulled (C27).
	MarkRegistered()
	// NotifyExecutorReady pulls and resumes work after the executor (re)starts.
	NotifyExecutorReady()
	// SetDraining stops claiming new turns; control commands still run (§9.11.5).
	SetDraining(draining bool)
	Stop()
}
