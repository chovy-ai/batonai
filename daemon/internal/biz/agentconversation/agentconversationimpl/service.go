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
	"sync"
	"sync/atomic"
	"time"

	"github.com/goforj/wire"

	biz "github.com/chovy-ai/batonai/daemon/internal/biz/agentconversation"
	"github.com/chovy-ai/batonai/daemon/internal/infra/clock"
	"github.com/chovy-ai/batonai/daemon/internal/infra/home"
	"github.com/chovy-ai/batonai/daemon/internal/infra/idgen"
	"github.com/chovy-ai/batonai/daemon/internal/platform/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/platform/credential"
	"github.com/chovy-ai/batonai/daemon/internal/platform/filestore"
	"github.com/chovy-ai/batonai/daemon/internal/platform/httpserver"
	"github.com/chovy-ai/batonai/daemon/internal/platform/store"
	db "github.com/chovy-ai/batonai/daemon/internal/platform/store/agentconversation"
	"github.com/chovy-ai/batonai/daemon/internal/platform/stream"
)

// Service owns persisted conversations and serializes each in-flight native fork.
type Service struct {
	store        store.Store
	clock        clock.Clock
	ids          idgen.Generator
	agents       agentrun.Service
	files        filestore.Service
	stream       stream.Hub
	logger       *slog.Logger
	paths        home.Paths
	forks        sync.Map
	projectIcons sync.Map
	imports      sync.Mutex

	// Delegation tools connect back through the daemon listener with a per-conversation token.
	credentials credential.Service
	listener    httpserver.Server
	executable  string
	starting    atomic.Bool // recovery runs; wake messages wait in a paused queue
}

var (
	_ biz.Service       = (*Service)(nil)
	_ agentrun.Observer = (*Service)(nil)
)

const ownerKind = "agentconversation"

// ProviderSet binds the business contract.
var ProviderSet = wire.NewSet(New, wire.Bind(new(biz.Service), new(*Service)))

// New assembles the conversation service without performing I/O.
func New(storage store.Store, clk clock.Clock, ids idgen.Generator, agents agentrun.Service,
	files filestore.Service, hub stream.Hub, logger *slog.Logger, paths home.Paths,
	credentials credential.Service, listener httpserver.Server, executable string,
) *Service {
	service := &Service{
		store: storage, clock: clk, ids: ids, agents: agents, files: files,
		stream: hub, logger: logger.With("module", "agentconversation"), paths: paths,
		credentials: credentials, listener: listener, executable: executable,
	}
	agents.Observe(ownerKind, service)
	return service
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
	ctx           context.Context
	q             *db.Queries
	row           db.Conversation
	now           int64
	events        []biz.Event
	summary       bool
	keepRecency   bool
	generateTitle bool
	dispatch      agentrun.Followup
	agents        agentrun.Service
}

func (s *Service) change(ctx context.Context, id string, apply func(*change) error) error {
	err := s.store.InTx(ctx, func(ctx context.Context) error {
		row, err := s.read(ctx, id)
		if err != nil {
			return err
		}
		tx := &change{ctx: ctx, q: s.queries(ctx), row: row, agents: s.agents, now: s.clock.Now().UnixMilli()}
		if err := apply(tx); err != nil {
			return err
		}
		return s.commit(ctx, tx)
	})
	if err != nil {
		return fmt.Errorf("write conversation transaction: %w", err)
	}
	return nil
}

func (s *Service) commit(ctx context.Context, tx *change) error {
	if tx.summary {
		seq, err := tx.q.NextListSeq(ctx)
		if err != nil {
			return fmt.Errorf("allocate conversation list sequence: %w", err)
		}
		tx.row.ListSeq = seq
		if !tx.keepRecency {
			tx.row.UpdatedAt = tx.now
		}
	}
	if err := saveConversation(tx); err != nil {
		return err
	}
	var updated biz.Conversation
	if tx.summary {
		session, err := s.agents.Get(ctx, tx.row.SessionID)
		if err != nil {
			return fmt.Errorf("read session for summary: %w", err)
		}
		updated = summary(&tx.row, &session)
	}
	s.store.AfterCommit(ctx, func() {
		s.publishEvents(ctx, tx.row.ID, tx.events)
		if tx.summary {
			s.publish(ctx, biz.TopicConversations, summariesPush{biz.PushSummaries, tx.row.ListSeq, []biz.Conversation{updated}})
		}
		if tx.generateTitle {
			s.scheduleTitle(ctx, tx.row.ID, tx.row.SessionID)
		}
		if tx.dispatch != nil {
			if err := tx.dispatch(context.WithoutCancel(ctx)); err != nil {
				s.logger.ErrorContext(ctx, "schedule conversation turn", "conversation_id", tx.row.ID, "error", err)
			}
		}
	})
	return nil
}

func saveConversation(tx *change) error {
	r := &tx.row
	if err := tx.q.SaveConversation(tx.ctx, db.SaveConversationParams{
		ID: r.ID, Title: r.Title, TitleState: r.TitleState, Archived: r.Archived, Pinned: r.Pinned, QueueRevision: r.QueueRevision, QueuePaused: r.QueuePaused,
		QueueErrorCode: r.QueueErrorCode, QueueErrorMsg: r.QueueErrorMsg, ListSeq: r.ListSeq,
		LastMessagePreview: r.LastMessagePreview, QueueCount: r.QueueCount, UpdatedAt: r.UpdatedAt,
		LastTurnSentAt:  r.LastTurnSentAt,
		CompletedTurnID: r.CompletedTurnID, CompletionSeq: r.CompletionSeq, ReadCompletionSeq: r.ReadCompletionSeq,
		QueuePriorityTarget: r.QueuePriorityTarget, QueuePriorityTurn: r.QueuePriorityTurn,
		QueuePriorityReady: r.QueuePriorityReady, QueuePriorityResume: r.QueuePriorityResume,
	}); err != nil {
		return fmt.Errorf("save conversation: %w", err)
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
