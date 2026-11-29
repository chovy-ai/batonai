// Package task owns assignment rounds, question routing, grants and parent wakeups.
package task

import (
	"context"
	"fmt"
	"log/slog"
	"strings"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/modules/delegation/contract"
	"github.com/chovy-ai/batonai/daemon/internal/shared/clock"
	"github.com/chovy-ai/batonai/shared/errs"
)

// Record retains task identity; all conversation content remains in the runtime.
type (
	Record struct {
		ID, ParentID, TargetKind, TargetID, Title string
		CreatedAt                                 time.Time
	}
	// Round tracks exactly one message assigned by the parent and optional crash continuation.
	Round struct {
		TaskID                                 string
		Number                                 int64
		SubmissionID, TurnID, Status           string
		Continued                              bool
		ContinueSubmissionID, WakeSubmissionID string
		ReportedAt                             *time.Time
		CreatedAt, UpdatedAt                   time.Time
	}
	// Question records where a child's original question is being handled.
	Question struct {
		TaskID, InteractionID, Route, Reason, SubmissionID, ParentTurnID, Note, AnsweredBy string
		CreatedAt, UpdatedAt                                                               time.Time
	}
	// Grant is a parent-scoped approval class.
	Grant struct {
		ParentID, Action, Pattern string
		CreatedAt                 time.Time
	}
	// Repo is the transactional storage owned exclusively by this module.
	Repo interface {
		InsertTask(context.Context, *Record) error
		Task(context.Context, string) (Record, error)
		Tasks(context.Context) ([]Record, error)
		DeleteTask(context.Context, string) error
		DeleteGrants(context.Context, string) error
		Rounds(context.Context, string) ([]Round, error)
		SaveRound(context.Context, *Round) error
		Questions(context.Context, string) ([]Question, error)
		SaveQuestion(context.Context, *Question) error
		Grants(context.Context, string) ([]Grant, error)
		SaveGrant(context.Context, Grant) error
		GrantUses(context.Context, string) ([]contract.GrantUse, error)
		SaveGrantUse(context.Context, string, contract.GrantUse) error
	}
)

// Tx schedules side effects outside the outermost writer transaction.
type (
	Tx interface {
		InTx(context.Context, func(context.Context) error) error
		AfterCommit(context.Context, func(context.Context))
	}
	// Runtime supplies session-neutral durable reads and immutable child entries.
	Runtime interface {
		Get(context.Context, string) (contract.Session, error)
		ReadTurn(context.Context, string, string) (contract.TurnContent, error)
		ListTurns(context.Context, string, int64, int32) (contract.TurnPage, error)
		GetQueue(context.Context, string) (contract.QueueContent, error)
		AddChildEntry(context.Context, string, string) error
	}
)

// Context supplies provider-facing reading and sending without owning business policy.
type Context interface {
	ReadResult(context.Context, string, string) (contract.Result, error)
	ListSteps(context.Context, string, string, string, int32) (contract.StepPage, error)
	ReadStep(context.Context, string, string) (contract.StepDetail, error)
	Send(context.Context, string, *contract.ContextInput) (contract.ContextResult, error)
	Amend(context.Context, string, string, *contract.ContextInput) (bool, error)
	Withdraw(context.Context, string, string) (bool, error)
}

// OwnerState includes the owner-specific archive and delegation rules.
type (
	OwnerState struct {
		Owner       contract.Owner
		Name        string
		Archived    bool
		CanDelegate bool
	}
	// Owners isolates both session module contracts and provider catalog IO.
	Owners interface {
		State(context.Context, *contract.Session) (OwnerState, error)
		Targets(context.Context) ([]contract.Target, error)
		Target(context.Context, string, string) (contract.Target, error)
		Create(context.Context, *contract.Session, *contract.CreateInput) (string, error)
		Answer(context.Context, *contract.Session, string, string, string) error
		Cancel(context.Context, *contract.Session, string) error
		UpdateQueue(context.Context, *contract.Session, *contract.QueueAction) error
		Delete(context.Context, *contract.Session) error
	}
)

