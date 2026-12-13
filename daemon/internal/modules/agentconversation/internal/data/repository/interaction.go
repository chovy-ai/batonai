package repository

import (
	"context"
	"database/sql"
	"fmt"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/interaction"
	db "github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/data/persistence"
)

func recordOf(row *db.Interaction) interaction.Record {
	out := interaction.Record{
		ID: row.ID, TurnID: row.TurnID, ItemID: row.ItemID.String, Kind: contract.InteractionKind(row.Kind),
		Status: contract.InteractionStatus(row.Status), Detached: row.Detached != 0, Payload: row.Payload,
		Answer: row.Answer.String, CreatedAt: instant(row.CreatedAt),
	}
	if row.ResolvedAt.Valid {
		out.ResolvedAt = new(instant(row.ResolvedAt.Int64))
	}
	return out
}

func recordsOf(rows []db.Interaction) []interaction.Record {
	out := make([]interaction.Record, 0, len(rows))
	for i := range rows {
		out = append(out, recordOf(&rows[i]))
	}
	return out
}

// Interaction reads one interaction of a session.
func (r *Repo) Interaction(ctx context.Context, sessionID, id string) (interaction.Record, bool, error) {
	row, err := r.q(ctx).GetInteraction(ctx, db.GetInteractionParams{SessionID: sessionID, ID: id})
	ok, err := found("interaction", err)
	if !ok {
		return interaction.Record{}, false, err
	}
	return recordOf(&row), true, nil
}

// InsertInteraction inserts a pending interaction.
func (r *Repo) InsertInteraction(ctx context.Context, sessionID string, record *interaction.Record) error {
	if err := r.q(ctx).InsertInteraction(ctx, db.InsertInteractionParams{
		ID: record.ID, SessionID: sessionID, TurnID: record.TurnID, ItemID: null(record.ItemID), Kind: string(record.Kind),
		Payload: record.Payload, CreatedAt: record.CreatedAt.UnixMilli(),
	}); err != nil {
		return fmt.Errorf("insert interaction: %w", err)
	}
	return nil
}

// SaveInteraction writes an interaction's status, detachment, answer and resolution time.
func (r *Repo) SaveInteraction(ctx context.Context, sessionID string, record *interaction.Record) error {
	resolved := sql.NullInt64{}
	if record.ResolvedAt != nil {
		resolved = nullInt(record.ResolvedAt.UnixMilli())
	}
	if err := r.q(ctx).SaveInteraction(ctx, db.SaveInteractionParams{
		SessionID: sessionID, ID: record.ID, Status: string(record.Status), Detached: flag(record.Detached),
		Answer: null(record.Answer), ResolvedAt: resolved,
	}); err != nil {
		return fmt.Errorf("update interaction: %w", err)
	}
	return nil
}

// PendingInteractions lists a session's pending interactions.
func (r *Repo) PendingInteractions(ctx context.Context, sessionID string) ([]interaction.Record, error) {
	rows, err := r.q(ctx).PendingInteractions(ctx, sessionID)
	if err != nil {
		return nil, fmt.Errorf("select pending interactions: %w", err)
	}
	return recordsOf(rows), nil
}

// TurnInteractions lists the interactions of one turn.
func (r *Repo) TurnInteractions(ctx context.Context, sessionID, turnID string) ([]interaction.Record, error) {
	rows, err := r.q(ctx).TurnInteractions(ctx, db.TurnInteractionsParams{SessionID: sessionID, TurnID: turnID})
	if err != nil {
		return nil, fmt.Errorf("select turn interactions: %w", err)
	}
	return recordsOf(rows), nil
}
