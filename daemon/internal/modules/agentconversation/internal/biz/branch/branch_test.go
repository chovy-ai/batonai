package branch

import (
	"context"
	"errors"
	"log/slog"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/conversation"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/queue"
	"github.com/chovy-ai/batonai/daemon/internal/shared/clock"
)

type memTx struct{ after []func(context.Context) }

func (t *memTx) InTx(ctx context.Context, fn func(context.Context) error) error {
	t.after = nil
	if err := fn(ctx); err != nil {
		t.after = nil
		return err
	}
	hooks := t.after
	t.after = nil
	for _, h := range hooks {
		h(ctx)
	}
	return nil
}

func (t *memTx) InReadTx(ctx context.Context, fn func(context.Context) error) error { return fn(ctx) }

func (t *memTx) AfterCommit(_ context.Context, fn func(context.Context)) {
	t.after = append(t.after, fn)
}

type memIDs struct{ seq byte }

func (g *memIDs) New() (uuid.UUID, error) {
	g.seq++
	var id uuid.UUID
	id[15] = g.seq
	return id, nil
}

type memConvRepo struct {
	rows     map[string]conversation.Record
	receipts map[string]conversation.CreationReceipt
	seq      int64
}

func newMemConvRepo() *memConvRepo {
	return &memConvRepo{rows: make(map[string]conversation.Record), receipts: make(map[string]conversation.CreationReceipt)}
}

func (r *memConvRepo) GetConversation(_ context.Context, id string) (conversation.Record, error) {
	row, ok := r.rows[id]
	if !ok {
		return conversation.Record{}, contract.ErrNotFound.With("conversation_id", id)
	}
	return row, nil
}

func (r *memConvRepo) ListConversations(context.Context, int64) ([]conversation.Record, error) {
	return nil, nil
}

func (r *memConvRepo) ConversationsWithQueue(context.Context) ([]conversation.Record, error) {
	return nil, nil
}

func (r *memConvRepo) InsertConversation(_ context.Context, id, sessionID string, now int64) error {
	r.rows[id] = conversation.Record{ID: id, SessionID: sessionID, Kind: "main", Title: "Source Chat", TitleState: conversation.TitleManual, CreatedAt: now, UpdatedAt: now}
	return nil
}

func (r *memConvRepo) InsertSideConversation(_ context.Context, id, sessionID string, now int64, side *conversation.SideCreation) error {
	r.rows[id] = conversation.Record{ID: id, SessionID: sessionID, Kind: "side", Title: side.Title, TitleState: conversation.TitleManual, CreatedAt: now, UpdatedAt: now, SideSourceID: side.Source.SourceID, SideSourceTurnID: side.Source.SourceTurnID, SideQuote: side.Source.Quote, SideContext: side.History}
	return nil
}

func (r *memConvRepo) InsertForkConversation(_ context.Context, id, sessionID, title, lastPreview string, now int64, source contract.ForkLineage) error {
	r.rows[id] = conversation.Record{ID: id, SessionID: sessionID, Kind: "main", Title: title, TitleState: conversation.TitleManual, LastMessagePreview: lastPreview, CreatedAt: now, UpdatedAt: now, ForkSourceID: source.SourceID, ForkSourceTurnID: source.SourceTurnID}
	return nil
}

func (r *memConvRepo) InsertImportedConversation(context.Context, string, string, string, string, int64, int64, string) error {
	return nil
}

func (r *memConvRepo) InsertChildConversation(context.Context, string, string, string, string, int64) error {
	return nil
}

func (r *memConvRepo) SaveConversation(_ context.Context, row *conversation.Record) error {
	r.rows[row.ID] = *row
	return nil
}

func (r *memConvRepo) DeleteConversation(_ context.Context, id string) error {
	delete(r.rows, id)
	return nil
}

func (r *memConvRepo) NextListSeq(context.Context) (int64, error) { r.seq++; return r.seq, nil }
func (r *memConvRepo) ListSeq(context.Context) (int64, error)     { return r.seq, nil }
func (r *memConvRepo) RecordConversationCreation(_ context.Context, rec conversation.CreationReceipt) error {
	r.receipts[rec.ClientRequestID] = rec
	return nil
}

func (r *memConvRepo) ConversationCreation(_ context.Context, id string) (conversation.CreationReceipt, bool, error) {
	rec, ok := r.receipts[id]
	return rec, ok, nil
}

