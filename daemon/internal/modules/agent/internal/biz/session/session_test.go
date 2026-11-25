package session_test

import (
	"context"
	"encoding/json"
	"errors"
	"log/slog"
	"strings"
	"testing"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agent/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agent/internal/biz/session"
	"github.com/chovy-ai/batonai/daemon/internal/shared/clock"
	"github.com/chovy-ai/batonai/daemon/internal/shared/idgen"
	"github.com/chovy-ai/batonai/shared/errs"
)

type stubTx struct {
	inTx        bool
	afterCommit []func(context.Context)
}

func (t *stubTx) InTx(ctx context.Context, fn func(context.Context) error) error {
	t.inTx = true
	err := fn(ctx)
	t.inTx = false
	if err != nil {
		t.afterCommit = nil
		return err
	}
	hooks := t.afterCommit
	t.afterCommit = nil
	for _, h := range hooks {
		h(ctx)
	}
	return nil
}

func (t *stubTx) InReadTx(ctx context.Context, fn func(context.Context) error) error { return fn(ctx) }

func (t *stubTx) AfterCommit(_ context.Context, fn func(context.Context)) {
	t.afterCommit = append(t.afterCommit, fn)
}

type stubSessionRepo struct {
	records map[string]session.Record
	seq     int64
}

func newStubSessionRepo() *stubSessionRepo {
	return &stubSessionRepo{records: map[string]session.Record{}}
}

func (r *stubSessionRepo) Create(_ context.Context, rec *session.Record) (session.Record, error) {
	r.records[rec.ID] = *rec
	return *rec, nil
}

func (r *stubSessionRepo) Get(_ context.Context, key contract.SessionKey) (session.Record, error) {
	rec, ok := r.records[key.SessionID]
	if !ok || rec.AgentID != key.AgentID {
		return session.Record{}, contract.ErrSessionNotFound
	}
	return rec, nil
}

func (r *stubSessionRepo) GetByID(_ context.Context, id string) (session.Record, error) {
	rec, ok := r.records[id]
	if !ok {
		return session.Record{}, contract.ErrSessionNotFound
	}
	return rec, nil
}

func (r *stubSessionRepo) List(_ context.Context, agentID string, archived bool, afterSeq int64) ([]session.Record, error) {
	var out []session.Record
	for id := range r.records {
		rec := r.records[id]
		if rec.AgentID == agentID && rec.Archived == archived && rec.ListSeq > afterSeq {
			out = append(out, rec)
		}
	}
	return out, nil
}

func (r *stubSessionRepo) ListSeq(_ context.Context) (int64, error) { return r.seq, nil }
func (r *stubSessionRepo) NextListSeq(_ context.Context) (int64, error) {
	r.seq++
	return r.seq, nil
}

func (r *stubSessionRepo) Save(_ context.Context, rec *session.Record) error {
	r.records[rec.ID] = *rec
	return nil
}

func (r *stubSessionRepo) Delete(_ context.Context, id string) error {
	delete(r.records, id)
	return nil
}

type stubAgentLookup struct{ agents map[string]contract.Agent }

func (a stubAgentLookup) GetAgent(_ context.Context, id string) (contract.Agent, error) {
	val, ok := a.agents[id]
	if !ok {
		return contract.Agent{}, contract.ErrAgentNotFound
	}
	return val, nil
}

type stubSkillLoader struct{ skills []contract.Skill }

func (l stubSkillLoader) SkillsForLaunch(_ context.Context, _ string) ([]contract.Skill, error) {
	return l.skills, nil
}

type stubMemoryContext struct {
	instructions string
	reminder     string
	committed    int
	deleted      []string
}

func (m *stubMemoryContext) PrepareContext(_ context.Context, _, _ string, _ bool) (string, string, func(context.Context)) {
	return m.instructions, m.reminder, func(context.Context) { m.committed++ }
}

func (m *stubMemoryContext) DeleteSnapshot(_ context.Context, _, sessionID string) {
	m.deleted = append(m.deleted, sessionID)
}

type stubRuntime struct {
	tx                *stubTx
	sessions          map[string]session.RuntimeSession
	lastSend          *session.RuntimeSendInput
	permissionInTx    bool
	followupRan       int
	answerDetached    []session.DetachedInteraction
	recoverableEvents []contract.SessionEvent
}