// Tokens verifies the signed runtime session identity.
type (
	Tokens interface{ Verify(string, string) bool }
	// Jobs serializes notification processing by parent session.
	Jobs interface {
		Enqueue(string, func(context.Context) error)
	}
	// Publisher emits a full task state after commit.
	Publisher interface {
		Publish(context.Context, *contract.TaskState)
	}
	// Manager coordinates delegation without a resident loop.
	Manager struct {
		repo      Repo
		tx        Tx
		runtime   Runtime
		context   Context
		owners    Owners
		tokens    Tokens
		jobs      Jobs
		publisher Publisher
		clock     clock.Clock
		logger    *slog.Logger
	}
)

// New assembles the business object from ports; it performs no IO.
func New(repo Repo, tx Tx, rt Runtime, sc Context, owners Owners, tokens Tokens, jobs Jobs, publisher Publisher, clk clock.Clock, logger *slog.Logger) *Manager {
	return &Manager{repo, tx, rt, sc, owners, tokens, jobs, publisher, clk, logger}
}

var _ contract.Service = (*Manager)(nil)

// Targets lists available providers and active agents outside a transaction.
func (m *Manager) Targets(ctx context.Context) ([]contract.Target, error) {
	out, err := m.owners.Targets(ctx)
	return out, operationError("list delegation targets", err)
}

// ToolTargets validates the caller before catalog IO.
func (m *Manager) ToolTargets(ctx context.Context, caller contract.Caller) ([]contract.Target, error) {
	if _, err := m.caller(ctx, caller, false); err != nil {
		return nil, err
	}
	return m.Targets(ctx)
}

// Create writes the child, first assignment and parent entry atomically.
func (m *Manager) Create(ctx context.Context, caller contract.Caller, in *contract.CreateInput) (contract.TaskState, error) {
	if in == nil || strings.TrimSpace(in.Task) == "" || strings.TrimSpace(in.Title) == "" || (in.Target.Kind != contract.TargetProvider && in.Target.Kind != contract.TargetAgent) {
		return contract.TaskState{}, errs.ErrInvalidArgument
	}
	if _, err := m.caller(ctx, caller, true); err != nil {
		return contract.TaskState{}, err
	}
	// Provider availability and model discovery cannot run inside the writer transaction.
	target, err := m.owners.Target(ctx, in.Target.Kind, in.Target.ID)
	if err != nil {
		return contract.TaskState{}, operationError("read delegation target", err)
	}
	if in.Target.Kind == contract.TargetProvider && in.Model != "" {
		found := false
		for modelIndex := range target.Models {
			model := target.Models[modelIndex]
			found = found || model.ID == in.Model
		}
		if !found {
			return contract.TaskState{}, contract.ErrTargetUnavailable
		}
	}
	var id string
	err = m.tx.InTx(ctx, func(ctx context.Context) error {
		parent, err := m.caller(ctx, caller, true)
		if err != nil {
			return err
		}
		id, err = m.createTask(ctx, &parent, in)
		return err
	})
	if err != nil {
		return contract.TaskState{}, operationError("commit delegation transaction", err)
	}
	return m.stateByID(ctx, id)
}

// Send assigns another round on the same child, preserving user-queued ordering.
func (m *Manager) Send(ctx context.Context, caller contract.Caller, id string, in *contract.SendInput) (contract.TaskState, error) {
	if in == nil || strings.TrimSpace(in.Text) == "" {
		return contract.TaskState{}, errs.ErrInvalidArgument
	}
	err := m.tx.InTx(ctx, func(ctx context.Context) error {
		parent, err := m.caller(ctx, caller, true)
		if err != nil {
			return err
		}
		return m.assignRound(ctx, &parent, id, in)
	})
	if err != nil {
		return contract.TaskState{}, operationError("commit delegation transaction", err)
	}
	return m.stateByID(ctx, id)
}

