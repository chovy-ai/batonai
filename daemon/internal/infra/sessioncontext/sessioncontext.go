// Package sessioncontext exposes model-facing session reading and durable input submission.
// Callers enforce authorization. Reads have no side effects; writes join the caller's
// transaction and deliver provider work only after commit. Calls may run concurrently.
package sessioncontext

import (
	"context"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	"github.com/chovy-ai/batonai/shared/errs"
)

// Limits bound model-facing result, detail and page sizes.
const (
	MaxResultBytes = 64 * 1024
	MaxDetailBytes = 16 * 1024
	MaxSteps       = 50
)

// Read failures identify missing turns and steps.
var (
	ErrTurnNotFound = errs.New(215001, "session_turn_not_found", "session turn was not found")
	ErrStepNotFound = errs.New(215002, "session_step_not_found", "session step was not found")
)

// Service reads provider-neutral results and steps and sends owner-neutral input.
// Failures preserve their underlying cause. Context is never returned by queue resources.
//
//go:generate go tool mockgen -destination=sessioncontexttest/mock.go -package=sessioncontexttest github.com/chovy-ai/batonai/daemon/internal/infra/sessioncontext Service
type Service interface {
	ReadResult(context.Context, string, string) (Result, error)
	ListSteps(context.Context, string, string, string, int32) (StepPage, error)
	ReadStep(context.Context, string, string) (StepDetail, error)
	Send(context.Context, string, *SendInput) (SendResult, error)
	Amend(context.Context, string, string, *SendInput) (bool, error)
	Withdraw(context.Context, string, string) (bool, error)
}

// Result contains the final assistant text and the turn outcome.
type Result struct {
	Status agentrun.TurnStatus `json:"status"`
	Error  *agentrun.Reason    `json:"error,omitempty"`
	Text   string              `json:"text"`
}

// Step is a top-level command, file-change or tool-call locator.
type Step struct {
	ID       string              `json:"step_id"`
	Kind     agentrun.ItemKind   `json:"kind"`
	Status   agentrun.ItemStatus `json:"status"`
	Command  string              `json:"command,omitempty"`
	ExitCode *int                `json:"exit_code,omitempty"`
	Paths    []string            `json:"paths,omitempty"`
	Tool     string              `json:"tool,omitempty"`
}

// StepPage preserves event order and an exclusive continuation cursor.
type StepPage struct {
	Steps     []Step `json:"steps"`
	NextAfter string `json:"next_after,omitempty"`
}

// StepDetail contains bounded content for a selected step.
type StepDetail struct {
	Step
	Output  string              `json:"output,omitempty"`
	Input   string              `json:"input,omitempty"`
	Result  string              `json:"result,omitempty"`
	Changes []agentrun.FileEdit `json:"changes,omitempty"`
}

// SendInput separates visible input from model-only context.
type SendInput struct {
	Text           string
	Files          []agentrun.FileRef
	Paths          []agentrun.PathRef
	Kind           string
	Context        string
	PermissionMode string
	HoldReason     *errs.Error
}

// SendResult identifies durable acceptance and an optional dispatched turn.
type SendResult struct {
	SubmissionID string
	TurnID       string
}
