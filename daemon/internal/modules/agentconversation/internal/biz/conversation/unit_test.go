package conversation

import (
	"context"
	"encoding/json"
	"errors"
	"log/slog"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	"github.com/chovy-ai/batonai/daemon/internal/shared/clock"
)

type memTx struct {
	after []func(context.Context)
}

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

func (t *memTx) InReadTx(ctx context.Context, fn func(context.Context) error) error {
	return fn(ctx)
}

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

type memRepo struct {
	rows     map[string]Record
	receipts map[string]CreationReceipt
	seq      int64
}

func newMemRepo() *memRepo {
	return &memRepo{
		rows:     make(map[string]Record),
		receipts: make(map[string]CreationReceipt),
	}
}

func (r *memRepo) GetConversation(_ context.Context, id string) (Record, error) {
	row, ok := r.rows[id]
	if !ok {
		return Record{}, contract.ErrNotFound.With("conversation_id", id)
	}
	return row, nil
}

func (r *memRepo) ListConversations(_ context.Context, afterListSeq int64) ([]Record, error) {
	var out []Record
	for id := range r.rows {
		row := r.rows[id]
		if row.ListSeq > afterListSeq {
			out = append(out, row)
		}
	}
	return out, nil
}

func (r *memRepo) ConversationsWithQueue(_ context.Context) ([]Record, error) {
	var out []Record
	for id := range r.rows {
		row := r.rows[id]
		if row.QueueCount > 0 {
			out = append(out, row)
		}
	}
	return out, nil
}

func (r *memRepo) InsertConversation(_ context.Context, id, sessionID string, now int64) error {
	r.rows[id] = Record{
		ID: id, SessionID: sessionID, Kind: "main", TitleState: TitleInitial,
		CreatedAt: now, UpdatedAt: now,
	}
	return nil
}

func (r *memRepo) InsertSideConversation(_ context.Context, id, sessionID string, now int64, side *SideCreation) error {
	r.rows[id] = Record{
		ID: id, SessionID: sessionID, Kind: "side", Title: side.Title, TitleState: TitleManual,
		CreatedAt: now, UpdatedAt: now,
		SideSourceID: side.Source.SourceID, SideSourceTurnID: side.Source.SourceTurnID,
		SideQuote: side.Source.Quote, SideContext: side.History,
	}
	return nil
}

func (r *memRepo) InsertForkConversation(_ context.Context, id, sessionID, title, lastPreview string, now int64, source contract.ForkLineage) error {
	r.rows[id] = Record{
		ID: id, SessionID: sessionID, Kind: "main", Title: title, TitleState: TitleManual,
		LastMessagePreview: lastPreview, CreatedAt: now, UpdatedAt: now,
		ForkSourceID: source.SourceID, ForkSourceTurnID: source.SourceTurnID,
	}
	return nil
}

func (r *memRepo) InsertImportedConversation(_ context.Context, id, sessionID, title, lastPreview string, createdAt, updatedAt int64, projectID string) error {
	r.rows[id] = Record{
		ID: id, SessionID: sessionID, Kind: "main", Title: title, TitleState: TitleManual,
		LastMessagePreview: lastPreview, CreatedAt: createdAt, UpdatedAt: updatedAt, ProjectID: projectID,
	}
	return nil
}

func (r *memRepo) InsertChildConversation(_ context.Context, id, sessionID, title, titleState string, now int64) error {
	r.rows[id] = Record{
		ID: id, SessionID: sessionID, Kind: "main", Title: title, TitleState: titleState,
		CreatedAt: now, UpdatedAt: now,
	}
	return nil
}

func (r *memRepo) SaveConversation(_ context.Context, row *Record) error {
	r.rows[row.ID] = *row
	return nil
}

func (r *memRepo) DeleteConversation(_ context.Context, id string) error {
	delete(r.rows, id)
	return nil
}

func (r *memRepo) NextListSeq(_ context.Context) (int64, error) {
	r.seq++
	return r.seq, nil
}

func (r *memRepo) ListSeq(_ context.Context) (int64, error) { return r.seq, nil }

func (r *memRepo) RecordConversationCreation(_ context.Context, receipt CreationReceipt) error {
	r.receipts[receipt.ClientRequestID] = receipt
	return nil
}

func (r *memRepo) ConversationCreation(_ context.Context, clientRequestID string) (CreationReceipt, bool, error) {
	rec, ok := r.receipts[clientRequestID]
	return rec, ok, nil
}

type memRuntime struct {
	sessions     map[string]RuntimeSession
	nextSeq      int64
	refHistories map[string]contract.ReferenceHistory
	titleJobs    []*RuntimeTitleJob
	deleted      []string
	cwdLocked    bool
}

