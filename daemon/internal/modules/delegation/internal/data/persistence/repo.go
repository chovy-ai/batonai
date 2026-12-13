package persistence

import (
	"context"
	"database/sql"
	"errors"
	"fmt"

	"github.com/chovy-ai/batonai/daemon/internal/infra/store"
	"github.com/chovy-ai/batonai/daemon/internal/modules/delegation/contract"
	bizdel "github.com/chovy-ai/batonai/daemon/internal/modules/delegation/internal/biz/delegation"
	"github.com/chovy-ai/batonai/daemon/internal/modules/delegation/internal/biz/grant"
	"github.com/chovy-ai/batonai/daemon/internal/modules/delegation/internal/biz/question"
	"github.com/chovy-ai/batonai/daemon/internal/modules/delegation/internal/biz/task"
)

// Repo persists delegation rounds, routed questions, root grants, and grant uses in SQLite.
type Repo struct {
	store store.Store
}

var _ bizdel.Repo = (*Repo)(nil)

// NewRepo constructs a Repo backed by store.Store.
func NewRepo(storage store.Store) *Repo {
	return &Repo{store: storage}
}

// InsertRound inserts a new tracked delegation round.
func (r *Repo) InsertRound(ctx context.Context, round *task.Round) error {
	if err := r.queries(ctx).InsertRound(ctx, InsertRoundParams{
		ChildSessionID:       round.ChildSessionID,
		Round:                round.Number,
		Origin:               round.Origin,
		SubmissionID:         round.SubmissionID,
		TurnID:               nullString(round.TurnID),
		Cancelled:            boolInt(round.Cancelled),
		ContinueSubmissionID: nullString(round.ContinueSubmissionID),
		WakeSubmissionID:     nullString(round.WakeSubmissionID),
		Reported:             boolInt(round.Reported),
	}); err != nil {
		return fmt.Errorf("insert delegation round: %w", err)
	}
	return nil
}

// ListRoundsByChild lists all tracked rounds for one child session in ascending order.
func (r *Repo) ListRoundsByChild(ctx context.Context, childID string) ([]task.Round, error) {
	rows, err := r.queries(ctx).ListRoundsByChild(ctx, childID)
	if err != nil {
		return nil, fmt.Errorf("list delegation rounds for %q: %w", childID, err)
	}
	return roundsFromRows(rows), nil
}

// ListUnreportedRounds lists all unreported rounds across all children.
func (r *Repo) ListUnreportedRounds(ctx context.Context) ([]task.Round, error) {
	rows, err := r.queries(ctx).ListUnreportedRounds(ctx)
	if err != nil {
		return nil, fmt.Errorf("list unreported delegation rounds: %w", err)
	}
	return roundsFromRows(rows), nil
}

// ListUnreportedRoundsByChild lists unreported rounds for one child session.
func (r *Repo) ListUnreportedRoundsByChild(ctx context.Context, childID string) ([]task.Round, error) {
	rows, err := r.queries(ctx).ListUnreportedRoundsByChild(ctx, childID)
	if err != nil {
		return nil, fmt.Errorf("list unreported rounds for %q: %w", childID, err)
	}
	return roundsFromRows(rows), nil
}

// ListRoundsByWake lists all rounds carried by a given parent wake submission ID.
func (r *Repo) ListRoundsByWake(ctx context.Context, wakeSubmissionID string) ([]task.Round, error) {
	rows, err := r.queries(ctx).ListRoundsByWake(ctx, nullString(wakeSubmissionID))
	if err != nil {
		return nil, fmt.Errorf("list rounds by wake %q: %w", wakeSubmissionID, err)
	}
	return roundsFromRows(rows), nil
}

// ListTrackedChildIDs returns distinct child session IDs that have at least one tracked round.
func (r *Repo) ListTrackedChildIDs(ctx context.Context) ([]string, error) {
	ids, err := r.queries(ctx).ListTrackedChildIDs(ctx)
	if err != nil {
		return nil, fmt.Errorf("list tracked delegation child IDs: %w", err)
	}
	return ids, nil
}

// UpdateRound saves mutable fields of an existing tracked round.
func (r *Repo) UpdateRound(ctx context.Context, round *task.Round) error {
	if err := r.queries(ctx).UpdateRound(ctx, UpdateRoundParams{
		TurnID:               nullString(round.TurnID),
		Cancelled:            boolInt(round.Cancelled),
		ContinueSubmissionID: nullString(round.ContinueSubmissionID),
		WakeSubmissionID:     nullString(round.WakeSubmissionID),
		Reported:             boolInt(round.Reported),
		ChildSessionID:       round.ChildSessionID,
		Round:                round.Number,
	}); err != nil {
		return fmt.Errorf("update delegation round: %w", err)
	}
	return nil
}

