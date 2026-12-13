package conversation

import (
	"context"
	"fmt"
	"strings"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/list"
)

// ListConversations reads one keyset page of a main-list segment (B15) with the providers'
// default permissions, in one read snapshot. Counts are computed at read time.
func (e *Engine) ListConversations(ctx context.Context, query contract.ListQuery) (contract.ConversationPage, error) {
	segment, err := list.SegmentOf(query.Segment)
	if err != nil {
		return contract.ConversationPage{}, fmt.Errorf("list conversations: %w", err)
	}
	limit, after, err := pageOf(query.Segment, query.Cursor, query.Limit)
	if err != nil {
		return contract.ConversationPage{}, fmt.Errorf("list conversations: %w", err)
	}
	var out contract.ConversationPage
	err = e.tx.InReadTx(ctx, func(ctx context.Context) error {
		rows, err := e.repo.ListSegment(ctx, segment, after, int64(limit)+1)
		if err != nil {
			return fmt.Errorf("read list segment: %w", err)
		}
		if out, err = e.summaryPage(ctx, rows, limit, query.Segment); err != nil {
			return err
		}
		if out.ProviderPermissions, err = e.repo.ProviderPermissions(ctx); err != nil {
			return fmt.Errorf("read provider permissions: %w", err)
		}
		return nil
	})
	if err != nil {
		return contract.ConversationPage{}, fmt.Errorf("list conversations: %w", err)
	}
	return out, nil
}

// SearchConversations pages the main sessions, archived ones included, whose title contains the
// query (ASCII case-insensitive), newest first.
func (e *Engine) SearchConversations(ctx context.Context, query contract.SearchQuery) (contract.ConversationPage, error) {
	limit, after, err := pageOf(list.ScopeSearch, query.Cursor, query.Limit)
	if err != nil {
		return contract.ConversationPage{}, fmt.Errorf("search conversations: %w", err)
	}
	text := strings.TrimSpace(query.Query)
	var out contract.ConversationPage
	err = e.tx.InReadTx(ctx, func(ctx context.Context) error {
		rows, err := e.repo.SearchSessions(ctx, text, after, int64(limit)+1)
		if err != nil {
			return fmt.Errorf("read title matches: %w", err)
		}
		out, err = e.summaryPage(ctx, rows, limit, list.ScopeSearch)
		return err
	})
	if err != nil {
		return contract.ConversationPage{}, fmt.Errorf("search conversations: %w", err)
	}
	return out, nil
}

func pageOf(scope, cursor string, limit int32) (int32, list.Cursor, error) {
	size, err := list.Limit(limit)
	if err != nil {
		return 0, list.Cursor{}, fmt.Errorf("read page size: %w", err)
	}
	after, err := list.Decode(scope, cursor)
	if err != nil {
		return 0, list.Cursor{}, fmt.Errorf("read page cursor: %w", err)
	}
	return size, after, nil
}

// summaryPage trims rows read with limit+1 and builds their summaries and the next cursor.
func (e *Engine) summaryPage(ctx context.Context, rows []SessionRow, limit int32, scope string) (contract.ConversationPage, error) {
	rows, next := list.Page(rows, limit, scope, func(row *SessionRow) list.Cursor {
		return list.Cursor{SentAt: row.LastTurnSentAt, ID: row.ID}
	})
	out := contract.ConversationPage{Conversations: make([]contract.Conversation, 0, len(rows)), NextCursor: next}
	for i := range rows {
		summary, err := e.summaryOf(ctx, &rows[i])
		if err != nil {
			return contract.ConversationPage{}, err
		}
		out.Conversations = append(out.Conversations, summary)
	}
	return out, nil
}
