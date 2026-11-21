package agentconversationimpl

import (
	"context"
	"encoding/json"
	"fmt"
	"math"
	"slices"

	biz "github.com/chovy-ai/batonai/daemon/internal/biz/agentconversation"
	"github.com/chovy-ai/batonai/daemon/internal/platform/agentrun"
	db "github.com/chovy-ai/batonai/daemon/internal/platform/store/agentconversation"
	"github.com/chovy-ai/batonai/shared/errs"
)

// ListConversations reads the summaries and their list cursor in the same snapshot.
func (s *Service) ListConversations(ctx context.Context, after int64) (biz.ConversationList, error) {
	var out biz.ConversationList
	err := s.store.InReadTx(ctx, func(ctx context.Context) error {
		q := s.queries(ctx)
		seq, err := q.ListSeq(ctx)
		if err != nil {
			return fmt.Errorf("read list sequence: %w", err)
		}
		rows, err := q.ListConversations(ctx, after)
		if err != nil {
			return fmt.Errorf("list conversation summaries: %w", err)
		}
		out.ListSeq = seq
		for i := range rows {
			row := &rows[i]
			out.Conversations = append(out.Conversations, summary(row))
		}
		return nil
	})
	if err != nil {
		return out, fmt.Errorf("read conversation list: %w", err)
	}
	return out, nil
}

// GetConversation reads one conversation and its recent turns and queue atomically.
func (s *Service) GetConversation(ctx context.Context, id string, limit int32) (biz.Snapshot, error) {
	var out biz.Snapshot
	err := s.store.InReadTx(ctx, func(ctx context.Context) error {
		row, err := s.read(ctx, id)
		if err != nil {
			return err
		}
		out.Conversation, out.Settings, out.LastSeq = summary(&row), settings(&row), row.LastSeq
		q := s.queries(ctx)
		out.Turns, err = listTurns(ctx, q, id, 0, limit)
		if err != nil {
			return err
		}
		out.Queue, err = queueContent(ctx, q, &row)
		return err
	})
	if err != nil {
		return out, fmt.Errorf("read conversation snapshot: %w", err)
	}
	return out, nil
}

// ListTurns reads an older page of complete turn content.
func (s *Service) ListTurns(ctx context.Context, id string, before int64, limit int32) (biz.TurnPage, error) {
	var page biz.TurnPage
	err := s.store.InReadTx(ctx, func(ctx context.Context) error {
		if _, err := s.read(ctx, id); err != nil {
			return err
		}
		var err error
		page, err = listTurns(ctx, s.queries(ctx), id, before, limit)
		return err
	})
	if err != nil {
		return page, fmt.Errorf("read turn page: %w", err)
	}
	return page, nil
}

// ListEvents reads the sequence after a cursor, including non-final events.
func (s *Service) ListEvents(ctx context.Context, id string, after int64, limit int32) (biz.EventPage, error) {
	if after < 0 || limit < 0 {
		return biz.EventPage{}, errs.ErrInvalidArgument
	}
	var page biz.EventPage
	err := s.store.InReadTx(ctx, func(ctx context.Context) error {
		row, err := s.read(ctx, id)
		if err != nil {
			return err
		}
		q := s.queries(ctx)
		if limit == 0 || limit > 500 {
			limit = 500
		}
		rows, err := q.ListEvents(ctx, db.ListEventsParams{ConversationID: id, Seq: after, Limit: int64(limit)})
		if err != nil {
			return fmt.Errorf("list conversation events: %w", err)
		}
		page.LastSeq = row.LastSeq
		page.Events, err = mapEvents(ctx, q, rows)
		return err
	})
	if err != nil {
		return page, fmt.Errorf("read event page: %w", err)
	}
	return page, nil
}

// GetQueue reads the current queue and its queued submissions.
func (s *Service) GetQueue(ctx context.Context, id string) (biz.QueueContent, error) {
	var out biz.QueueContent
	err := s.store.InReadTx(ctx, func(ctx context.Context) error {
		row, err := s.read(ctx, id)
		if err != nil {
			return err
		}
		out, err = queueContent(ctx, s.queries(ctx), &row)
		return err
	})
	if err != nil {
		return out, fmt.Errorf("read queue snapshot: %w", err)
	}
	return out, nil
}

func listTurns(ctx context.Context, q *db.Queries, id string, before int64, limit int32) (biz.TurnPage, error) {
	if before < 0 || limit < 0 {
		return biz.TurnPage{}, errs.ErrInvalidArgument
	}
	if before == 0 {
		before = math.MaxInt64
	}
	if limit == 0 {
		limit = 10
	}
	rows, err := q.ListTurns(ctx, db.ListTurnsParams{ConversationID: id, BeforeIndex: before, PageSize: int64(limit) + 1})
	if err != nil {
		return biz.TurnPage{}, fmt.Errorf("list conversation turns: %w", err)
	}
	more := len(rows) > int(limit)
	if more {
		rows = rows[:limit]
	}
	slices.Reverse(rows)
	out := biz.TurnPage{HasOlderTurns: more}
	for i := range rows {
		row := &rows[i]
		content, err := readTurn(ctx, q, row)
		if err != nil {
			return biz.TurnPage{}, err
		}
		out.Turns = append(out.Turns, content)
	}
	return out, nil
}