func (m *Manager) resume(ctx context.Context, child *contract.Session) error {
	q, err := m.runtime.GetQueue(ctx, child.ID)
	if err != nil {
		return operationError("read session queue", err)
	}
	if !q.Queue.Paused {
		return nil
	}
	return operationError("update child queue", m.owners.UpdateQueue(ctx, child, &contract.QueueAction{Type: "resume", Revision: q.Queue.Revision}))
}

func preview(text string, n int) string {
	r := []rune(strings.Join(strings.Fields(text), " "))
	return string(r[:min(n, len(r))])
}

func (m *Manager) createTask(ctx context.Context, parent *contract.Session, in *contract.CreateInput) (string, error) {
	if in.Target.Kind == contract.TargetAgent {
		if _, err := m.owners.Target(ctx, in.Target.Kind, in.Target.ID); err != nil {
			return "", operationError("read delegation target", err)
		}
	}
	input := *in
	input.Title = preview(in.Title, 80)
	id, err := m.owners.Create(ctx, parent, &input)
	if err != nil {
		return "", fmt.Errorf("create delegated owner: %w", err)
	}
	now := m.clock.Now()
	record := Record{ID: id, ParentID: parent.ID, TargetKind: in.Target.Kind, TargetID: in.Target.ID, Title: input.Title, CreatedAt: now}
	if err := m.repo.InsertTask(ctx, &record); err != nil {
		return "", operationError("insert delegated task", err)
	}
	sent, err := m.context.Send(ctx, id, &contract.ContextInput{Text: in.Task + "\n\n" + contract.WorkerInstructions, Paths: in.Paths, PermissionMode: string(parent.Settings.PermissionMode)})
	if err != nil {
		return "", fmt.Errorf("submit first delegated round: %w", err)
	}
	round := Round{TaskID: id, Number: 1, SubmissionID: sent.SubmissionID, TurnID: sent.TurnID, Status: contract.Queued, CreatedAt: now, UpdatedAt: now}
	if sent.TurnID != "" {
		round.Status = contract.Running
	}
	if err := m.repo.SaveRound(ctx, &round); err != nil {
		return "", operationError("save assigned round", err)
	}
	return id, m.publish(ctx, &record)
}

func (m *Manager) assignRound(ctx context.Context, parent *contract.Session, id string, in *contract.SendInput) error {
	task, err := m.owned(ctx, parent.ID, id)
	if err != nil {
		return err
	}
	if task.TargetKind == contract.TargetAgent {
		if _, err = m.owners.Target(ctx, task.TargetKind, task.TargetID); err != nil {
			return operationError("read delegation target", err)
		}
	}
	if err := m.runtime.AddChildEntry(ctx, parent.ID, id); err != nil {
		return fmt.Errorf("append repeated delegation entry: %w", err)
	}
	rounds, err := m.repo.Rounds(ctx, id)
	if err != nil {
		return operationError("read assigned rounds", err)
	}
	sent, err := m.context.Send(ctx, id, &contract.ContextInput{Text: in.Text, Paths: in.Paths, PermissionMode: string(parent.Settings.PermissionMode)})
	if err != nil {
		return operationError("submit session context", err)
	}
	now := m.clock.Now()
	round := Round{TaskID: id, Number: int64(len(rounds)) + 1, SubmissionID: sent.SubmissionID, TurnID: sent.TurnID, Status: contract.Queued, CreatedAt: now, UpdatedAt: now}
	if sent.TurnID != "" {
		round.Status = contract.Running
	}
	if err := m.repo.SaveRound(ctx, &round); err != nil {
		return operationError("save assigned round", err)
	}
	child, err := m.runtime.Get(ctx, id)
	if err != nil {
		return operationError("read runtime session", err)
	}
	if err := m.resume(ctx, &child); err != nil {
		return err
	}
	return m.publish(ctx, &task)
}
