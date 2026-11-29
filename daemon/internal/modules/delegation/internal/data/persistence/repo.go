package persistence

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/infra/store"
	"github.com/chovy-ai/batonai/daemon/internal/modules/delegation/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/delegation/internal/biz/task"
)

// Repo owns delegated task persistence and the outer transaction boundary.
type Repo struct{ store store.Store }

// NewRepo binds queries to the caller's transaction.
func NewRepo(s store.Store) *Repo { return &Repo{store: s} }

// InTx joins a caller transaction or opens a writer transaction.
func (r *Repo) InTx(ctx context.Context, fn func(context.Context) error) error {
	return operationError("commit delegation transaction", r.store.InTx(ctx, fn))
}

// AfterCommit releases transaction context before running callbacks.
func (r *Repo) AfterCommit(ctx context.Context, fn func(context.Context)) {
	r.store.AfterCommit(ctx, func() { fn(store.WithoutTx(ctx)) })
}

// InsertTask persists a task identity.
func (r *Repo) InsertTask(ctx context.Context, in *task.Record) error {
	if err := r.q(ctx).InsertTask(ctx, InsertTaskParams{ChildSessionID: in.ID, ParentSessionID: in.ParentID, TargetKind: in.TargetKind, TargetID: in.TargetID, Title: in.Title, CreatedAt: in.CreatedAt.UnixMilli()}); err != nil {
		return fmt.Errorf("insert delegated task: %w", err)
	}
	return nil
}

func taskRow(in *DelegationTask) task.Record {
	return task.Record{ID: in.ChildSessionID, ParentID: in.ParentSessionID, TargetKind: in.TargetKind, TargetID: in.TargetID, Title: in.Title, CreatedAt: time.UnixMilli(in.CreatedAt)}
}

// Task reads one identity or returns the module's not-found error.
func (r *Repo) Task(ctx context.Context, id string) (task.Record, error) {
	row, err := r.q(ctx).GetTask(ctx, id)
	if errors.Is(err, sql.ErrNoRows) {
		return task.Record{}, contract.ErrTaskNotFound
	}
	if err != nil {
		return task.Record{}, fmt.Errorf("read delegated task: %w", err)
	}
	return taskRow(&row), nil
}

// Tasks lists all identities for event coordination and recovery.
func (r *Repo) Tasks(ctx context.Context) ([]task.Record, error) {
	rows, err := r.q(ctx).ListTasks(ctx)
	if err != nil {
		return nil, fmt.Errorf("list delegated tasks: %w", err)
	}
	out := make([]task.Record, 0, len(rows))
	for rowIndex := range rows {
		row := rows[rowIndex]
		out = append(out, taskRow(&row))
	}
	return out, nil
}

// DeleteTask removes one identity and its owned records.
func (r *Repo) DeleteTask(ctx context.Context, id string) error {
	if err := r.q(ctx).DeleteTask(ctx, id); err != nil {
		return fmt.Errorf("delete delegated task: %w", err)
	}
	return nil
}

// DeleteGrants removes permissions retained for a deleted main session.
func (r *Repo) DeleteGrants(ctx context.Context, id string) error {
	if err := r.q(ctx).DeleteParentGrants(ctx, id); err != nil {
		return fmt.Errorf("delete parent grants: %w", err)
	}
	return nil
}

// Rounds reads immutable assignment IDs and their current progress.
func (r *Repo) Rounds(ctx context.Context, id string) ([]task.Round, error) {
	rows, err := r.q(ctx).ListRounds(ctx, id)
	if err != nil {
		return nil, fmt.Errorf("list assigned rounds: %w", err)
	}
	out := make([]task.Round, 0, len(rows))
	for rowIndex := range rows {
		row := rows[rowIndex]
		rec := task.Round{TaskID: row.ChildSessionID, Number: row.Round, SubmissionID: row.SubmissionID, TurnID: row.TurnID.String, Status: row.Status, Continued: row.Continued != 0, ContinueSubmissionID: row.ContinueSubmissionID.String, WakeSubmissionID: row.WakeSubmissionID.String, CreatedAt: time.UnixMilli(row.CreatedAt), UpdatedAt: time.UnixMilli(row.UpdatedAt)}
		if row.ReportedAt.Valid {
			v := time.UnixMilli(row.ReportedAt.Int64)
			rec.ReportedAt = &v
		}
		out = append(out, rec)
	}
	return out, nil
}

