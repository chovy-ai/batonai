package delegation

import (
	"context"
	"encoding/json"
	"errors"
	"log/slog"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/conversation"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/queue"
	"github.com/chovy-ai/batonai/daemon/internal/shared/clock"
	"github.com/chovy-ai/batonai/shared/errs"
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
	rows map[string]conversation.Record
	seq  int64
}

func newMemConvRepo() *memConvRepo { return &memConvRepo{rows: make(map[string]conversation.Record)} }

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
	r.rows[id] = conversation.Record{ID: id, SessionID: sessionID, Kind: "main", TitleState: conversation.TitleInitial, CreatedAt: now, UpdatedAt: now}
	return nil
}

func (r *memConvRepo) InsertSideConversation(context.Context, string, string, int64, *conversation.SideCreation) error {
	return nil
}

func (r *memConvRepo) InsertForkConversation(context.Context, string, string, string, string, int64, contract.ForkLineage) error {
	return nil
}

func (r *memConvRepo) InsertImportedConversation(context.Context, string, string, string, string, int64, int64, string) error {
	return nil
}

func (r *memConvRepo) InsertChildConversation(_ context.Context, id, sessionID, title, titleState, parentID string, now int64) error {
	r.rows[id] = conversation.Record{ID: id, SessionID: sessionID, Kind: "main", Title: title, TitleState: titleState, ParentConversationID: parentID, CreatedAt: now, UpdatedAt: now}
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
func (r *memConvRepo) RecordConversationCreation(context.Context, conversation.CreationReceipt) error {
	return nil
}

func (r *memConvRepo) ConversationCreation(context.Context, string) (conversation.CreationReceipt, bool, error) {
	return conversation.CreationReceipt{}, false, nil
}

func (r *memConvRepo) ChildConversations(_ context.Context, parentID string) ([]conversation.Record, error) {
	var out []conversation.Record
	for id := range r.rows {
		row := r.rows[id]
		if row.ParentConversationID == parentID {
			out = append(out, row)
		}
	}
	return out, nil
}

type memRuntime struct {
	sessions map[string]conversation.RuntimeSession
	turns    map[string]contract.TurnPage
	deleted  []string
}

func (rt *memRuntime) Create(_ context.Context, in *conversation.RuntimeCreateInput) (conversation.RuntimeSession, error) {
	sid := "sess-" + in.ConversationID
	s := conversation.RuntimeSession{ID: sid, OwnerID: in.ConversationID, Provider: in.Provider, Cwd: in.Cwd}
	rt.sessions[sid] = s
	return s, nil
}

func (rt *memRuntime) Get(_ context.Context, sid string) (conversation.RuntimeSession, error) {
	return rt.sessions[sid], nil
}

func (rt *memRuntime) GetMany(context.Context, []string) ([]conversation.RuntimeSession, error) {
	return nil, nil
}

func (rt *memRuntime) ListTurns(_ context.Context, sid string, _ int64, _ int32) (contract.TurnPage, error) {
	return rt.turns[sid], nil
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
	return contract.ReferenceHistory{}, nil
}

func (rt *memRuntime) Append(context.Context, string, []conversation.RuntimeAppendEvent) ([]contract.Event, error) {
	return nil, nil
}

func (rt *memRuntime) ApplyPermission(context.Context, string, contract.PermissionMode) error {
	return nil
}

func (rt *memRuntime) UpdateSettings(context.Context, string, contract.SettingsPatch) (contract.Settings, contract.SettingsPatch, error) {
	return contract.Settings{}, contract.SettingsPatch{}, nil
}
func (rt *memRuntime) SetCwd(context.Context, string, string) (bool, error) { return false, nil }
func (rt *memRuntime) StopBackgroundTasks(context.Context, string) error    { return nil }
func (rt *memRuntime) Delete(_ context.Context, sid string) (conversation.Followup, error) {
	rt.deleted = append(rt.deleted, sid)
	return func(context.Context) error { return nil }, nil
}
func (rt *memRuntime) ScheduleTitle(context.Context, *conversation.RuntimeTitleJob) {}
func (rt *memRuntime) Models(_ context.Context, provider contract.Provider) ([]contract.Model, error) {
	return []contract.Model{{ID: string(provider) + "-default", Default: true}}, nil
}

func (rt *memRuntime) CreateChild(_ context.Context, in *CreateChildInput) (CreateChildResult, error) {
	sid := "sess-" + in.ChildID
	s := conversation.RuntimeSession{ID: sid, OwnerID: in.ChildID, Provider: in.Provider, Cwd: in.Cwd}
	rt.sessions[sid] = s
	return CreateChildResult{Session: s}, nil
}

func (rt *memRuntime) CancelChild(context.Context, string, string) (conversation.Followup, error) {
	return func(context.Context) error { return nil }, nil
}

type memTokens struct{}

func (memTokens) Verify(subject, token string) bool { return token == "ok:"+subject }

type memEnqueuer struct {
	accepted []*contract.SubmitItem
	enqueued []*contract.SubmitItem
	starting bool
}

func (e *memEnqueuer) IsStarting() bool { return e.starting }
func (e *memEnqueuer) AcceptSubmission(_ *conversation.ChangeUnit, item *contract.SubmitItem, _ conversation.Receipt) (queue.SubmissionRecord, *contract.Turn, error) {
	e.accepted = append(e.accepted, item)
	return queue.SubmissionRecord{ID: "sub-1"}, &contract.Turn{ID: "turn-1"}, nil
}

func (e *memEnqueuer) EnqueueSubmission(_ *conversation.ChangeUnit, item *contract.SubmitItem, _ conversation.Receipt) (queue.SubmissionRecord, error) {
	e.enqueued = append(e.enqueued, item)
	return queue.SubmissionRecord{ID: "sub-2"}, nil
}
func (e *memEnqueuer) PauseQueue(context.Context, *errs.Error) error { return nil }

type memEnqueuerFixed struct{ memEnqueuer }

func (e *memEnqueuerFixed) PauseQueue(*conversation.ChangeUnit, *errs.Error) error { return nil }

type memPub struct{ deleted []string }

func (p *memPub) PublishSummaries(context.Context, int64, []contract.Conversation) {}
func (p *memPub) PublishDeleted(_ context.Context, _ int64, id string) {
	p.deleted = append(p.deleted, id)
}
func (p *memPub) PublishEvents(context.Context, string, []contract.Event) {}

type memFiles struct{ released []string }

func (f *memFiles) Release(_ context.Context, id string) error {
	f.released = append(f.released, id)
	return nil
}

func TestDelegationCreateReadWakeAndCascadeDelete(t *testing.T) {
	t.Parallel()
	tx := &memTx{}
	convRepo := newMemConvRepo()
	rt := &memRuntime{sessions: make(map[string]conversation.RuntimeSession), turns: make(map[string]contract.TurnPage)}
	pub := &memPub{}
	files := &memFiles{}
	enq := &memEnqueuerFixed{}
	clk := clock.NewManual(time.Date(2026, 11, 25, 12, 0, 0, 0, time.UTC))
	mgr := conversation.New(convRepo, rt, pub, files, tx, clk, &memIDs{}, slog.New(slog.DiscardHandler))
	dm := New(mgr, convRepo, rt, files, pub, tx, memTokens{}, enq, slog.New(slog.DiscardHandler))

	parent, err := mgr.CreateConversation(t.Context(), &contract.CreateInput{Provider: contract.ProviderCodex, Cwd: "/repo"})
	if err != nil {
		t.Fatal(err)
	}
	caller := contract.DelegationCaller{ConversationID: parent.ID, Token: "ok:" + TokenPrefix + parent.ID}

	// Invalid token is rejected.
	if _, err := dm.ListDelegationTargets(t.Context(), contract.DelegationCaller{ConversationID: parent.ID, Token: "bad"}); !errors.Is(err, contract.ErrInvalidDelegationToken) {
		t.Fatalf("bad token err = %v, want ErrInvalidDelegationToken", err)
	}
	targets, err := dm.ListDelegationTargets(t.Context(), caller)
	if err != nil || len(targets) != 2 {
		t.Fatalf("targets = %+v, %v", targets, err)
	}

	// CreateDelegation starts child and rejects nested delegation from child.
	child, err := dm.CreateDelegation(t.Context(), caller, &contract.DelegationInput{
		Provider: contract.ProviderClaude, Task: "analyze repo\nwith details",
	})
	if err != nil || child.Title != "analyze repo" || child.Status != contract.ItemInProgress {
		t.Fatalf("CreateDelegation = %+v, %v", child, err)
	}
	childCaller := contract.DelegationCaller{ConversationID: child.ConversationID, Token: "ok:" + TokenPrefix + child.ConversationID}
	if _, err := dm.CreateDelegation(t.Context(), childCaller, &contract.DelegationInput{
		Provider: contract.ProviderCodex, Task: "nested",
	}); !errors.Is(err, contract.ErrDelegationNotAllowed) {
		t.Fatalf("nested delegation err = %v, want ErrDelegationNotAllowed", err)
	}

	// ReadDelegation returns completed assistant answer and WakeContext formats it.
	childSess := convRepo.rows[child.ConversationID].SessionID
	rt.turns[childSess] = contract.TurnPage{Turns: []contract.TurnContent{{
		Turn:     contract.Turn{ID: "t1", Status: contract.TurnCompleted},
		Messages: []contract.Message{{Role: "assistant", Text: "final answer"}},
	}}}
	state, err := dm.ReadDelegation(t.Context(), caller, child.ConversationID)
	if err != nil || state.Status != contract.ItemCompleted || state.Result != "final answer" {
		t.Fatalf("ReadDelegation = %+v, %v", state, err)
	}
	wakeText, err := dm.WakeContext(t.Context(), child.ConversationID)
	if err != nil || !strings.Contains(wakeText, "final answer") {
		t.Fatalf("WakeContext = %q, %v", wakeText, err)
	}

	// WakeFromPayload skips parent-cancelled items and wakes completed items.
	unit := &conversation.ChangeUnit{Ctx: t.Context(), Row: convRepo.rows[parent.ID]}
	cancelledPayload, err := json.Marshal(map[string]any{
		"kind": "delegation", "status": "cancelled",
		"owner": map[string]string{"kind": conversation.OwnerKind, "id": child.ConversationID},
		"error": map[string]any{"code": contract.ErrCancelledByParent.Code(), "msg": "cancelled"},
	})
	if err != nil {
		t.Fatal(err)
	}
	if err := dm.WakeFromPayload(unit, cancelledPayload); err != nil {
		t.Fatalf("WakeFromPayload cancelled: %v", err)
	}
	if len(enq.accepted) != 1 { // only the child's initial task
		t.Fatalf("cancelled delegation should not wake parent, accepted = %d", len(enq.accepted))
	}

	// DeleteChildren cleans child conversation, files, and runtime session.
	followups, err := dm.DeleteChildren(t.Context(), parent.ID)
	if err != nil || len(followups) != 1 {
		t.Fatalf("DeleteChildren = %d followups, %v", len(followups), err)
	}
	if _, exists := convRepo.rows[child.ConversationID]; exists {
		t.Fatal("child conversation was not deleted")
	}
}
