package conversation

import (
	"context"
	"encoding/json"
	"fmt"
	"math"
	"slices"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/interaction"
	"github.com/chovy-ai/batonai/shared/errs"
)

// Read page sizes.
const (
	defaultTurnPage   = 10
	maxTurnPage       = 50
	defaultNavigation = 20
	maxNavigation     = 50
	maxEventPage      = 500
)

// GetConversation reads a session's summary, settings, newest turns, queue and last seq in one
// read snapshot.
func (e *Engine) GetConversation(ctx context.Context, id string, turnLimit int32) (contract.Snapshot, error) {
	var out contract.Snapshot
	err := e.tx.InReadTx(ctx, func(ctx context.Context) error {
		row, err := e.readSession(ctx, id)
		if err != nil {
			return err
		}
		if out.Conversation, err = e.summaryOf(ctx, &row); err != nil {
			return err
		}
		out.Settings, out.LastSeq = row.Settings, row.LastSeq
		if out.Turns, err = e.turnPage(ctx, id, 0, turnLimit); err != nil {
			return err
		}
		out.Queue, err = e.queueContent(ctx, &row)
		return err
	})
	if err != nil {
		return contract.Snapshot{}, fmt.Errorf("read conversation snapshot: %w", err)
	}
	return out, nil
}

// ListTurns reads the turns before a 1-based index (0 for the newest), oldest first.
func (e *Engine) ListTurns(ctx context.Context, id string, beforeIndex int64, limit int32) (contract.TurnPage, error) {
	var out contract.TurnPage
	err := e.tx.InReadTx(ctx, func(ctx context.Context) error {
		if _, err := e.readSession(ctx, id); err != nil {
			return err
		}
		var err error
		out, err = e.turnPage(ctx, id, beforeIndex, limit)
		return err
	})
	if err != nil {
		return contract.TurnPage{}, fmt.Errorf("list conversation turns: %w", err)
	}
	return out, nil
}

func (e *Engine) turnPage(ctx context.Context, id string, before int64, limit int32) (contract.TurnPage, error) {
	if before < 0 || limit < 0 {
		return contract.TurnPage{}, errs.ErrInvalidArgument
	}
	if before == 0 {
		before = math.MaxInt64
	}
	if limit == 0 {
		limit = defaultTurnPage
	}
	limit = min(limit, maxTurnPage)
	rows, err := e.repo.TurnsBefore(ctx, id, before, int64(limit)+1)
	if err != nil {
		return contract.TurnPage{}, fmt.Errorf("read turns: %w", err)
	}
	out := contract.TurnPage{HasOlderTurns: len(rows) > int(limit)}
	if out.HasOlderTurns {
		rows = rows[:limit]
	}
	slices.Reverse(rows)
	out.Turns, err = e.turnContents(ctx, id, rows)
	return out, err
}

// turnContents reads the messages, items and interactions of turns, keeping the turn order.
func (e *Engine) turnContents(ctx context.Context, sessionID string, turns []TurnRow) ([]contract.TurnContent, error) {
	ids := make([]string, 0, len(turns))
	byTurn := make(map[string]*contract.TurnContent, len(turns))
	out := make([]contract.TurnContent, len(turns))
	for i := range turns {
		ids = append(ids, turns[i].ID)
		out[i] = contract.TurnContent{
			Turn: turns[i].Resource(), Messages: []contract.Message{}, Items: []contract.SessionItem{},
			Interactions: []contract.Interaction{},
		}
		byTurn[turns[i].ID] = &out[i]
	}
	messages, err := e.messagesOf(ctx, sessionID, ids)
	if err != nil {
		return nil, err
	}
	for i := range messages {
		content := byTurn[messages[i].TurnID]
		content.Messages = append(content.Messages, messages[i])
	}
	items, err := e.repo.TurnItems(ctx, sessionID, ids)
	if err != nil {
		return nil, fmt.Errorf("read turn items: %w", err)
	}
	for i := range items {
		content := byTurn[items[i].TurnID]
		content.Items = append(content.Items, items[i].Resource())
	}
	records, err := e.repo.InteractionsOfTurns(ctx, sessionID, ids)
	if err != nil {
		return nil, fmt.Errorf("read turn interactions: %w", err)
	}
	for i := range records {
		content := byTurn[records[i].TurnID]
		content.Interactions = append(content.Interactions, records[i].Resource())
	}
	return out, nil
}

// messagesOf reads messages of turns and completes their files' mime type and size.
func (e *Engine) messagesOf(ctx context.Context, sessionID string, turnIDs []string) ([]contract.Message, error) {
	messages, err := e.repo.Messages(ctx, sessionID, turnIDs)
	if err != nil {
		return nil, fmt.Errorf("read turn messages: %w", err)
	}
	for i := range messages {
		for j := range messages[i].Files {
			e.describeFile(ctx, &messages[i].Files[j])
		}
	}
	return messages, nil
}

// describeFile fills a retained file's mime type and size from the file store. A file that
// cannot be read keeps its ID and name; the failure is logged.
func (e *Engine) describeFile(ctx context.Context, ref *contract.FileRef) {
	file, err := e.files.Get(ctx, ref.ID)
	if err != nil {
		e.logger.WarnContext(ctx, "describe session file", "file_id", ref.ID, "error", err)
		return
	}
	ref.MimeType, ref.Size = file.MimeType, file.Size
}

// Resource is the item's read model.
func (r *ItemRow) Resource() contract.SessionItem {
	return contract.SessionItem{
		ItemID: r.ItemID, Seq: r.Seq, TurnID: r.TurnID, Kind: r.Kind, Status: r.Status,
		Payload: json.RawMessage(r.Payload), UpdatedAt: instant(r.UpdatedAt),
	}
}

