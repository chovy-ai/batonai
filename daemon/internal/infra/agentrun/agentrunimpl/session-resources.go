package agentrunimpl

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"math"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	db "github.com/chovy-ai/batonai/daemon/internal/infra/agentrun/agentrunimpl/persistence"
	"github.com/chovy-ai/batonai/shared/errs"
)

const maxPreviewDiff = 512 * 1024

// ListResources reads one bounded event page and projects compact attachment and change records.
func (s *Sessions) ListResources(ctx context.Context, id string, before int64, limit int32) (agentrun.ResourcePage, error) {
	if before < 0 || limit < 0 {
		return agentrun.ResourcePage{}, errs.ErrInvalidArgument
	}
	if before == 0 {
		before = math.MaxInt64
	}
	if limit == 0 || limit > 50 {
		limit = 50
	}
	q := s.queries(ctx)
	incomplete, err := q.IncompleteWorkspaceChanges(ctx, id)
	if err != nil {
		return agentrun.ResourcePage{}, fmt.Errorf("read workspace resource coverage: %w", err)
	}
	rows, err := q.ResourceEvents(ctx, db.ResourceEventsParams{
		SessionID: id, BeforeSeq: before, PageSize: int64(limit) + 1,
	})
	if err != nil {
		return agentrun.ResourcePage{}, fmt.Errorf("list resources by event cursor: %w", err)
	}
	page := agentrun.ResourcePage{Entries: make([]agentrun.SessionResource, 0, len(rows)), Incomplete: incomplete}
	if len(rows) > int(limit) {
		rows = rows[:limit]
		page.NextBefore = rows[len(rows)-1].Seq
	}
	for i := range rows {
		entries, err := projectResourceEvent(&rows[i])
		if err != nil {
			return agentrun.ResourcePage{}, err
		}
		page.Entries = append(page.Entries, entries...)
	}
	return page, nil
}

func projectResourceEvent(row *db.Event) ([]agentrun.SessionResource, error) {
	if row.Type == agentrun.EventMessageCreated {
		var message agentrun.Message
		if err := json.Unmarshal([]byte(row.Payload), &message); err != nil {
			return nil, fmt.Errorf("decode message resource references: %w", err)
		}
		out := make([]agentrun.SessionResource, 0, len(message.Files))
		for _, file := range message.Files {
			out = append(out, agentrun.SessionResource{Seq: row.Seq, TurnID: row.TurnID.String, File: &file})
		}
		return out, nil
	}
	item, err := decodeResourceItem(row)
	if err != nil {
		return nil, err
	}
	if item.FileID != "" {
		return []agentrun.SessionResource{{
			Seq: row.Seq, TurnID: row.TurnID.String,
			File: &agentrun.FileRef{ID: item.FileID, Name: "智能体生成的图片", MimeType: item.MimeType},
		}}, nil
	}
	if item.Changes == nil {
		return nil, nil
	}
	out := make([]agentrun.SessionResource, 0, len(*item.Changes))
	for i, change := range *item.Changes {
		out = append(out, agentrun.SessionResource{
			Seq: row.Seq, TurnID: row.TurnID.String,
			Change: &agentrun.ChangeRevision{
				Index: count32(int64(i)), Path: change.Path, MovePath: change.MovePath, Kind: change.Kind,
				HasDiff: change.Diff != "", Status: item.Status, Evidence: change.Evidence,
			},
		})
	}
	return out, nil
}

// ReadChange resolves a patch from the requested session, sequence and edit index.
func (s *Sessions) ReadChange(ctx context.Context, id string, seq int64, index int32) (agentrun.FileEdit, error) {
	if seq <= 0 || index < 0 {
		return agentrun.FileEdit{}, errs.ErrInvalidArgument
	}
	row, err := s.queries(ctx).ResourceEvent(ctx, db.ResourceEventParams{SessionID: id, Seq: seq})
	if errors.Is(err, sql.ErrNoRows) {
		return agentrun.FileEdit{}, errs.ErrInvalidArgument
	}
	if err != nil {
		return agentrun.FileEdit{}, fmt.Errorf("read file revision event: %w", err)
	}
	item, err := decodeResourceItem(&row)
	if err != nil {
		return agentrun.FileEdit{}, err
	}
	if item.Changes == nil || int(index) >= len(*item.Changes) {
		return agentrun.FileEdit{}, errs.ErrInvalidArgument
	}
	change := (*item.Changes)[index]
	if len(change.Diff) > maxPreviewDiff {
		return agentrun.FileEdit{}, fmt.Errorf("file revision exceeds the preview size: %w", errs.ErrInvalidArgument)
	}
	return change, nil
}

func decodeResourceItem(row *db.Event) (agentrun.Item, error) {
	var item agentrun.Item
	if err := json.Unmarshal([]byte(row.Payload), &item); err != nil {
		return item, fmt.Errorf("decode resource item: %w", err)
	}
	return item, nil
}
