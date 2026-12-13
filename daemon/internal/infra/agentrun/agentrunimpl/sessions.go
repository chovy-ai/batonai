package agentrunimpl

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"math"
	"sync"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	db "github.com/chovy-ai/batonai/daemon/internal/infra/agentrun/agentrunimpl/persistence"
	"github.com/chovy-ai/batonai/daemon/internal/infra/asyncjobqueue"
	"github.com/chovy-ai/batonai/daemon/internal/infra/filestore"
	"github.com/chovy-ai/batonai/daemon/internal/infra/process"
	"github.com/chovy-ai/batonai/daemon/internal/infra/store"
	"github.com/chovy-ai/batonai/daemon/internal/shared/clock"
	"github.com/chovy-ai/batonai/daemon/internal/shared/config"
	"github.com/chovy-ai/batonai/daemon/internal/shared/idgen"
)

// Sessions owns the database state and dispatch for durable agent sessions.
type Sessions struct {
	maxRunningTurns int
	store           store.Store
	clock           clock.Clock
	ids             idgen.Generator
	runtime         Runtime
	jobs            asyncjobqueue.Service
	files           filestore.Service
	logger          *slog.Logger
	workspaceMu     sync.Mutex
	workspaceRuns   map[string]*workspaceRun
	processes       process.Manager

	mu                sync.RWMutex
	observers         map[string]agentrun.Observer
	committedHandlers []func(context.Context, *agentrun.Session, []agentrun.SessionEvent)
	preparers         map[string]agentrun.TurnPreparer
}

var _ agentrun.Service = (*Sessions)(nil)

// NewSessions assembles the durable service from its runtime and storage dependencies.
func NewSessions(cfg config.Values, storage store.Store, clk clock.Clock, ids idgen.Generator, runtime Runtime, jobs asyncjobqueue.Service, files filestore.Service, processes process.Manager, logger *slog.Logger) *Sessions {
	return &Sessions{
		maxRunningTurns: cfg.AgentSettings().MaxRunningTurns,
		store:           storage, clock: clk, ids: ids, runtime: runtime, jobs: jobs, files: files, processes: processes,
		workspaceRuns: make(map[string]*workspaceRun),
		preparers:     make(map[string]agentrun.TurnPreparer),
		logger:        logger.With("module", "agentrun"), observers: make(map[string]agentrun.Observer),
	}
}

// Observe registers the observer for an owner kind.
func (s *Sessions) Observe(kind string, observer agentrun.Observer) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.observers[kind] = observer
}