type memCompactRepo struct{ turns map[string]string }

func (r *memCompactRepo) FindCompaction(_ context.Context, convID, reqID string) (string, bool, error) {
	tid, ok := r.turns[convID+":"+reqID]
	return tid, ok, nil
}

func (r *memCompactRepo) RecordCompaction(_ context.Context, convID, reqID, turnID string) error {
	r.turns[convID+":"+reqID] = turnID
	return nil
}

type memRuntime struct {
	sessions map[string]conversation.RuntimeSession
	tx       *memTx
}

func (rt *memRuntime) Create(_ context.Context, in *conversation.RuntimeCreateInput) (conversation.RuntimeSession, error) {
	sid := "sess-" + in.ConversationID
	s := conversation.RuntimeSession{ID: sid, OwnerID: in.ConversationID, Provider: in.Provider, Cwd: in.Cwd, Settings: in.Settings}
	rt.sessions[sid] = s
	return s, nil
}

func (rt *memRuntime) Get(_ context.Context, sid string) (conversation.RuntimeSession, error) {
	return rt.sessions[sid], nil
}

func (rt *memRuntime) GetMany(context.Context, []string) ([]conversation.RuntimeSession, error) {
	return nil, nil
}

func (rt *memRuntime) ListTurns(context.Context, string, int64, int32) (contract.TurnPage, error) {
	return contract.TurnPage{}, nil
}

func (rt *memRuntime) TurnNavigation(context.Context, string, contract.TurnNavigationQuery) (contract.TurnNavigationPage, error) {
	return contract.TurnNavigationPage{}, nil
}

func (rt *memRuntime) ListEvents(context.Context, string, int64, int32) (contract.EventPage, error) {
	return contract.EventPage{}, nil
}

func (rt *memRuntime) ListResources(context.Context, string, int64, int32) (contract.ResourcePage, error) {
	return contract.ResourcePage{}, nil
}

func (rt *memRuntime) ReadChange(context.Context, string, int64, int32) (contract.WorkspaceChange, error) {
	return contract.WorkspaceChange{}, nil
}

func (rt *memRuntime) ReadUsage(context.Context, contract.Provider, string, bool) (contract.ProviderUsage, error) {
	return contract.ProviderUsage{}, nil
}

func (rt *memRuntime) ReferenceMessages(context.Context, string, string) (contract.ReferenceHistory, error) {
	return contract.ReferenceHistory{Messages: []contract.ReferenceMessage{{Role: "user", Text: "origin"}}}, nil
}

func (rt *memRuntime) Append(context.Context, string, []conversation.RuntimeAppendEvent) ([]contract.Event, error) {
	return nil, nil
}

func (rt *memRuntime) ApplyPermission(context.Context, string, contract.PermissionMode) error {
	return nil
}

func (rt *memRuntime) UpdateSettings(_ context.Context, sid string, _ contract.SettingsPatch) (contract.Settings, contract.SettingsPatch, error) {
	return rt.sessions[sid].Settings, contract.SettingsPatch{}, nil
}
func (rt *memRuntime) SetCwd(context.Context, string, string) (bool, error) { return false, nil }
func (rt *memRuntime) StopBackgroundTasks(context.Context, string) error    { return nil }
func (rt *memRuntime) Delete(context.Context, string) (conversation.Followup, error) {
	return func(context.Context) error { return nil }, nil
}
func (rt *memRuntime) ScheduleTitle(context.Context, *conversation.RuntimeTitleJob) {}
func (rt *memRuntime) Fork(ctx context.Context, convID, sourceSessionID, throughTurnID string, save func(context.Context, *ForkResult) error) error {
	src := rt.sessions[sourceSessionID]
	forked := conversation.RuntimeSession{ID: "sess-" + convID, OwnerID: convID, Provider: src.Provider, Cwd: src.Cwd, HasNativeState: true}
	rt.sessions[forked.ID] = forked
	return rt.tx.InTx(ctx, func(ctx context.Context) error {
		return save(ctx, &ForkResult{Session: forked, SourceTurnID: throughTurnID, LastPrompt: "last prompt"})
	})
}