func newMemRuntime() *memRuntime {
	return &memRuntime{
		sessions:     make(map[string]RuntimeSession),
		refHistories: make(map[string]contract.ReferenceHistory),
	}
}

func (rt *memRuntime) Create(_ context.Context, in *RuntimeCreateInput) (RuntimeSession, error) {
	sid := "sess-" + in.ConversationID
	s := RuntimeSession{ID: sid, OwnerID: in.ConversationID, Provider: in.Provider, Cwd: in.Cwd, Settings: in.Settings}
	rt.sessions[sid] = s
	return s, nil
}

func (rt *memRuntime) Get(_ context.Context, sessionID string) (RuntimeSession, error) {
	s, ok := rt.sessions[sessionID]
	if !ok {
		return RuntimeSession{}, errors.New("session not found")
	}
	return s, nil
}

func (rt *memRuntime) GetMany(_ context.Context, sessionIDs []string) ([]RuntimeSession, error) {
	out := make([]RuntimeSession, 0, len(sessionIDs))
	for _, id := range sessionIDs {
		if s, ok := rt.sessions[id]; ok {
			out = append(out, s)
		}
	}
	return out, nil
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

func (rt *memRuntime) ReferenceMessages(_ context.Context, sessionID, _ string) (contract.ReferenceHistory, error) {
	return rt.refHistories[sessionID], nil
}

func (rt *memRuntime) Append(_ context.Context, sessionID string, events []RuntimeAppendEvent) ([]contract.Event, error) {
	out := make([]contract.Event, 0, len(events))
	for _, ev := range events {
		rt.nextSeq++
		out = append(out, contract.Event{Seq: rt.nextSeq, Type: ev.Type, Payload: ev.Payload})
	}
	if s, ok := rt.sessions[sessionID]; ok {
		s.LastSeq = rt.nextSeq
		rt.sessions[sessionID] = s
	}
	return out, nil
}

func (rt *memRuntime) ApplyPermission(context.Context, string, contract.PermissionMode) error {
	return nil
}

func (rt *memRuntime) UpdateSettings(_ context.Context, sessionID string, patch contract.SettingsPatch) (contract.Settings, contract.SettingsPatch, error) {
	s := rt.sessions[sessionID]
	changed := contract.SettingsPatch{}
	if patch.Model != nil && *patch.Model != s.Settings.Model {
		s.Settings.Model = *patch.Model
		changed.Model = patch.Model
	}
	if patch.PermissionMode != nil && contract.PermissionMode(*patch.PermissionMode) != s.Settings.PermissionMode {
		s.Settings.PermissionMode = contract.PermissionMode(*patch.PermissionMode)
		changed.PermissionMode = patch.PermissionMode
	}
	rt.sessions[sessionID] = s
	return s.Settings, changed, nil
}

func (rt *memRuntime) SetCwd(_ context.Context, sessionID, cwd string) (bool, error) {
	if rt.cwdLocked {
		return false, contract.ErrDirectoryLocked
	}
	s := rt.sessions[sessionID]
	if s.Cwd == cwd {
		return false, nil
	}
	s.Cwd = cwd
	rt.sessions[sessionID] = s
	return true, nil
}

func (rt *memRuntime) StopBackgroundTasks(context.Context, string) error { return nil }

func (rt *memRuntime) Delete(_ context.Context, sessionID string) (Followup, error) {
	delete(rt.sessions, sessionID)
	rt.deleted = append(rt.deleted, sessionID)
	return func(context.Context) error { return nil }, nil
}

func (rt *memRuntime) ScheduleTitle(_ context.Context, job *RuntimeTitleJob) {
	rt.titleJobs = append(rt.titleJobs, job)
}

type memPublisher struct {
	summaries [][]contract.Conversation
	deleted   []string
	events    map[string][]contract.Event
}

func newMemPublisher() *memPublisher {
	return &memPublisher{events: make(map[string][]contract.Event)}
}

func (p *memPublisher) PublishSummaries(_ context.Context, _ int64, convs []contract.Conversation) {
	p.summaries = append(p.summaries, convs)
}

func (p *memPublisher) PublishDeleted(_ context.Context, _ int64, id string) {
	p.deleted = append(p.deleted, id)
}

func (p *memPublisher) PublishEvents(_ context.Context, id string, evs []contract.Event) {
	p.events[id] = append(p.events[id], evs...)
}

type memFiles struct{ released []string }

func (f *memFiles) Release(_ context.Context, id string) error {
	f.released = append(f.released, id)
	return nil
}

type memProjects struct{}

func (memProjects) DefaultFolderProject() (contract.FolderProject, error) {
	return contract.FolderProject{ID: "unassigned", Path: "/tmp/default", Default: true}, nil
}

func (memProjects) ListFolderProjects(_ context.Context, def contract.FolderProject, _ time.Time) ([]contract.FolderProject, error) {
	return []contract.FolderProject{def}, nil
}

func (memProjects) ListProviderPermissions(context.Context) ([]contract.ProviderPermission, error) {
	return nil, nil
}

type memQueueReader struct{}

func (memQueueReader) ReadQueueContent(context.Context, *Record) (contract.QueueContent, error) {
	return contract.QueueContent{}, nil
}

type memChildCleaner struct{ cleaned []string }

func (c *memChildCleaner) DeleteChildren(_ context.Context, parentID string) ([]Followup, error) {
	c.cleaned = append(c.cleaned, parentID)
	return nil, nil
}

func newTestManager() (*Manager, *memRepo, *memRuntime, *memPublisher, *memFiles, *memChildCleaner) {
	repo := newMemRepo()
	rt := newMemRuntime()
	pub := newMemPublisher()
	files := &memFiles{}
	cleaner := &memChildCleaner{}
	clk := clock.NewManual(time.Date(2026, 11, 25, 12, 0, 0, 0, time.UTC))
	mgr := New(repo, rt, pub, &memTx{}, clk, &memIDs{}, slog.New(slog.DiscardHandler))
	mgr.SetCollaborators(memProjects{}, memQueueReader{})
	mgr.BeforeDelete(func(_ context.Context, runtimeID string) error {
		for key := range repo.rows {
			row := repo.rows[key]
			if row.SessionID == runtimeID {
				cleaner.cleaned = append(cleaner.cleaned, row.ID)
			}
		}
		return nil
	})
	return mgr, repo, rt, pub, files, cleaner
}

func TestChangeUnitAndHelpers(t *testing.T) {
	t.Parallel()
	mgr, repo, rt, pub, _, _ := newTestManager()
	created, err := mgr.CreateConversation(t.Context(), &contract.CreateInput{Provider: contract.ProviderCodex, Cwd: "/repo"})
	if err != nil {
		t.Fatalf("CreateConversation: %v", err)
	}
	dispatched := false
	err = mgr.Change(t.Context(), created.ID, func(u *ChangeUnit) error {
		u.Summary = true
		u.GenerateTitle = true
		u.Dispatch = func(context.Context) error { dispatched = true; return nil }
		return u.Event(contract.EventConversationUpdated, map[string]string{"note": "ok"})
	})
	if err != nil {
		t.Fatalf("Change: %v", err)
	}
	if !dispatched {
		t.Fatal("expected post-commit dispatch followup to run")
	}
	if len(pub.events[created.ID]) != 1 {
		t.Fatalf("published events = %d, want 1", len(pub.events[created.ID]))
	}
	if len(rt.titleJobs) != 1 {
		t.Fatalf("scheduled title jobs = %d, want 1", len(rt.titleJobs))
	}
	row := repo.rows[created.ID]
	if got := Preview("  hello\nworld  ", 8); got != "hello wo" {
		t.Fatalf("Preview = %q, want %q", got, "hello wo")
	}
	if spec := LaunchFor(&row, &RuntimeSession{Instructions: "base"}); !spec.EnableDelegation {
		t.Fatal("main conversation should enable delegation")
	}
	childRow := row
	if spec := LaunchFor(&childRow, &RuntimeSession{ParentSessionID: "parent"}); spec.EnableDelegation {
		t.Fatal("child conversation must not enable delegation")
	}
	sideRow := row
	sideRow.Kind = "side"
	if spec := LaunchFor(&sideRow, &RuntimeSession{}); spec.EnableDelegation {
		t.Fatal("side conversation must not enable delegation")
	}
	if _, err := EncodeJSON(json.RawMessage(`{"a":1}`)); err != nil {
		t.Fatalf("EncodeJSON: %v", err)
	}
}

func (rt *memRuntime) QueueStates(context.Context, []string) (map[string]contract.QueueState, error) {
	return map[string]contract.QueueState{}, nil
}

func (rt *memRuntime) CreateChild(ctx context.Context, in *RuntimeCreateInput) (RuntimeSession, error) {
	return rt.Create(ctx, in)
}

func (rt *memRuntime) CancelChild(context.Context, string, string, string) (Followup, error) {
	return func(context.Context) error { return nil }, nil
}
