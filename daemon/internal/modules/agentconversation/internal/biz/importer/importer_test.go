package importer

import (
	"context"
	"errors"
	"log/slog"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/conversation"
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

func (r *memConvRepo) GetConversation(_ context.Context, id string) (conversation.Record, error) {
	return r.rows[id], nil
}

func (r *memConvRepo) ListConversations(context.Context, int64) ([]conversation.Record, error) {
	return nil, nil
}

func (r *memConvRepo) ConversationsWithQueue(context.Context) ([]conversation.Record, error) {
	return nil, nil
}

func (r *memConvRepo) InsertConversation(context.Context, string, string, int64) error { return nil }

func (r *memConvRepo) InsertSideConversation(context.Context, string, string, int64, *conversation.SideCreation) error {
	return nil
}

func (r *memConvRepo) InsertForkConversation(context.Context, string, string, string, string, int64, contract.ForkLineage) error {
	return nil
}

func (r *memConvRepo) InsertImportedConversation(_ context.Context, id, sessionID, title, lastPreview string, createdAt, updatedAt int64, projectID string) error {
	r.rows[id] = conversation.Record{ID: id, SessionID: sessionID, Title: title, LastMessagePreview: lastPreview, CreatedAt: createdAt, UpdatedAt: updatedAt, ProjectID: projectID}
	return nil
}

func (r *memConvRepo) InsertChildConversation(context.Context, string, string, string, string, int64) error {
	return nil
}

func (r *memConvRepo) SaveConversation(_ context.Context, row *conversation.Record) error {
	r.rows[row.ID] = *row
	return nil
}
func (r *memConvRepo) DeleteConversation(context.Context, string) error { return nil }
func (r *memConvRepo) NextListSeq(context.Context) (int64, error)       { r.seq++; return r.seq, nil }
func (r *memConvRepo) ListSeq(context.Context) (int64, error)           { return r.seq, nil }
func (r *memConvRepo) RecordConversationCreation(context.Context, conversation.CreationReceipt) error {
	return nil
}

func (r *memConvRepo) ConversationCreation(context.Context, string) (conversation.CreationReceipt, bool, error) {
	return conversation.CreationReceipt{}, false, nil
}

type memImportRepo struct {
	imported map[string]string
	projects map[string]bool
}

func (r *memImportRepo) ImportedConversation(_ context.Context, p contract.Provider, src string) (string, bool, error) {
	id, ok := r.imported[string(p)+":"+src]
	return id, ok, nil
}

func (r *memImportRepo) RecordImport(_ context.Context, p contract.Provider, src, convID string) error {
	r.imported[string(p)+":"+src] = convID
	return nil
}

func (r *memImportRepo) FolderProjectExists(_ context.Context, id string) (bool, error) {
	return r.projects[id], nil
}

type memRuntime struct {
	sessions map[string]conversation.RuntimeSession
	tx       *memTx
}

func (rt *memRuntime) Create(context.Context, *conversation.RuntimeCreateInput) (conversation.RuntimeSession, error) {
	return conversation.RuntimeSession{}, nil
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
func (rt *memRuntime) Delete(context.Context, string) (conversation.Followup, error) {
	return func(context.Context) error { return nil }, nil
}
func (rt *memRuntime) ScheduleTitle(context.Context, *conversation.RuntimeTitleJob) {}
func (rt *memRuntime) ListHistory(_ context.Context, provider contract.Provider, _ string) (HistoryPage, error) {
	c := contract.ImportCandidate{
		ID:       "native-1",
		Provider: provider,
		Title:    "Old Session",
	}
	return HistoryPage{Candidates: []contract.ImportCandidate{c}}, nil
}

func (rt *memRuntime) Import(ctx context.Context, convID string, provider contract.Provider, srcID string, save func(context.Context, *ImportResult) error) error {
	s := conversation.RuntimeSession{ID: "sess-" + convID, OwnerID: convID, Provider: provider, Cwd: "/repo"}
	rt.sessions[s.ID] = s
	return rt.tx.InTx(ctx, func(ctx context.Context) error {
		return save(ctx, &ImportResult{
			Session: s, Provider: provider, SourceID: srcID, Title: "Old Session",
			LastPrompt: "last question", CreatedAt: time.Date(2026, 11, 20, 0, 0, 0, 0, time.UTC),
		})
	})
}

type noopPub struct{}

func (noopPub) PublishSummaries(context.Context, int64, []contract.Conversation) {}
func (noopPub) PublishDeleted(context.Context, int64, string)                    {}
func (noopPub) PublishEvents(context.Context, string, []contract.Event)          {}

func TestHistoryImporterListImportAndSingleFlight(t *testing.T) {
	t.Parallel()
	tx := &memTx{}
	convRepo := &memConvRepo{rows: make(map[string]conversation.Record)}
	impRepo := &memImportRepo{imported: make(map[string]string), projects: map[string]bool{"proj-1": true}}
	rt := &memRuntime{sessions: make(map[string]conversation.RuntimeSession), tx: tx}
	clk := clock.NewManual(time.Date(2026, 11, 25, 12, 0, 0, 0, time.UTC))
	mgr := conversation.New(convRepo, rt, noopPub{}, tx, clk, &memIDs{}, slog.New(slog.DiscardHandler))
	imp := New(mgr, convRepo, impRepo, rt, clk, slog.New(slog.DiscardHandler))

	// Invalid provider rejected.
	if _, err := imp.ListNativeHistory(t.Context(), contract.Provider("unknown"), ""); !errors.Is(err, errs.ErrInvalidArgument) {
		t.Fatalf("invalid provider err = %v, want ErrInvalidArgument", err)
	}
	// Missing project rejected.
	if _, err := imp.ImportNativeHistory(t.Context(), &contract.ImportBatch{
		Provider: contract.ProviderCodex, SourceIDs: []string{"native-1"}, ProjectID: "missing",
	}); !errors.Is(err, errs.ErrInvalidArgument) {
		t.Fatalf("missing project err = %v, want ErrInvalidArgument", err)
	}

	// Invalid native source ID is rejected upfront.
	if _, err := imp.ImportNativeHistory(t.Context(), &contract.ImportBatch{
		Provider: contract.ProviderCodex, SourceIDs: []string{"../bad"}, ProjectID: "proj-1",
	}); !errors.Is(err, errs.ErrInvalidArgument) {
		t.Fatalf("invalid source ID err = %v, want ErrInvalidArgument", err)
	}

	// First import creates conversation; second import reports already imported.
	outcomes, err := imp.ImportNativeHistory(t.Context(), &contract.ImportBatch{
		Provider: contract.ProviderCodex, SourceIDs: []string{"native-1"}, ProjectID: "proj-1",
	})
	if err != nil || len(outcomes) != 1 || outcomes[0].Status != "imported" {
		t.Fatalf("outcomes = %+v, %v", outcomes, err)
	}
	again, err := imp.ImportNativeHistory(t.Context(), &contract.ImportBatch{
		Provider: contract.ProviderCodex, SourceIDs: []string{"native-1"}, ProjectID: "proj-1",
	})
	if err != nil || len(again) != 1 || again[0].ConversationID != outcomes[0].ConversationID {
		t.Fatalf("re-import outcomes = %+v, %v", again, err)
	}
	page, err := imp.ListNativeHistory(t.Context(), contract.ProviderCodex, "")
	if err != nil || len(page.Candidates) != 1 || page.Candidates[0].ImportedID != outcomes[0].ConversationID {
		t.Fatalf("ListNativeHistory after import = %+v, %v", page, err)
	}

	// Single-flight lock rejects concurrent import with ErrImportRunning.
	imp.imports.Lock()
	_, busyErr := imp.ImportNativeHistory(t.Context(), &contract.ImportBatch{
		Provider: contract.ProviderCodex, SourceIDs: []string{"native-2"},
	})
	imp.imports.Unlock()
	if !errors.Is(busyErr, contract.ErrImportRunning) {
		t.Fatalf("concurrent import err = %v, want ErrImportRunning", busyErr)
	}
}

func (rt *memRuntime) QueueStates(context.Context, []string) (map[string]contract.QueueState, error) {
	return map[string]contract.QueueState{}, nil
}

func (rt *memRuntime) CreateChild(ctx context.Context, in *conversation.RuntimeCreateInput) (conversation.RuntimeSession, error) {
	return rt.Create(ctx, in)
}

func (rt *memRuntime) CancelChild(context.Context, string, string, string) (conversation.Followup, error) {
	return func(context.Context) error { return nil }, nil
}