// DeleteRoundsByChild deletes all tracked rounds for one child session.
func (r *Repo) DeleteRoundsByChild(ctx context.Context, childID string) error {
	if err := r.queries(ctx).DeleteRoundsByChild(ctx, childID); err != nil {
		return fmt.Errorf("delete delegation rounds for %q: %w", childID, err)
	}
	return nil
}

// InsertQuestion records initial routing for a child's question interaction.
func (r *Repo) InsertQuestion(ctx context.Context, q *question.Record) error {
	if err := r.queries(ctx).InsertQuestion(ctx, InsertQuestionParams{
		ChildSessionID:  q.ChildSessionID,
		InteractionID:   q.InteractionID,
		Route:           q.Route,
		HolderSessionID: nullString(q.HolderSessionID),
		SubmissionID:    nullString(q.SubmissionID),
		ParentTurnID:    nullString(q.ParentTurnID),
		Note:            q.Note,
		AnsweredBy:      nullString(q.AnsweredBy),
	}); err != nil {
		return fmt.Errorf("insert delegation question: %w", err)
	}
	return nil
}

// GetQuestion reads one routed question record.
func (r *Repo) GetQuestion(ctx context.Context, childID, interactionID string) (question.Record, bool, error) {
	row, err := r.queries(ctx).GetQuestion(ctx, GetQuestionParams{
		ChildSessionID: childID,
		InteractionID:  interactionID,
	})
	if errors.Is(err, sql.ErrNoRows) {
		return question.Record{}, false, nil
	}
	if err != nil {
		return question.Record{}, false, fmt.Errorf("get delegation question: %w", err)
	}
	return questionFromRow(&row), true, nil
}

// ListQuestionsByChild lists all routed questions belonging to one child session.
func (r *Repo) ListQuestionsByChild(ctx context.Context, childID string) ([]question.Record, error) {
	rows, err := r.queries(ctx).ListQuestionsByChild(ctx, childID)
	if err != nil {
		return nil, fmt.Errorf("list delegation questions for %q: %w", childID, err)
	}
	return questionsFromRows(rows), nil
}

// ListOpenQuestionsByHolder lists unanswered parent-routed questions currently held by holderID.
func (r *Repo) ListOpenQuestionsByHolder(ctx context.Context, holderID string) ([]question.Record, error) {
	rows, err := r.queries(ctx).ListOpenQuestionsByHolder(ctx, nullString(holderID))
	if err != nil {
		return nil, fmt.Errorf("list open questions for holder %q: %w", holderID, err)
	}
	return questionsFromRows(rows), nil
}

// ListOpenQuestions lists all unanswered questions across all sessions.
func (r *Repo) ListOpenQuestions(ctx context.Context) ([]question.Record, error) {
	rows, err := r.queries(ctx).ListOpenQuestions(ctx)
	if err != nil {
		return nil, fmt.Errorf("list open delegation questions: %w", err)
	}
	return questionsFromRows(rows), nil
}

// UpdateQuestionCompare updates a routed question only if route and holder match expected values.
func (r *Repo) UpdateQuestionCompare(ctx context.Context, q *question.Record, expectedRoute, expectedHolder string) (bool, error) {
	affected, err := r.queries(ctx).UpdateQuestionCompare(ctx, UpdateQuestionCompareParams{
		Route:           q.Route,
		HolderSessionID: nullString(q.HolderSessionID),
		SubmissionID:    nullString(q.SubmissionID),
		ParentTurnID:    nullString(q.ParentTurnID),
		Note:            q.Note,
		AnsweredBy:      nullString(q.AnsweredBy),
		ChildSessionID:  q.ChildSessionID,
		InteractionID:   q.InteractionID,
		ExpectedRoute:   expectedRoute,
		ExpectedHolder:  sql.NullString{String: expectedHolder, Valid: true},
	})
	if err != nil {
		return false, fmt.Errorf("compare-update delegation question: %w", err)
	}
	return affected > 0, nil
}

// DeleteQuestionsByChild removes all question routing rows for one child session.
func (r *Repo) DeleteQuestionsByChild(ctx context.Context, childID string) error {
	if err := r.queries(ctx).DeleteQuestionsByChild(ctx, childID); err != nil {
		return fmt.Errorf("delete delegation questions for %q: %w", childID, err)
	}
	return nil
}