func (rt *memRuntime) Compact(_ context.Context, _ string, _ conversation.LaunchSpec) (queue.RuntimeSendResult, error) {
	return queue.RuntimeSendResult{Turn: contract.Turn{ID: "compact-turn-1", Status: contract.TurnRunning}, Followup: func(context.Context) error { return nil }}, nil
}

type noopPub struct{}

func (noopPub) PublishSummaries(context.Context, int64, []contract.Conversation) {}
func (noopPub) PublishDeleted(context.Context, int64, string)                    {}
func (noopPub) PublishEvents(context.Context, string, []contract.Event)          {}

func TestForkSideAndCompaction(t *testing.T) {
	t.Parallel()
	tx := &memTx{}
	convRepo := newMemConvRepo()
	rt := &memRuntime{sessions: make(map[string]conversation.RuntimeSession), tx: tx}
	clk := clock.NewManual(time.Date(2026, 11, 25, 12, 0, 0, 0, time.UTC))
	mgr := conversation.New(convRepo, rt, noopPub{}, tx, clk, &memIDs{}, slog.New(slog.DiscardHandler))
	compactRepo := &memCompactRepo{turns: make(map[string]string)}
	bm := New(mgr, convRepo, nil, compactRepo, rt, tx, clk)

	src, err := mgr.CreateConversation(t.Context(), &contract.CreateInput{Provider: contract.ProviderCodex, Cwd: "/repo"})
	if err != nil {
		t.Fatal(err)
	}

	// Fork creates independent child with suffix title and is idempotent.
	forked, err := bm.ForkConversation(t.Context(), &contract.ForkInput{
		SourceID: src.ID, SourceTurnID: "t1", RequestID: "fork-1",
	})
	if err != nil || forked.Fork == nil || forked.Fork.SourceID != src.ID {
		t.Fatalf("ForkConversation = %+v, %v", forked, err)
	}
	again, err := bm.ForkConversation(t.Context(), &contract.ForkInput{
		SourceID: src.ID, SourceTurnID: "t1", RequestID: "fork-1",
	})
	if err != nil || again.ID != forked.ID {
		t.Fatalf("replayed ForkConversation = %+v, %v", again, err)
	}

	// Side conversation preserves lineage and quote.
	side, err := bm.CreateSideConversation(t.Context(), &contract.CreateSideInput{
		SourceID: src.ID, SourceTurnID: "t1", Quote: "inspect this", RequestID: "side-1",
	})
	if err != nil || side.Side == nil || side.Side.Quote != "inspect this" {
		t.Fatalf("CreateSideConversation = %+v, %v", side, err)
	}

	// CompactConversation rejects without native state, succeeds once native state exists, and replays receipt.
	if _, err := bm.CompactConversation(t.Context(), src.ID, "cmp-1"); !errors.Is(err, contract.ErrCompactionUnavailable) {
		t.Fatalf("compact before native state err = %v, want ErrCompactionUnavailable", err)
	}
	sessID := convRepo.rows[src.ID].SessionID
	s := rt.sessions[sessID]
	s.HasNativeState = true
	rt.sessions[sessID] = s
	turnID, err := bm.CompactConversation(t.Context(), src.ID, "cmp-1")
	if err != nil || turnID != "compact-turn-1" {
		t.Fatalf("CompactConversation = %q, %v", turnID, err)
	}
	replayedTurn, err := bm.CompactConversation(t.Context(), src.ID, "cmp-1")
	if err != nil || replayedTurn != turnID {
		t.Fatalf("replayed CompactConversation = %q, %v", replayedTurn, err)
	}
}

func (rt *memRuntime) QueueStates(context.Context, []string) (map[string]contract.QueueState, error) {
	return map[string]contract.QueueState{}, nil
}

func (rt *memRuntime) Submit(context.Context, string, *contract.RuntimeSubmitInput) (contract.RuntimeSubmitResult, error) {
	return contract.RuntimeSubmitResult{}, nil
}

func (rt *memRuntime) TakeQueued(context.Context, string, string, int64) (contract.TakeResult, error) {
	return contract.TakeResult{}, nil
}

func (rt *memRuntime) CreateChild(ctx context.Context, in *conversation.RuntimeCreateInput) (conversation.RuntimeSession, error) {
	return rt.Create(ctx, in)
}

func (rt *memRuntime) CancelChild(context.Context, string, string, string) (conversation.Followup, error) {
	return func(context.Context) error { return nil }, nil
}
