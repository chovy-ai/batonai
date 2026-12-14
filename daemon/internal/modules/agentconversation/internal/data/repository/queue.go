package repository

import (
	"context"
	"fmt"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/queue"
	db "github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/data/persistence"
)

func submissionOf(row *db.SessionSubmission) queue.Row {
	return queue.Row{
		ID: row.ID, Position: row.Position, Input: row.Input, Context: row.Context, System: row.System != 0,
		Status: row.Status, RequestID: row.ClientRequestID.String, Fingerprint: row.RequestFingerprint.String,
		CreatedAt: instant(row.CreatedAt),
	}
}

func submissionOne(what string, row *db.SessionSubmission, err error) (queue.Row, bool, error) {
	ok, err := found(what, err)
	if !ok {
		return queue.Row{}, false, err
	}
	return submissionOf(row), true, nil
}

// Queue reads a session's queue state; a session without a stored queue has the zero state.
func (r *Repo) Queue(ctx context.Context, sessionID string) (queue.State, error) {
	row, err := r.q(ctx).GetQueue(ctx, sessionID)
	ok, err := found("session queue", err)
	if !ok {
		return queue.State{}, err
	}
	return queue.State{
		Revision: row.Revision, Paused: row.Paused != 0, Reason: reasonOf(row.ErrorCode, row.ErrorMsg),
		PriorityTarget: row.PriorityTarget.String, PriorityTurn: row.PriorityTurn.String,
		PriorityReady: row.PriorityReady != 0, PriorityResume: row.PriorityResume != 0,
	}, nil
}

// SaveQueue writes a session's queue state.
func (r *Repo) SaveQueue(ctx context.Context, sessionID string, state *queue.State) error {
	params := db.UpsertQueueParams{
		SessionID: sessionID, Revision: state.Revision, Paused: flag(state.Paused),
		PriorityTarget: null(state.PriorityTarget), PriorityTurn: null(state.PriorityTurn),
		PriorityReady: flag(state.PriorityReady), PriorityResume: flag(state.PriorityResume),
	}
	params.ErrorCode, params.ErrorMsg = reasonColumns(state.Reason)
	if err := r.q(ctx).UpsertQueue(ctx, params); err != nil {
		return fmt.Errorf("upsert session queue: %w", err)
	}
	return nil
}

// QueuedSubmissions lists queued submissions by position, then ID.
func (r *Repo) QueuedSubmissions(ctx context.Context, sessionID string) ([]queue.Row, error) {
	rows, err := r.q(ctx).QueuedSubmissions(ctx, sessionID)
	if err != nil {
		return nil, fmt.Errorf("select queued submissions: %w", err)
	}
	out := make([]queue.Row, 0, len(rows))
	for i := range rows {
		out = append(out, submissionOf(&rows[i]))
	}
	return out, nil
}

// Submission reads one submission of a session in any status.
func (r *Repo) Submission(ctx context.Context, sessionID, id string) (queue.Row, bool, error) {
	row, err := r.q(ctx).GetSubmission(ctx, db.GetSubmissionParams{SessionID: sessionID, ID: id})
	return submissionOne("submission", &row, err)
}

// SubmissionForRequest reads the submission created with a client request ID.
func (r *Repo) SubmissionForRequest(ctx context.Context, sessionID, requestID string) (queue.Row, bool, error) {
	row, err := r.q(ctx).SubmissionForRequest(ctx, db.SubmissionForRequestParams{SessionID: sessionID, ClientRequestID: null(requestID)})
	return submissionOne("submission receipt", &row, err)
}

// InsertSubmission inserts a queued submission.
func (r *Repo) InsertSubmission(ctx context.Context, sessionID string, row *queue.Row) error {
	if err := r.q(ctx).InsertSubmission(ctx, db.InsertSubmissionParams{
		ID: row.ID, SessionID: sessionID, Position: row.Position, Input: row.Input, Context: row.Context,
		System: flag(row.System), ClientRequestID: null(row.RequestID), RequestFingerprint: null(row.Fingerprint),
		CreatedAt: row.CreatedAt.UnixMilli(),
	}); err != nil {
		return fmt.Errorf("insert submission: %w", err)
	}
	return nil
}

// SetSubmissionStatus writes a submission's status.
func (r *Repo) SetSubmissionStatus(ctx context.Context, sessionID, id, status string) error {
	if err := r.q(ctx).SetSubmissionStatus(ctx, db.SetSubmissionStatusParams{Status: status, SessionID: sessionID, ID: id}); err != nil {
		return fmt.Errorf("update submission status: %w", err)
	}
	return nil
}

// SetSubmissionPosition writes a submission's position.
func (r *Repo) SetSubmissionPosition(ctx context.Context, sessionID, id string, position int64) error {
	if err := r.q(ctx).SetSubmissionPosition(ctx, db.SetSubmissionPositionParams{Position: position, SessionID: sessionID, ID: id}); err != nil {
		return fmt.Errorf("update submission position: %w", err)
	}
	return nil
}

// SetQueuedInput replaces a still-queued submission; false when it is not queued.
func (r *Repo) SetQueuedInput(ctx context.Context, sessionID, id, input, privateContext string) (bool, error) {
	n, err := r.q(ctx).SetQueuedInput(ctx, db.SetQueuedInputParams{Input: input, Context: privateContext, SessionID: sessionID, ID: id})
	if err != nil {
		return false, fmt.Errorf("update queued input: %w", err)
	}
	return n > 0, nil
}
