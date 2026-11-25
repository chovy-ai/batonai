package agentrunimpl

import (
	"context"
	"database/sql"
	"encoding/json"
	"fmt"
	"math"
	"slices"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	db "github.com/chovy-ai/batonai/daemon/internal/infra/agentrun/agentrunimpl/persistence"
	"github.com/chovy-ai/batonai/shared/errs"
)

func listTurns(ctx context.Context, q *db.Queries, id string, before int64, limit int32) (agentrun.TurnPage, error) {
	if before < 0 || limit < 0 {
		return agentrun.TurnPage{}, errs.ErrInvalidArgument
	}
	if before == 0 {
		before = math.MaxInt64
	}
	if limit == 0 {
		limit = 10
	}
	rows, err := q.ListTurns(ctx, db.ListTurnsParams{SessionID: id, BeforeIndex: before, PageSize: int64(limit) + 1})
	if err != nil {
		return agentrun.TurnPage{}, fmt.Errorf("list session turns: %w", err)
	}
	more := len(rows) > int(limit)
	if more {
		rows = rows[:limit]
	}
	slices.Reverse(rows)
	out := agentrun.TurnPage{HasOlderTurns: more}
	for i := range rows {
		row := &rows[i]
		content, err := readTurn(ctx, q, row)
		if err != nil {
			return agentrun.TurnPage{}, err
		}
		out.Turns = append(out.Turns, content)
	}
	return out, nil
}

func readTurn(ctx context.Context, q *db.Queries, row *db.Turn) (agentrun.TurnContent, error) {
	out := agentrun.TurnContent{Turn: turnResource(row)}
	messages, err := q.TurnMessages(ctx, row.ID)
	if err != nil {
		return agentrun.TurnContent{}, fmt.Errorf("read turn messages: %w", err)
	}
	for i := range messages {
		row := &messages[i]
		message, err := readMessage(ctx, q, row)
		if err != nil {
			return agentrun.TurnContent{}, err
		}
		out.Messages = append(out.Messages, message)
	}
	events, err := q.TurnEvents(ctx, db.TurnEventsParams{
		SessionID: row.SessionID, TurnID: stringValue(row.ID), FinalOnly: row.Status != string(agentrun.TurnRunning),
	})
	if err != nil {
		return agentrun.TurnContent{}, fmt.Errorf("read turn events: %w", err)
	}
	out.Events, err = mapEvents(ctx, q, events)
	if err != nil {
		return agentrun.TurnContent{}, err
	}
	interactions, err := q.TurnInteractions(ctx, row.ID)
	if err != nil {
		return agentrun.TurnContent{}, fmt.Errorf("read turn interactions: %w", err)
	}
	for i := range interactions {
		out.Interactions = append(out.Interactions, interactionResource(&interactions[i]))
	}
	return out, nil
}