func (r *stubRuntime) Create(_ context.Context, in *session.CreateRuntimeInput) (session.RuntimeSession, error) {
	rt := session.RuntimeSession{ID: "rt-" + in.SessionID, OwnerID: in.SessionID, Provider: in.Provider, Cwd: in.Cwd, Settings: in.Settings}
	r.sessions[rt.ID] = rt
	return rt, nil
}

func (r *stubRuntime) Get(_ context.Context, id string) (session.RuntimeSession, error) {
	return r.sessions[id], nil
}

func (r *stubRuntime) GetMany(_ context.Context, ids []string) ([]session.RuntimeSession, error) {
	out := make([]session.RuntimeSession, 0, len(ids))
	for _, id := range ids {
		if s, ok := r.sessions[id]; ok {
			out = append(out, s)
		}
	}
	return out, nil
}

func (r *stubRuntime) ListTurns(_ context.Context, _ string, _ int64, _ int32) (contract.TurnPage, error) {
	return contract.TurnPage{}, nil
}

func (r *stubRuntime) ListEvents(_ context.Context, _ string, _ int64, _ int32) (contract.EventPage, error) {
	return contract.EventPage{}, nil
}

func (r *stubRuntime) UpdateSettings(_ context.Context, id string, patch contract.SettingsPatch) (bool, error) {
	s := r.sessions[id]
	next, _ := s.Settings.WithPatch(patch)
	changed := next != s.Settings
	s.Settings = next
	r.sessions[id] = s
	return changed, nil
}

func (r *stubRuntime) ApplyPermission(_ context.Context, _ string, _ contract.SettingsPatch) error {
	r.permissionInTx = r.tx.inTx
	return nil
}

func (r *stubRuntime) SetCwd(_ context.Context, id, cwd string) (bool, error) {
	s := r.sessions[id]
	if s.LastSeq > 0 {
		return false, contract.ErrDirectoryLocked
	}
	s.Cwd = cwd
	r.sessions[id] = s
	return true, nil
}

func (r *stubRuntime) Delete(_ context.Context, id string) (session.Followup, error) {
	delete(r.sessions, id)
	return func(context.Context) error { r.followupRan++; return nil }, nil
}

func (r *stubRuntime) Send(_ context.Context, id string, in *session.RuntimeSendInput) (session.RuntimeSendResult, error) {
	r.lastSend = in
	s := r.sessions[id]
	s.ActiveTurnID = "turn-1"
	s.LastSeq++
	r.sessions[id] = s
	return session.RuntimeSendResult{
		Session:  s,
		Turn:     contract.Turn{ID: "turn-1", Index: 1},
		Followup: func(context.Context) error { r.followupRan++; return nil },
	}, nil
}

func (r *stubRuntime) Steer(_ context.Context, _, _ string, in *contract.SessionInput) (contract.Message, error) {
	return contract.Message{Text: in.Text}, nil
}

func (r *stubRuntime) Interrupt(_ context.Context, _, _ string) (session.Followup, error) {
	return func(context.Context) error { r.followupRan++; return nil }, nil
}

func (r *stubRuntime) Answer(_ context.Context, _, _, _, _ string) (session.RuntimeAnswerResult, error) {
	return session.RuntimeAnswerResult{
		DetachedInteractions: r.answerDetached,
		Followup:             func(context.Context) error { r.followupRan++; return nil },
	}, nil
}

func (r *stubRuntime) ListRecoverable(_ context.Context) ([]session.RuntimeSession, error) {
	out := make([]session.RuntimeSession, 0, len(r.sessions))
	for id := range r.sessions {
		out = append(out, r.sessions[id])
	}
	return out, nil
}

func (r *stubRuntime) Recover(_ context.Context, _ string) ([]contract.SessionEvent, error) {
	return r.recoverableEvents, nil
}

type stubPublisher struct {
	updated []contract.Session
	events  int
	deleted []string
}

func (p *stubPublisher) PublishSessionEvents(_ context.Context, _ string, events []contract.SessionEvent) {
	p.events += len(events)
}

func (p *stubPublisher) PublishSessionUpdated(_ context.Context, _ int64, s *contract.Session) {
	p.updated = append(p.updated, *s)
}

func (p *stubPublisher) PublishSessionDeleted(_ context.Context, _, sessionID string, _ int64) {
	p.deleted = append(p.deleted, sessionID)
}

