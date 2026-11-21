// Package agentconversationimpl persists agent conversation state and integrates provider callbacks.
package agentconversationimpl

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"math"
	"time"

	"github.com/goforj/wire"

	biz "github.com/chovy-ai/batonai/daemon/internal/biz/agentconversation"
	"github.com/chovy-ai/batonai/daemon/internal/infra/clock"
	"github.com/chovy-ai/batonai/daemon/internal/infra/idgen"
	"github.com/chovy-ai/batonai/daemon/internal/platform/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/platform/asyncjobqueue"
	"github.com/chovy-ai/batonai/daemon/internal/platform/filestore"
	"github.com/chovy-ai/batonai/daemon/internal/platform/store"
	db "github.com/chovy-ai/batonai/daemon/internal/platform/store/agentconversation"
	"github.com/chovy-ai/batonai/daemon/internal/platform/stream"
)

// Service owns the persisted conversation, with no in-memory conversation state.
type Service struct {
	store  store.Store
	clock  clock.Clock
	ids    idgen.Generator
	agents agentrun.Service
	jobs   asyncjobqueue.Service
	files  filestore.Service
	stream stream.Hub
	logger *slog.Logger
}

var _ biz.Service = (*Service)(nil)

// ProviderSet binds the business contract.
var ProviderSet = wire.NewSet(New, wire.Bind(new(biz.Service), new(*Service)))

// New assembles the conversation service without performing I/O.
func New(storage store.Store, clk clock.Clock, ids idgen.Generator, agents agentrun.Service, jobs asyncjobqueue.Service,
	files filestore.Service, hub stream.Hub, logger *slog.Logger,
) *Service {
	return &Service{storage, clk, ids, agents, jobs, files, hub, logger.With("module", "agentconversation")}
}

func (s *Service) queries(ctx context.Context) *db.Queries { return db.New(s.store.DB(ctx)) }

func (s *Service) id() (string, error) {
	id, err := s.ids.New()
	if err != nil {
		return "", fmt.Errorf("assign conversation resource ID: %w", err)
	}
	return id.String(), nil
}

func (s *Service) read(ctx context.Context, id string) (db.Conversation, error) {
	row, err := s.queries(ctx).GetConversation(ctx, id)
	if errors.Is(err, sql.ErrNoRows) {
		return row, fmt.Errorf("read conversation: %w: %w", biz.ErrNotFound.With("conversation_id", id), err)
	}
	if err != nil {
		return row, fmt.Errorf("read conversation: %w", err)
	}
	return row, nil
}

type change struct {
	ctx     context.Context
	q       *db.Queries
	row     db.Conversation
	now     int64
	events  []biz.Event
	summary bool
	send    *sendJob
}

func (s *Service) change(ctx context.Context, id string, apply func(*change) error) error {
	err := s.store.InTx(ctx, func(ctx context.Context) error {
		row, err := s.read(ctx, id)
		if err != nil {
			return err
		}
		tx := &change{ctx: ctx, q: s.queries(ctx), row: row, now: s.clock.Now().UnixMilli()}
		if err := apply(tx); err != nil {
			return err
		}
		return s.commit(tx)
	})
	if err != nil {
		return fmt.Errorf("write conversation transaction: %w", err)
	}
	return nil
}

func (s *Service) commit(tx *change) error {
	if tx.summary {
		seq, err := tx.q.NextListSeq(tx.ctx)
		if err != nil {
			return fmt.Errorf("allocate conversation list sequence: %w", err)
		}
		tx.row.ListSeq, tx.row.UpdatedAt = seq, tx.now
	}
	if err := saveConversation(tx); err != nil {
		return err
	}
	s.store.AfterCommit(tx.ctx, func() {
		s.publishEvents(tx.ctx, tx.row.ID, tx.events)
		if tx.summary {
			s.publish(tx.ctx, biz.TopicConversations, summariesPush{biz.PushSummaries, tx.row.ListSeq, []biz.Conversation{summary(&tx.row)}})
		}
		if tx.send != nil {
			s.enqueueSend(tx.ctx, tx.row.ID, tx.send)
		}
	})
	return nil
}

func saveConversation(tx *change) error {
	r := &tx.row
	if err := tx.q.SaveConversation(tx.ctx, db.SaveConversationParams{
		ID: r.ID, NativeRef: r.NativeRef, SessionID: r.SessionID, Cwd: r.Cwd, Model: r.Model, ReasoningEffort: r.ReasoningEffort,
		ServiceTier: r.ServiceTier, PermissionMode: r.PermissionMode, Title: r.Title, Archived: r.Archived,
		ActiveTurnID: r.ActiveTurnID, LastSeq: r.LastSeq, QueueRevision: r.QueueRevision, QueuePaused: r.QueuePaused,
		QueueErrorCode: r.QueueErrorCode, QueueErrorMsg: r.QueueErrorMsg, ListSeq: r.ListSeq,
		LastMessagePreview: r.LastMessagePreview, QueueCount: r.QueueCount, PendingInteractions: r.PendingInteractions, UpdatedAt: r.UpdatedAt,
	}); err != nil {
		return fmt.Errorf("save conversation: %w", err)
	}
	return nil
}

func saveTurn(tx *change, row *db.Turn) error {
	if err := tx.q.SaveTurn(tx.ctx, db.SaveTurnParams{
		ID: row.ID, Status: row.Status, NativeTurnRef: row.NativeTurnRef, ErrorCode: row.ErrorCode, ErrorMsg: row.ErrorMsg,
		InputTokens: row.InputTokens, CachedInputTokens: row.CachedInputTokens, OutputTokens: row.OutputTokens,
		ReasoningTokens: row.ReasoningTokens, CostUsd: row.CostUsd, LastTurnSeq: row.LastTurnSeq,
		InterruptRequestedAt: row.InterruptRequestedAt, EndedAt: row.EndedAt,
	}); err != nil {
		return fmt.Errorf("save turn: %w", err)
	}
	return nil
}

func stringValue(value string) sql.NullString {
	return sql.NullString{String: value, Valid: value != ""}
}
func intValue(value int64) sql.NullInt64 { return sql.NullInt64{Int64: value, Valid: true} }

func flag(value bool) int64 {
	if value {
		return 1
	}
	return 0
}

func instant(value int64) time.Time { return time.UnixMilli(value).UTC() }

func optionalTime(value sql.NullInt64) *time.Time {
	if !value.Valid {
		return nil
	}
	return new(instant(value.Int64))
}

func reason(code sql.NullInt64, msg sql.NullString) *biz.Reason {
	if !code.Valid {
		return nil
	}
	return &biz.Reason{Code: count32(code.Int64), Msg: msg.String}
}

func count32(value int64) int32 {
	if value < 0 {
		return 0
	}
	if value > math.MaxInt32 {
		return math.MaxInt32
	}
	return int32(value)
}

func encode(value any) (string, error) {
	data, err := json.Marshal(value)
	if err != nil {
		return "", fmt.Errorf("encode conversation JSON: %w", err)
	}
	return string(data), nil
}