func mapEvents(ctx context.Context, q *db.Queries, rows []db.Event) ([]agentrun.SessionEvent, error) {
	out := make([]agentrun.SessionEvent, 0, len(rows))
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

func readMessage(ctx context.Context, q *db.Queries, row *db.Message) (agentrun.Message, error) {
	files, err := q.MessageFiles(ctx, row.ID)
	if err != nil {
		return agentrun.Message{}, fmt.Errorf("read message files: %w", err)
	}
	message := agentrun.Message{
		ID: row.ID, TurnID: row.TurnID, Role: row.Role, SubmissionID: row.SubmissionID, Kind: row.Kind,
		Text: row.Text, Files: make([]agentrun.FileRef, 0, len(files)), Steered: row.Steered != 0, CreatedAt: instant(row.CreatedAt),
	}
	if err := json.Unmarshal([]byte(row.Paths), &message.Paths); err != nil {
		return agentrun.Message{}, fmt.Errorf("decode message paths: %w", err)
	}
	for _, file := range files {
		message.Files = append(message.Files, agentrun.FileRef{ID: file.FileID, Name: file.Name, MimeType: file.MimeType, Size: file.Size})
	}
	return message, nil
}

func settings(row *db.Session) agentrun.Settings {
	return agentrun.Settings{
		Model: row.Model.String, ReasoningEffort: row.ReasoningEffort.String,
		ServiceTier: row.ServiceTier.String, PermissionMode: agentrun.PermissionMode(row.PermissionMode),
	}
}

func turnResource(row *db.Turn) agentrun.Turn {
	var usage *agentrun.Usage
	if row.InputTokens.Valid {
		usage = &agentrun.Usage{
			InputTokens: row.InputTokens.Int64, CachedInputTokens: row.CachedInputTokens.Int64,
			OutputTokens: row.OutputTokens.Int64, ReasoningTokens: row.ReasoningTokens.Int64, CostUSD: row.CostUsd.Float64,
		}
	}
	return agentrun.Turn{
		ID: row.ID, Index: row.Seq, Status: agentrun.TurnStatus(row.Status),
		Reason: reason(row.ErrorCode, row.ErrorMsg), Usage: usage,
		StartedAt: instant(row.StartedAt), CompletedAt: optionalTime(row.EndedAt),
	}
}

func interactionResource(row *db.Interaction) agentrun.SessionInteraction {
	var answer json.RawMessage
	if row.Answer.Valid {
		answer = json.RawMessage(row.Answer.String)
	}
	return agentrun.SessionInteraction{
		ID: row.ID, TurnID: row.TurnID, ItemID: row.ItemID.String,
		Kind: agentrun.InteractionKind(row.Kind), Status: agentrun.InteractionStatus(row.Status), Detached: row.Detached != 0,
		Request: json.RawMessage(row.Payload), Answer: answer,
		CreatedAt: instant(row.CreatedAt), ResolvedAt: optionalTime(row.ResolvedAt),
	}
}

// Get reads a session in the caller's snapshot.
func (s *Sessions) Get(ctx context.Context, id string) (agentrun.Session, error) {
	row, err := s.read(ctx, id)
	if err != nil {
		return agentrun.Session{}, err
	}
	return sessionResource(&row), nil
}

// GetMany reads sessions in the caller's snapshot.
func (s *Sessions) GetMany(ctx context.Context, ids []string) ([]agentrun.Session, error) {
	var out []agentrun.Session
	q := s.queries(ctx)
	// Keep each query below SQLite's bind-variable limit.
	for batch := range slices.Chunk(ids, 500) {
		rows, err := q.GetSessions(ctx, batch)
		if err != nil {
			return nil, fmt.Errorf("read sessions: %w", err)
		}
		for i := range rows {
			out = append(out, sessionResource(&rows[i]))
		}
	}
	return out, nil
}

// ListRecoverable lists sessions with a stale handle or a running turn.
func (s *Sessions) ListRecoverable(ctx context.Context, ownerKind string) ([]agentrun.Session, error) {
	rows, err := s.queries(ctx).ListRecoverable(ctx, ownerKind)
	if err != nil {
		return nil, fmt.Errorf("list recoverable sessions: %w", err)
	}
	return sessionResources(rows), nil
}

func sessionResources(rows []db.Session) []agentrun.Session {
	out := make([]agentrun.Session, len(rows))
	for i := range rows {
		out[i] = sessionResource(&rows[i])
	}
	return out
}

// ListTurns reads older turns and their contents in the caller's snapshot.
func (s *Sessions) ListTurns(ctx context.Context, id string, before int64, limit int32) (agentrun.TurnPage, error) {
	return listTurns(ctx, s.queries(ctx), id, before, limit)
}

// ReadTurn reads one turn from the given session.
func (s *Sessions) ReadTurn(ctx context.Context, id, turnID string) (agentrun.TurnContent, error) {
	q := s.queries(ctx)
	row, err := q.GetTurn(ctx, turnID)
	if err != nil {
		return agentrun.TurnContent{}, fmt.Errorf("read session turn: %w", err)
	}
	if row.SessionID != id {
		return agentrun.TurnContent{}, fmt.Errorf("read session turn: %w", sql.ErrNoRows)
	}
	return readTurn(ctx, q, &row)
}

// ListEvents reads events after the caller's cursor.
func (s *Sessions) ListEvents(ctx context.Context, id string, after int64, limit int32) (agentrun.EventPage, error) {
	if after < 0 || limit < 0 {
		return agentrun.EventPage{}, errs.ErrInvalidArgument
	}
	if limit == 0 || limit > 500 {
		limit = 500
	}
	row, err := s.read(ctx, id)
	if err != nil {
		return agentrun.EventPage{}, err
	}
	q := s.queries(ctx)
	rows, err := q.ListEvents(ctx, db.ListEventsParams{SessionID: id, Seq: after, Limit: int64(limit)})
	if err != nil {
		return agentrun.EventPage{}, fmt.Errorf("list session events: %w", err)
	}
	events, err := mapEvents(ctx, q, rows)
	return agentrun.EventPage{LastSeq: row.LastSeq, Events: events}, err
}