func readTurn(ctx context.Context, q *db.Queries, row *db.Turn) (biz.TurnContent, error) {
	out := biz.TurnContent{Turn: turnResource(row)}
	messages, err := q.TurnMessages(ctx, row.ID)
	if err != nil {
		return biz.TurnContent{}, fmt.Errorf("read turn messages: %w", err)
	}
	for i := range messages {
		row := &messages[i]
		message, err := readMessage(ctx, q, row)
		if err != nil {
			return biz.TurnContent{}, err
		}
		out.Messages = append(out.Messages, message)
	}
	events, err := q.TurnEvents(ctx, db.TurnEventsParams{
		ConversationID: row.ConversationID, TurnID: stringValue(row.ID), FinalOnly: row.Status != string(agentrun.TurnRunning),
	})
	if err != nil {
		return biz.TurnContent{}, fmt.Errorf("read turn events: %w", err)
	}
	out.Events, err = mapEvents(ctx, q, events)
	if err != nil {
		return biz.TurnContent{}, err
	}
	interactions, err := q.TurnInteractions(ctx, row.ID)
	if err != nil {
		return biz.TurnContent{}, fmt.Errorf("read turn interactions: %w", err)
	}
	for i := range interactions {
		out.Interactions = append(out.Interactions, interactionResource(&interactions[i]))
	}
	return out, nil
}

func mapEvents(ctx context.Context, q *db.Queries, rows []db.Event) ([]biz.Event, error) {
	out := make([]biz.Event, 0, len(rows))
	for i := range rows {
		row := &rows[i]
		event, err := mapEvent(ctx, q, row)
		if err != nil {
			return nil, err
		}
		out = append(out, event)
	}
	return out, nil
}

func readMessage(ctx context.Context, q *db.Queries, row *db.TurnMessagesRow) (biz.Message, error) {
	files, err := q.MessageFiles(ctx, row.ID)
	if err != nil {
		return biz.Message{}, fmt.Errorf("read message files: %w", err)
	}
	message := biz.Message{
		ID: row.ID, TurnID: row.TurnID, Role: row.Role, SubmissionID: row.SubmissionID,
		Text: row.Text, Files: make([]biz.FileRef, 0, len(files)), Steered: row.Steered != 0, CreatedAt: instant(row.CreatedAt),
	}
	if err := json.Unmarshal([]byte(row.Paths), &message.Paths); err != nil {
		return biz.Message{}, fmt.Errorf("decode message paths: %w", err)
	}
	for _, file := range files {
		message.Files = append(message.Files, biz.FileRef{ID: file.FileID, Name: file.Name, MimeType: file.MimeType, Size: file.Size})
	}
	return message, nil
}

func queueContent(ctx context.Context, q *db.Queries, row *db.Conversation) (biz.QueueContent, error) {
	items, err := q.QueuedSubmissions(ctx, row.ID)
	if err != nil {
		return biz.QueueContent{}, fmt.Errorf("read queued submissions: %w", err)
	}
	out := biz.QueueContent{Queue: biz.Queue{
		Revision: row.QueueRevision, Paused: row.QueuePaused != 0,
		Reason: reason(row.QueueErrorCode, row.QueueErrorMsg), SubmissionIDs: make([]string, 0, len(items)),
	}}
	for i := range items {
		item := &items[i]
		out.Submissions = append(out.Submissions, submissionResource(item))
		out.Queue.SubmissionIDs = append(out.Queue.SubmissionIDs, item.ID)
	}
	return out, nil
}

func summary(row *db.Conversation) biz.Conversation {
	state := biz.StatusIdle
	if row.ActiveTurnID.Valid {
		state = biz.StatusRunning
	}
	return biz.Conversation{
		ID: row.ID, ListSeq: row.ListSeq, Provider: agentrun.Provider(row.Provider), Title: row.Title,
		Cwd: row.Cwd, Status: state, Archived: row.Archived != 0, QueueCount: count32(row.QueueCount),
		PendingInteractionCount: count32(row.PendingInteractions), LastMessagePreview: row.LastMessagePreview,
		CreatedAt: instant(row.CreatedAt), UpdatedAt: instant(row.UpdatedAt),
	}
}

func settings(row *db.Conversation) biz.Settings {
	return biz.Settings{
		Model: row.Model.String, ReasoningEffort: row.ReasoningEffort.String,
		ServiceTier: row.ServiceTier.String, PermissionMode: agentrun.PermissionMode(row.PermissionMode),
	}
}

func turnResource(row *db.Turn) biz.Turn {
	var usage *agentrun.Usage
	if row.InputTokens.Valid {
		usage = &agentrun.Usage{
			InputTokens: row.InputTokens.Int64, CachedInputTokens: row.CachedInputTokens.Int64,
			OutputTokens: row.OutputTokens.Int64, ReasoningTokens: row.ReasoningTokens.Int64, CostUSD: row.CostUsd.Float64,
		}
	}
	return biz.Turn{
		ID: row.ID, Index: row.Seq, Status: agentrun.TurnStatus(row.Status),
		Reason: reason(row.ErrorCode, row.ErrorMsg), Usage: usage,
		StartedAt: instant(row.StartedAt), CompletedAt: optionalTime(row.EndedAt),
	}
}

func interactionResource(row *db.Interaction) biz.Interaction {
	var answer json.RawMessage
	if row.Answer.Valid {
		answer = json.RawMessage(row.Answer.String)
	}
	return biz.Interaction{
		ID: row.ID, TurnID: row.TurnID, ItemID: row.ItemID.String,
		Kind: agentrun.InteractionKind(row.Kind), Status: agentrun.InteractionStatus(row.Status), Detached: row.Detached != 0,
		Request: json.RawMessage(row.Payload), Answer: answer,
		CreatedAt: instant(row.CreatedAt), ResolvedAt: optionalTime(row.ResolvedAt),
	}
}

func submissionResource(row *db.Submission) biz.Submission {
	return biz.Submission{
		ID: row.ID, Status: row.Status, MessageID: row.MessageID.String,
		Item: json.RawMessage(row.Item), CreatedAt: instant(row.CreatedAt),
	}
}