// SaveRound inserts an assignment or changes only its mutable tracking fields.
func (r *Repo) SaveRound(ctx context.Context, in *task.Round) error {
	continued := int64(0)
	if in.Continued {
		continued = 1
	}
	reported := sql.NullInt64{}
	if in.ReportedAt != nil {
		reported = sql.NullInt64{Int64: in.ReportedAt.UnixMilli(), Valid: true}
	}
	if err := r.q(ctx).SaveRound(ctx, SaveRoundParams{ChildSessionID: in.TaskID, Round: in.Number, SubmissionID: in.SubmissionID, TurnID: nullable(in.TurnID), Status: in.Status, Continued: continued, ContinueSubmissionID: nullable(in.ContinueSubmissionID), WakeSubmissionID: nullable(in.WakeSubmissionID), ReportedAt: reported, CreatedAt: in.CreatedAt.UnixMilli(), UpdatedAt: in.UpdatedAt.UnixMilli()}); err != nil {
		return fmt.Errorf("save assigned round: %w", err)
	}
	return nil
}

// Questions returns routing records for one child.
func (r *Repo) Questions(ctx context.Context, id string) ([]task.Question, error) {
	rows, err := r.q(ctx).ListQuestions(ctx, id)
	if err != nil {
		return nil, fmt.Errorf("list routed questions: %w", err)
	}
	out := make([]task.Question, 0, len(rows))
	for rowIndex := range rows {
		row := rows[rowIndex]
		out = append(out, task.Question{TaskID: row.ChildSessionID, InteractionID: row.InteractionID, Route: row.Route, Reason: row.Reason, SubmissionID: row.SubmissionID.String, ParentTurnID: row.ParentTurnID.String, Note: row.Note, AnsweredBy: row.AnsweredBy.String, CreatedAt: time.UnixMilli(row.CreatedAt), UpdatedAt: time.UnixMilli(row.UpdatedAt)})
	}
	return out, nil
}

// SaveQuestion updates routing without duplicating the original question contents.
func (r *Repo) SaveQuestion(ctx context.Context, in *task.Question) error {
	if err := r.q(ctx).SaveQuestion(ctx, SaveQuestionParams{ChildSessionID: in.TaskID, InteractionID: in.InteractionID, Route: in.Route, Reason: in.Reason, SubmissionID: nullable(in.SubmissionID), ParentTurnID: nullable(in.ParentTurnID), Note: in.Note, AnsweredBy: nullable(in.AnsweredBy), CreatedAt: in.CreatedAt.UnixMilli(), UpdatedAt: in.UpdatedAt.UnixMilli()}); err != nil {
		return fmt.Errorf("save routed question: %w", err)
	}
	return nil
}

// Grants reads classes explicitly allowed by the user.
func (r *Repo) Grants(ctx context.Context, id string) ([]task.Grant, error) {
	rows, err := r.q(ctx).ListGrants(ctx, id)
	if err != nil {
		return nil, fmt.Errorf("list parent grants: %w", err)
	}
	out := make([]task.Grant, 0, len(rows))
	for rowIndex := range rows {
		row := rows[rowIndex]
		out = append(out, task.Grant{ParentID: row.ParentSessionID, Action: row.Action, Pattern: row.Pattern, CreatedAt: time.UnixMilli(row.CreatedAt)})
	}
	return out, nil
}

// SaveGrant retains an explicitly approved class.
func (r *Repo) SaveGrant(ctx context.Context, in task.Grant) error {
	if err := r.q(ctx).InsertGrant(ctx, InsertGrantParams{ParentSessionID: in.ParentID, Action: in.Action, Pattern: in.Pattern, CreatedAt: in.CreatedAt.UnixMilli()}); err != nil {
		return fmt.Errorf("save parent grant: %w", err)
	}
	return nil
}

// GrantUses reports automatic approvals for annotation in the child's transcript.
func (r *Repo) GrantUses(ctx context.Context, id string) ([]contract.GrantUse, error) {
	rows, err := r.q(ctx).ListGrantUses(ctx, id)
	if err != nil {
		return nil, fmt.Errorf("list grant uses: %w", err)
	}
	out := make([]contract.GrantUse, 0, len(rows))
	for rowIndex := range rows {
		row := rows[rowIndex]
		out = append(out, contract.GrantUse{InteractionID: row.InteractionID, Action: row.Action, Pattern: row.Pattern, CreatedAt: time.UnixMilli(row.CreatedAt)})
	}
	return out, nil
}

// SaveGrantUse records one automatic approval once.
func (r *Repo) SaveGrantUse(ctx context.Context, id string, in contract.GrantUse) error {
	if err := r.q(ctx).InsertGrantUse(ctx, InsertGrantUseParams{ChildSessionID: id, InteractionID: in.InteractionID, Action: in.Action, Pattern: in.Pattern, CreatedAt: in.CreatedAt.UnixMilli()}); err != nil {
		return fmt.Errorf("save grant use: %w", err)
	}
	return nil
}
func nullable(s string) sql.NullString { return sql.NullString{String: s, Valid: s != ""} }

func (r *Repo) q(ctx context.Context) *Queries { return New(r.store.DB(ctx)) }