// InsertGrant records a tree-wide approval grant scoped to a root session.
func (r *Repo) InsertGrant(ctx context.Context, g grant.Rule) error {
	if err := r.queries(ctx).InsertGrant(ctx, InsertGrantParams{
		RootSessionID: g.RootSessionID,
		Action:        g.Action,
		Pattern:       g.Pattern,
	}); err != nil {
		return fmt.Errorf("insert delegation grant: %w", err)
	}
	return nil
}

// ListGrantsByRoot lists all approval grants scoped to rootID.
func (r *Repo) ListGrantsByRoot(ctx context.Context, rootID string) ([]grant.Rule, error) {
	rows, err := r.queries(ctx).ListGrantsByRoot(ctx, rootID)
	if err != nil {
		return nil, fmt.Errorf("list delegation grants for root %q: %w", rootID, err)
	}
	out := make([]grant.Rule, 0, len(rows))
	for _, row := range rows {
		out = append(out, grant.Rule{
			RootSessionID: row.RootSessionID,
			Action:        row.Action,
			Pattern:       row.Pattern,
		})
	}
	return out, nil
}

// DeleteGrantsByRoot deletes all grants scoped to rootID.
func (r *Repo) DeleteGrantsByRoot(ctx context.Context, rootID string) error {
	if err := r.queries(ctx).DeleteGrantsByRoot(ctx, rootID); err != nil {
		return fmt.Errorf("delete delegation grants for root %q: %w", rootID, err)
	}
	return nil
}

// InsertGrantUse records one automatic approval application on a child interaction.
func (r *Repo) InsertGrantUse(ctx context.Context, childID string, use contract.GrantUse) error {
	if err := r.queries(ctx).InsertGrantUse(ctx, InsertGrantUseParams{
		ChildSessionID: childID,
		InteractionID:  use.InteractionID,
		Action:         use.Action,
		Pattern:        use.Pattern,
		CreatedAt:      use.CreatedAt.UnixMilli(),
	}); err != nil {
		return fmt.Errorf("insert delegation grant use: %w", err)
	}
	return nil
}

// ListGrantUsesByChild lists automatic approval records for one child session.
func (r *Repo) ListGrantUsesByChild(ctx context.Context, childID string) ([]contract.GrantUse, error) {
	rows, err := r.queries(ctx).ListGrantUsesByChild(ctx, childID)
	if err != nil {
		return nil, fmt.Errorf("list delegation grant uses for %q: %w", childID, err)
	}
	out := make([]contract.GrantUse, 0, len(rows))
	for _, row := range rows {
		out = append(out, contract.GrantUse{
			InteractionID: row.InteractionID,
			Action:        row.Action,
			Pattern:       row.Pattern,
			CreatedAt:     instant(row.CreatedAt),
		})
	}
	return out, nil
}

// DeleteGrantUsesByChild deletes all grant use records for one child session.
func (r *Repo) DeleteGrantUsesByChild(ctx context.Context, childID string) error {
	if err := r.queries(ctx).DeleteGrantUsesByChild(ctx, childID); err != nil {
		return fmt.Errorf("delete delegation grant uses for %q: %w", childID, err)
	}
	return nil
}

func (r *Repo) queries(ctx context.Context) *Queries {
	return New(r.store.DB(ctx))
}

func roundsFromRows(rows []DelegationRound) []task.Round {
	out := make([]task.Round, 0, len(rows))
	for i := range rows {
		row := &rows[i]
		out = append(out, task.Round{
			ChildSessionID:       row.ChildSessionID,
			Number:               row.Round,
			Origin:               row.Origin,
			SubmissionID:         row.SubmissionID,
			TurnID:               row.TurnID.String,
			Cancelled:            row.Cancelled != 0,
			ContinueSubmissionID: row.ContinueSubmissionID.String,
			WakeSubmissionID:     row.WakeSubmissionID.String,
			Reported:             row.Reported != 0,
		})
	}
	return out
}

func questionFromRow(row *DelegationQuestion) question.Record {
	return question.Record{
		ChildSessionID:  row.ChildSessionID,
		InteractionID:   row.InteractionID,
		Route:           row.Route,
		HolderSessionID: row.HolderSessionID.String,
		SubmissionID:    row.SubmissionID.String,
		ParentTurnID:    row.ParentTurnID.String,
		Note:            row.Note,
		AnsweredBy:      row.AnsweredBy.String,
	}
}

func questionsFromRows(rows []DelegationQuestion) []question.Record {
	out := make([]question.Record, 0, len(rows))
	for i := range rows {
		out = append(out, questionFromRow(&rows[i]))
	}
	return out
}