// GetTurnNavigation reads a bounded turn directory before, after or around an index, with the
// transcript of those turns when asked, in one read snapshot.
func (e *Engine) GetTurnNavigation(ctx context.Context, id string, query contract.TurnNavigationQuery) (contract.TurnNavigationPage, error) {
	if err := validateNavigation(&query); err != nil {
		return contract.TurnNavigationPage{}, fmt.Errorf("read turn navigation: %w", err)
	}
	var out contract.TurnNavigationPage
	err := e.tx.InReadTx(ctx, func(ctx context.Context) error {
		if _, err := e.readSession(ctx, id); err != nil {
			return err
		}
		bounds, err := e.repo.TurnBounds(ctx, id)
		if err != nil {
			return fmt.Errorf("read turn bounds: %w", err)
		}
		entries, err := e.navigationEntries(ctx, id, &query, &bounds)
		if err != nil {
			return err
		}
		out = contract.TurnNavigationPage{Count: bounds.Count, Entries: entries}
		if len(entries) > 0 {
			out.HasEarlier = entries[0].Index > bounds.First
			out.HasLater = entries[len(entries)-1].Index < bounds.Last
		}
		if query.IncludeTurns {
			out.Turns, err = e.navigationTurns(ctx, id, entries)
		}
		return err
	})
	if err != nil {
		return contract.TurnNavigationPage{}, fmt.Errorf("read turn navigation: %w", err)
	}
	return out, nil
}

func validateNavigation(query *contract.TurnNavigationQuery) error {
	if query.BeforeIndex < 0 || query.AfterIndex < 0 || query.AroundIndex < 0 || query.Limit < 0 || query.Limit > maxNavigation {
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
	if query.Limit == 0 {
		query.Limit = defaultNavigation
	}
	return nil
}

func (e *Engine) navigationEntries(ctx context.Context, id string, query *contract.TurnNavigationQuery, bounds *TurnBounds) ([]contract.TurnNavigationEntry, error) {
	limit := int64(query.Limit)
	after := query.AfterIndex
	if query.AroundIndex > 0 {
		if query.AroundIndex < bounds.First || query.AroundIndex > bounds.Last {
			return nil, errs.ErrInvalidArgument
		}
		after = max(bounds.First-1, min(query.AroundIndex-1-limit/2, bounds.Last-limit))
	}
	if query.AfterIndex > 0 || query.AroundIndex > 0 {
		entries, err := e.repo.NavigationAfter(ctx, id, after, limit)
		if err != nil {
			return nil, fmt.Errorf("read later turns: %w", err)
		}
		return entries, nil
	}
	before := query.BeforeIndex
	if before == 0 {
		before = math.MaxInt64
	}
	entries, err := e.repo.NavigationBefore(ctx, id, before, limit)
	if err != nil {
		return nil, fmt.Errorf("read earlier turns: %w", err)
	}
	slices.Reverse(entries)
	return entries, nil
}

func (e *Engine) navigationTurns(ctx context.Context, id string, entries []contract.TurnNavigationEntry) ([]contract.TurnContent, error) {
	rows := make([]TurnRow, 0, len(entries))
	for _, entry := range entries {
		row, ok, err := e.repo.Turn(ctx, id, entry.TurnID)
		if err != nil {
			return nil, fmt.Errorf("read navigated turn: %w", err)
		}
		if ok {
			rows = append(rows, row)
		}
	}
	return e.turnContents(ctx, id, rows)
}

// ListEvents reads stored events after a seq (at most 500 per page). Expired reports that events
// after afterSeq were already purged, so the client rereads the session instead.
func (e *Engine) ListEvents(ctx context.Context, id string, afterSeq int64, limit int32) (contract.EventPage, error) {
	if afterSeq < 0 || limit < 0 {
		return contract.EventPage{}, fmt.Errorf("list session events: %w", errs.ErrInvalidArgument)
	}
	if limit == 0 || limit > maxEventPage {
		limit = maxEventPage
	}
	var out contract.EventPage
	err := e.tx.InReadTx(ctx, func(ctx context.Context) error {
		row, err := e.readSession(ctx, id)
		if err != nil {
			return err
		}
		out = contract.EventPage{LastSeq: row.LastSeq, Events: []contract.Event{}}
		if afterSeq >= row.LastSeq {
			return nil
		}
		first, err := e.repo.FirstRetainedSeq(ctx, id)
		if err != nil {
			return fmt.Errorf("read retained events: %w", err)
		}
		if first == 0 || afterSeq+1 < first {
			out.Expired = true
			return nil
		}
		out.Events, err = e.repo.Events(ctx, id, afterSeq, int64(limit))
		return wrapNonNil("read events", err)
	})
	if err != nil {
		return contract.EventPage{}, fmt.Errorf("list session events: %w", err)
	}
	return out, nil
}

// ListInteractions lists a session's interactions by creation time, optionally only pending ones.
func (e *Engine) ListInteractions(ctx context.Context, sessionID string, pendingOnly bool) ([]contract.Interaction, error) {
	var records []interaction.Record
	err := e.tx.InReadTx(ctx, func(ctx context.Context) error {
		if _, err := e.readSession(ctx, sessionID); err != nil {
			return err
		}
		var err error
		records, err = e.repo.ListInteractions(ctx, sessionID, pendingOnly)
		return wrapNonNil("read interactions", err)
	})
	if err != nil {
		return nil, fmt.Errorf("list session interactions: %w", err)
	}
	out := make([]contract.Interaction, 0, len(records))
	for i := range records {
		out = append(out, records[i].Resource())
	}
	return out, nil
}
