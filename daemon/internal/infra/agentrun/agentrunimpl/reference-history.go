package agentrunimpl

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"math"
	"slices"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	db "github.com/chovy-ai/batonai/daemon/internal/infra/agentrun/agentrunimpl/persistence"
	"github.com/chovy-ai/batonai/shared/errs"
)

// ReferenceMessages snapshots a bounded transcript prefix without copying provider state.
func (s *Sessions) ReferenceMessages(ctx context.Context, id, throughTurnID string) (agentrun.ReferenceHistory, error) {
	q := s.queries(ctx)
	through := int64(math.MaxInt64)
	if throughTurnID != "" {
		row, err := q.GetTurn(ctx, throughTurnID)
		if errors.Is(err, sql.ErrNoRows) || (err == nil && row.SessionID != id) {
			return agentrun.ReferenceHistory{}, errs.ErrInvalidArgument
		}
		if err != nil {
			return agentrun.ReferenceHistory{}, fmt.Errorf("resolve reference turn: %w", err)
		}
		through = row.Seq
	}
	rows, err := q.ConversationReferenceMessages(ctx, db.ConversationReferenceMessagesParams{SessionID: id, ThroughIndex: through})
	if err != nil {
		return agentrun.ReferenceHistory{}, fmt.Errorf("read reference messages: %w", err)
	}
	out := agentrun.ReferenceHistory{Omitted: len(rows) > agentrun.ReferenceMessageLimit}
	rows = rows[:min(len(rows), agentrun.ReferenceMessageLimit)]
	slices.Reverse(rows)
	for i := range rows {
		row := &rows[i]
		out.Messages = append(out.Messages, agentrun.ReferenceMessage{Role: row.Role, Text: row.Body, Truncated: row.Truncated != 0})
	}
	return out, nil
}