// ObserveCommitted registers a post-commit listener notified after session events commit.
func (s *Sessions) ObserveCommitted(listener func(context.Context, *agentrun.Session, []agentrun.SessionEvent)) {
	if listener == nil {
		return
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	s.committedHandlers = append(s.committedHandlers, listener)
}

// Create writes an idle session owned by the given caller.
func (s *Sessions) Create(ctx context.Context, input *agentrun.CreateInput) (agentrun.Session, error) {
	id, err := s.id()
	if err != nil {
		return agentrun.Session{}, err
	}
	var result agentrun.Session
	err = s.store.InTx(ctx, func(ctx context.Context) error {
		now := s.clock.Now().UnixMilli()
		if err := s.queries(ctx).InsertSession(ctx, db.InsertSessionParams{
			ID: id, OwnerKind: input.Owner.Kind, OwnerID: input.Owner.ID, Provider: string(input.Provider),
			Cwd: input.Cwd, Home: stringValue(input.Home), Model: stringValue(input.Settings.Model), ReasoningEffort: stringValue(input.Settings.ReasoningEffort),
			ServiceTier: stringValue(input.Settings.ServiceTier), PermissionMode: string(input.Settings.PermissionMode),
			Instructions: stringValue(input.Instructions), Kind: string(agentrun.SessionMain), CreatedAt: now, UpdatedAt: now,
		}); err != nil {
			return fmt.Errorf("insert session: %w", err)
		}
		result, err = s.Get(ctx, id)
		return err
	})
	if err != nil {
		return agentrun.Session{}, fmt.Errorf("create session: %w", err)
	}
	return result, nil
}

// UpdateSettings persists settings and returns the subset that changed.
func (s *Sessions) UpdateSettings(ctx context.Context, id string, patch agentrun.SettingsPatch) (agentrun.Session, agentrun.SettingsPatch, error) {
	var out agentrun.SettingsPatch
	var updated agentrun.Session
	err := s.change(ctx, id, false, func(tx *change) error {
		old := settings(&tx.row)
		prefs, valid := old.WithPatch(patch)
		if !valid {
			return fmt.Errorf("apply session settings: %w", agentrun.ErrInvalidPermission)
		}
		if old.Model != prefs.Model {
			out.Model = &prefs.Model
		}
		if old.ReasoningEffort != prefs.ReasoningEffort {
			out.ReasoningEffort = &prefs.ReasoningEffort
		}
		if old.ServiceTier != prefs.ServiceTier {
			out.ServiceTier = &prefs.ServiceTier
		}
		if old.PermissionMode != prefs.PermissionMode {
			out.PermissionMode = new(string(prefs.PermissionMode))
		}
		tx.row.Model, tx.row.ReasoningEffort = stringValue(prefs.Model), stringValue(prefs.ReasoningEffort)
		tx.row.ServiceTier, tx.row.PermissionMode = stringValue(prefs.ServiceTier), string(prefs.PermissionMode)
		tx.capture = &updated
		return nil
	})
	if err != nil {
		return agentrun.Session{}, agentrun.SettingsPatch{}, err
	}
	return updated, out, nil
}

// ApplyPermission updates the live provider before the owner persists settings.
func (s *Sessions) ApplyPermission(ctx context.Context, id string, mode agentrun.PermissionMode) error {
	if store.InWriteTx(ctx) {
		return fmt.Errorf("apply permission mode: %w", store.ErrInWriteTx)
	}
	row, err := s.read(ctx, id)
	if err != nil || !row.Handle.Valid {
		return err
	}
	if err := s.runtime.SetPermissionMode(ctx, row.Handle.String, mode); err != nil {
		return fmt.Errorf("apply permission mode: %w: %w", agentrun.FailureCode(err), err)
	}
	return nil
}

// SetCwd changes the working directory before the first turn.
func (s *Sessions) SetCwd(ctx context.Context, id, cwd string) (bool, error) {
	var changed bool
	err := s.change(ctx, id, false, func(tx *change) error {
		next, err := tx.q.NextTurnIndex(tx.ctx, id)
		if err != nil {
			return fmt.Errorf("read first turn index: %w", err)
		}
		if next > 1 {
			return agentrun.ErrStarted
		}
		changed = tx.row.Cwd != cwd
		tx.row.Cwd = cwd
		return nil
	})
	return changed, err
}

// Delete removes the session and its files and returns the provider shutdown action.
func (s *Sessions) Delete(ctx context.Context, id string) (agentrun.Followup, error) {
	var handle string
	err := s.store.InTx(ctx, func(ctx context.Context) error {
		row, err := s.read(ctx, id)
		if err != nil {
			return err
		}
		if err := s.files.Release(ctx, sessionOwner(id)); err != nil {
			return fmt.Errorf("release session files: %w", err)
		}
		if err := s.queries(ctx).DeleteSession(ctx, id); err != nil {
			return fmt.Errorf("delete session row: %w", err)
		}
		handle = row.Handle.String
		if row.ActiveTurnID.Valid {
			s.refillAfterCommit(&change{ctx: ctx})
		}
		return nil
	})
	if err != nil {
		return nil, fmt.Errorf("delete session: %w", err)
	}
	return func(ctx context.Context) error {
		if store.InWriteTx(ctx) {
			return fmt.Errorf("close deleted session: %w", store.ErrInWriteTx)
		}
		s.takeWorkspaceRun(id, "")
		if handle == "" {
			return nil
		}
		return s.closeSession(ctx, handle)
	}, nil
}

// Models lists the model settings exposed by a provider.
func (s *Sessions) Models(ctx context.Context, provider agentrun.Provider) ([]agentrun.Model, error) {
	if store.InWriteTx(ctx) {
		return nil, fmt.Errorf("list provider models: %w", store.ErrInWriteTx)
	}
	out, err := s.runtime.Models(ctx, provider)
	if err != nil {
		return out, fmt.Errorf("list provider models: %w", err)
	}
	return out, nil
}

// Probe checks a provider's availability.
func (s *Sessions) Probe(ctx context.Context, provider agentrun.Provider) (agentrun.Runtime, error) {
	if store.InWriteTx(ctx) {
		return agentrun.Runtime{}, fmt.Errorf("probe provider runtime: %w", store.ErrInWriteTx)
	}
	out, err := s.runtime.Probe(ctx, provider)
	if err != nil {
		return out, fmt.Errorf("probe provider runtime: %w", err)
	}
	return out, nil
}

func (s *Sessions) queries(ctx context.Context) *db.Queries { return db.New(s.store.DB(ctx)) }

func (s *Sessions) id() (string, error) {
	id, err := s.ids.New()
	if err != nil {
		return "", fmt.Errorf("assign session resource id: %w", err)
	}
	return id.String(), nil
}

func (s *Sessions) read(ctx context.Context, id string) (db.Session, error) {
	row, err := s.queries(ctx).GetSession(ctx, id)
	if err != nil {
		return row, fmt.Errorf("read session: %w", err)
	}
	return row, nil
}

type change struct {
	ctx      context.Context
	q        *db.Queries
	row      db.Session
	now      int64
	events   []agentrun.SessionEvent
	capture  *agentrun.Session
	followup agentrun.Followup
	notify   bool
	refill   bool
}

func (s *Sessions) change(ctx context.Context, id string, notify bool, apply func(*change) error) error {
	err := s.store.InTx(ctx, func(ctx context.Context) error {
		row, err := s.read(ctx, id)
		if err != nil {
			return err
		}
		tx := change{ctx: ctx, q: s.queries(ctx), row: row, now: s.clock.Now().UnixMilli()}
		if err := apply(&tx); err != nil {
			return err
		}
		if tx.row != row {
			tx.row.UpdatedAt = tx.now
			if err := saveSession(&tx); err != nil {
				return err
			}
		}
		if tx.capture != nil {
			*tx.capture = sessionResource(&tx.row)
		}
		return s.finishChange(&tx, notify)
	})
	if err != nil {
		return fmt.Errorf("write session transaction: %w", err)
	}
	return nil
}

func (s *Sessions) finishChange(tx *change, notify bool) error {
	if (notify || tx.notify) && len(tx.events) > 0 {
		if err := s.notifyChange(tx.ctx, tx); err != nil {
			return err
		}
	}
	if tx.refill {
		s.refillAfterCommit(tx)
	}
	return nil
}

func (s *Sessions) notifyChange(ctx context.Context, tx *change) error {
	s.mu.RLock()
	observer := s.observers[tx.row.OwnerKind]
	committed := make([]func(context.Context, *agentrun.Session, []agentrun.SessionEvent), len(s.committedHandlers))
	copy(committed, s.committedHandlers)
	s.mu.RUnlock()
	session := sessionResource(&tx.row)
	if observer != nil {
		if err := observer.OnEvents(ctx, &session, tx.events); err != nil {
			return fmt.Errorf("notify session owner: %w", err)
		}
	}
	if len(committed) > 0 && len(tx.events) > 0 {
		eventsCopy := make([]agentrun.SessionEvent, len(tx.events))
		copy(eventsCopy, tx.events)
		sessCopy := session
		s.store.AfterCommit(ctx, func() {
			post := store.WithoutTx(ctx)
			for _, fn := range committed {
				fn(post, &sessCopy, eventsCopy)
			}
		})
	}
	if tx.followup != nil {
		s.store.AfterCommit(ctx, func() {
			post := store.WithoutTx(ctx)
			if err := tx.followup(post); err != nil {
				s.logger.ErrorContext(post, "dispatch queued turn after commit", "session_id", tx.row.ID, "error", err)
			}
		})
	}
	return nil
}

func saveSession(tx *change) error {
	r := &tx.row
	if err := tx.q.SaveSession(tx.ctx, db.SaveSessionParams{
		ID: r.ID, NativeRef: r.NativeRef, Handle: r.Handle, Cwd: r.Cwd, Model: r.Model,
		ReasoningEffort: r.ReasoningEffort, ServiceTier: r.ServiceTier, PermissionMode: r.PermissionMode,
		ActiveTurnID: r.ActiveTurnID, LastSeq: r.LastSeq, PendingInteractions: r.PendingInteractions, BackgroundTasks: r.BackgroundTasks,
		UpdatedAt: r.UpdatedAt,
	}); err != nil {
		return fmt.Errorf("save session: %w", err)
	}
	return nil
}

func sessionResource(row *db.Session) agentrun.Session {
	return agentrun.Session{
		ID: row.ID, Owner: agentrun.Owner{Kind: row.OwnerKind, ID: row.OwnerID}, Kind: agentrun.SessionKind(row.Kind),
		ParentSessionID: row.ParentSessionID.String, ParentItemID: row.ParentItemID.String,
		Provider: agentrun.Provider(row.Provider), Cwd: row.Cwd, Home: row.Home.String, Settings: settings(row), ActiveTurnID: row.ActiveTurnID.String,
		LastSeq: row.LastSeq, PendingInteractions: count32(row.PendingInteractions), BackgroundTasks: count32(row.BackgroundTasks), CreatedAt: instant(row.CreatedAt), UpdatedAt: instant(row.UpdatedAt),
		HasNativeState: row.NativeRef.Valid, Instructions: row.Instructions.String,
	}
}

func sessionOwner(id string) filestore.Owner { return filestore.Owner{Kind: "session", ID: id} }
func active(row *db.Session, id string) bool { return row.ActiveTurnID == stringValue(id) }
func isMissing(err error) bool               { return errors.Is(err, sql.ErrNoRows) }

func saveTurn(tx *change, row *db.Turn) error {
	if err := tx.q.SaveTurn(tx.ctx, db.SaveTurnParams{
		ID: row.ID, Status: row.Status, NativeTurnRef: row.NativeTurnRef, ErrorCode: row.ErrorCode, ErrorMsg: row.ErrorMsg,
		InputTokens: row.InputTokens, CachedInputTokens: row.CachedInputTokens, OutputTokens: row.OutputTokens,
		ReasoningTokens: row.ReasoningTokens, CostUsd: row.CostUsd, LastTurnSeq: row.LastTurnSeq,
		ContextTokens: row.ContextTokens, ContextLimit: row.ContextLimit, ContextModel: row.ContextModel,
		InterruptRequestedAt: row.InterruptRequestedAt, InterruptCode: row.InterruptCode, EndedAt: row.EndedAt,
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

func reason(code sql.NullInt64, msg sql.NullString) *agentrun.Reason {
	if !code.Valid {
		return nil
	}
	return &agentrun.Reason{Code: count32(code.Int64), Msg: msg.String}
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
		return "", fmt.Errorf("encode session JSON: %w", err)
	}
	return string(data), nil
}

func (s *Sessions) closeSession(ctx context.Context, handle string) error {
	ctx, cancel := context.WithTimeout(context.WithoutCancel(ctx), commandTimeout)
	defer cancel()
	if err := s.runtime.Close(ctx, handle); err != nil && !errors.Is(err, agentrun.ErrUnknownSession) {
		return fmt.Errorf("close agent session: %w: %w", agentrun.FailureCode(err), err)
	}
	return nil
}
