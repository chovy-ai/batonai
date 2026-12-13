package repository

import (
	"context"
	"database/sql"
	"fmt"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/conversation"
	db "github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/data/persistence"
)

func turnOf(row *db.Turn) conversation.TurnRow {
	out := conversation.TurnRow{
		ID: row.ID, SessionID: row.SessionID, Seq: row.Seq, NativeSessionID: row.NativeSessionID.String,
		Status: contract.TurnStatus(row.Status), Reason: reasonOf(row.ErrorCode, row.ErrorMsg),
		InterruptRequestedAt: row.InterruptRequestedAt.Int64, InterruptCode: row.InterruptCode.Int64,
		ClientRequestID: row.ClientRequestID.String, StartedAt: row.StartedAt, EndedAt: row.EndedAt.Int64,
	}
	if row.InputTokens.Valid {
		out.Usage = &contract.Usage{
			InputTokens: row.InputTokens.Int64, CachedInputTokens: row.CachedInputTokens.Int64,
			OutputTokens: row.OutputTokens.Int64, ReasoningTokens: row.ReasoningTokens.Int64, CostUSD: row.CostUsd.Float64,
		}
		if row.ContextTokens.Valid {
			out.Usage.Context = &contract.ContextUsage{UsedTokens: row.ContextTokens.Int64, Model: row.ContextModel.String}
			if row.ContextLimit.Valid {
				out.Usage.Context.LimitTokens = new(row.ContextLimit.Int64)
			}
		}
	}
	return out
}

// turnOne maps a single-row turn query; a missing row is ok=false.
func turnOne(what string, row *db.Turn, err error) (conversation.TurnRow, bool, error) {
	ok, err := found(what, err)
	if !ok {
		return conversation.TurnRow{}, false, err
	}
	return turnOf(row), true, nil
}

// NextTurnSeq allocates the seq of the session's next turn.
func (r *Repo) NextTurnSeq(ctx context.Context, sessionID string) (int64, error) {
	seq, err := r.q(ctx).NextTurnSeq(ctx, sessionID)
	if err != nil {
		return 0, fmt.Errorf("select next turn seq: %w", err)
	}
	return seq, nil
}

// InsertTurn inserts a running turn.
func (r *Repo) InsertTurn(ctx context.Context, t *conversation.TurnRow) error {
	if err := r.q(ctx).InsertTurn(ctx, db.InsertTurnParams{
		ID: t.ID, SessionID: t.SessionID, Seq: t.Seq, NativeSessionID: null(t.NativeSessionID),
		ClientRequestID: null(t.ClientRequestID), StartedAt: t.StartedAt,
	}); err != nil {
		return fmt.Errorf("insert turn: %w", err)
	}
	return nil
}

// SaveTurn writes a turn's status, reason, interrupt, usage and end.
func (r *Repo) SaveTurn(ctx context.Context, t *conversation.TurnRow) error {
	params := db.SaveTurnParams{
		ID: t.ID, Status: string(t.Status), InterruptRequestedAt: nonZero(t.InterruptRequestedAt),
		InterruptCode: nonZero(t.InterruptCode), EndedAt: nonZero(t.EndedAt),
	}
	params.ErrorCode, params.ErrorMsg = reasonColumns(t.Reason)
	if usage := t.Usage; usage != nil {
		params.InputTokens, params.CachedInputTokens = nullInt(usage.InputTokens), nullInt(usage.CachedInputTokens)
		params.OutputTokens, params.ReasoningTokens = nullInt(usage.OutputTokens), nullInt(usage.ReasoningTokens)
		params.CostUsd = sql.NullFloat64{Float64: usage.CostUSD, Valid: true}
		if usage.Context != nil {
			params.ContextTokens, params.ContextModel = nullInt(usage.Context.UsedTokens), null(usage.Context.Model)
			if usage.Context.LimitTokens != nil {
				params.ContextLimit = nullInt(*usage.Context.LimitTokens)
			}
		}
	}
	if err := r.q(ctx).SaveTurn(ctx, params); err != nil {
		return fmt.Errorf("update turn: %w", err)
	}
	return nil
}

// Turn reads one turn of a session.
func (r *Repo) Turn(ctx context.Context, sessionID, id string) (conversation.TurnRow, bool, error) {
	row, err := r.q(ctx).GetTurn(ctx, db.GetTurnParams{SessionID: sessionID, ID: id})
	return turnOne("turn", &row, err)
}

// RunningTurn reads the session's running turn.
func (r *Repo) RunningTurn(ctx context.Context, sessionID string) (conversation.TurnRow, bool, error) {
	row, err := r.q(ctx).RunningTurn(ctx, sessionID)
	return turnOne("running turn", &row, err)
}

// LatestTurn reads the session's newest turn.
func (r *Repo) LatestTurn(ctx context.Context, sessionID string) (conversation.TurnRow, bool, error) {
	row, err := r.q(ctx).LatestTurn(ctx, sessionID)
	return turnOne("latest turn", &row, err)
}

// CountOtherRunningTurns counts running turns of every other session.
func (r *Repo) CountOtherRunningTurns(ctx context.Context, sessionID string) (int64, error) {
	n, err := r.q(ctx).CountOtherRunningTurns(ctx, sessionID)
	if err != nil {
		return 0, fmt.Errorf("count running turns: %w", err)
	}
	return n, nil
}
