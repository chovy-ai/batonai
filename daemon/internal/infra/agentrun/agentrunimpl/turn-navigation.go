package agentrunimpl

import (
	"context"
	"fmt"
	"math"
	"slices"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	db "github.com/chovy-ai/batonai/daemon/internal/infra/agentrun/agentrunimpl/persistence"
	"github.com/chovy-ai/batonai/shared/errs"
)

// TurnNavigation returns a bounded directory and optional transcript slice in the caller's snapshot.
func (s *Sessions) TurnNavigation(ctx context.Context, id string, query agentrun.TurnNavigationQuery) (agentrun.TurnNavigationPage, error) {
	if err := validateNavigation(query); err != nil {
		return agentrun.TurnNavigationPage{}, err
	}
	q := s.queries(ctx)
	bounds, err := q.TurnIndexBounds(ctx, id)
	if err != nil {
		return agentrun.TurnNavigationPage{}, fmt.Errorf("read session turn index bounds: %w", err)
	}
	entries, err := navigationEntries(ctx, q, id, query, &bounds)
	if err != nil {
		return agentrun.TurnNavigationPage{}, err
	}
	page := agentrun.TurnNavigationPage{Count: bounds.TurnCount, Entries: entries}
	if len(entries) > 0 {
		page.HasEarlier = entries[0].Index > bounds.FirstIndex
		page.HasLater = entries[len(entries)-1].Index < bounds.LastIndex
	}
	if query.IncludeTurns {
		for _, entry := range entries {
			content, err := s.ReadTurn(ctx, id, entry.TurnID)
			if err != nil {
				return agentrun.TurnNavigationPage{}, err
			}
			page.Turns = append(page.Turns, content)
		}
	}
	return page, nil
}

func validateNavigation(query agentrun.TurnNavigationQuery) error {
	if query.BeforeIndex < 0 || query.AfterIndex < 0 || query.AroundIndex < 0 || query.Limit < 0 || query.Limit > 50 {
		return errs.ErrInvalidArgument
	}
	positions := 0
	for _, value := range []int64{query.BeforeIndex, query.AfterIndex, query.AroundIndex} {
		if value > 0 {
			positions++
		}
	}
	if positions > 1 {
		return errs.ErrInvalidArgument
	}
	return nil
}

func navigationEntries(ctx context.Context, q *db.Queries, id string, query agentrun.TurnNavigationQuery, bounds *db.TurnIndexBoundsRow) ([]agentrun.TurnNavigationEntry, error) {
	limit := int64(query.Limit)
	if limit == 0 {
		limit = 20
	}
	if query.AroundIndex > 0 {
		if query.AroundIndex < bounds.FirstIndex || query.AroundIndex > bounds.LastIndex {
			return nil, errs.ErrInvalidArgument
		}
		query.AfterIndex = min(query.AroundIndex-1-limit/2, bounds.LastIndex-limit)
		query.AfterIndex = max(bounds.FirstIndex-1, query.AfterIndex)
	}
	if query.AfterIndex > 0 || query.AroundIndex > 0 {
		rows, err := q.NavigationAfter(ctx, db.NavigationAfterParams{SessionID: id, AfterIndex: query.AfterIndex, PageSize: limit})
		if err != nil {
			return nil, fmt.Errorf("read later turn directory: %w", err)
		}
		entries := make([]agentrun.TurnNavigationEntry, 0, len(rows))
		for _, row := range rows {
			entries = append(entries, agentrun.TurnNavigationEntry{TurnID: row.ID, Index: row.Seq, Preview: row.Preview})
		}
		return entries, nil
	}
	before := query.BeforeIndex
	if before == 0 {
		before = math.MaxInt64
	}
	rows, err := q.NavigationBefore(ctx, db.NavigationBeforeParams{SessionID: id, BeforeIndex: before, PageSize: limit})
	if err != nil {
		return nil, fmt.Errorf("read earlier turn directory: %w", err)
	}
	slices.Reverse(rows)
	entries := make([]agentrun.TurnNavigationEntry, 0, len(rows))
	for _, row := range rows {
		entries = append(entries, agentrun.TurnNavigationEntry{TurnID: row.ID, Index: row.Seq, Preview: row.Preview})
	}
	return entries, nil
}