func TestAgentSessionDirectoryLockBusyTitleEventsAndRecovery(t *testing.T) {
	t.Parallel()
	ctx := t.Context()
	tx := &stubTx{}
	repo := newStubSessionRepo()
	agents := stubAgentLookup{agents: map[string]contract.Agent{
		"a1": {
			ID: "a1",
			Config: contract.Config{
				Name: "Coder", Provider: contract.ProviderCodex, Instructions: "Base prompt",
				CustomArgs: []string{"--flag"},
			},
		},
	}}
	mem := &stubMemoryContext{instructions: "## Memory", reminder: "<system-reminder>delta</system-reminder>"}
	rt := &stubRuntime{tx: tx, sessions: map[string]session.RuntimeSession{}}
	pub := &stubPublisher{}
	clk := clock.NewManual(time.Unix(1760000000, 0).UTC())
	svc := session.New(repo, agents, stubSkillLoader{}, mem, rt, pub, tx, clk, idgen.UUIDv7{}, slog.New(slog.DiscardHandler))

	// Relative cwd is rejected.
	if _, err := svc.CreateSession(ctx, "a1", "relative/dir"); !errors.Is(err, errs.ErrInvalidArgument) {
		t.Fatalf("relative cwd = %v, want %v", err, errs.ErrInvalidArgument)
	}
	created, err := svc.CreateSession(ctx, "a1", "/tmp/work")
	if err != nil || created.Cwd != "/tmp/work" || len(pub.updated) != 1 {
		t.Fatalf("CreateSession = %+v, %v", created, err)
	}
	key := contract.SessionKey{AgentID: "a1", SessionID: created.ID}

	// UpdateSettings applies permission outside write transaction.
	if _, err := svc.UpdateSettings(ctx, key, contract.SettingsPatch{PermissionMode: new("auto")}); err != nil {
		t.Fatalf("UpdateSettings: %v", err)
	}
	if rt.permissionInTx {
		t.Fatal("ApplyPermission ran inside write transaction")
	}

	// First send sets title excerpt, runs memory commit + followup after commit.
	longText := "   Hello   world   " + strings.Repeat("a", 100)
	if _, err := svc.Send(ctx, key, &contract.SessionInput{Text: longText}); err != nil {
		t.Fatalf("Send: %v", err)
	}
	got, err := svc.GetSession(ctx, key)
	if err != nil || len([]rune(got.Title)) != 80 || !strings.HasPrefix(got.Title, "Hello world ") {
		t.Fatalf("first turn title = %q, %v", got.Title, err)
	}
	if mem.committed != 1 || rt.followupRan != 1 || !strings.Contains(rt.lastSend.Launch.Instructions, "Base prompt") {
		t.Fatalf("post-commit state committed=%d followup=%d", mem.committed, rt.followupRan)
	}

	// Concurrent send while active turn is busy is rejected, and directory is locked.
	if _, err := svc.Send(ctx, key, &contract.SessionInput{Text: "busy"}); !errors.Is(err, contract.ErrSessionBusy) {
		t.Fatalf("busy send = %v, want %v", err, contract.ErrSessionBusy)
	}
	if _, err := svc.SetDirectory(ctx, key, "/tmp/other"); !errors.Is(err, contract.ErrDirectoryLocked) {
		t.Fatalf("locked directory = %v, want %v", err, contract.ErrDirectoryLocked)
	}

	// RecoverAll processes message.created and updates LastMessagePreview + publishes.
	msgPayload, err := json.Marshal(contract.Message{Text: "Recovered   preview"})
	if err != nil {
		t.Fatal(err)
	}
	rt.recoverableEvents = []contract.SessionEvent{{Seq: 2, Type: contract.EventMessageCreated, Payload: msgPayload}}
	if err := svc.RecoverAll(ctx); err != nil {
		t.Fatalf("RecoverAll: %v", err)
	}
	got, err = svc.GetSession(ctx, key)
	if err != nil || got.LastMessagePreview != "Recovered preview" || pub.events != 1 {
		t.Fatalf("recovered session = %+v, pub.events=%d, %v", got, pub.events, err)
	}

	// Delete removes session, publishes deletion, deletes snapshot, and runs followup.
	if err := svc.DeleteSession(ctx, key); err != nil {
		t.Fatalf("DeleteSession: %v", err)
	}
	if len(pub.deleted) != 1 || len(mem.deleted) != 1 || rt.followupRan != 2 {
		t.Fatalf("delete post-commit state deleted=%v mem=%v followup=%d", pub.deleted, mem.deleted, rt.followupRan)
	}
}
