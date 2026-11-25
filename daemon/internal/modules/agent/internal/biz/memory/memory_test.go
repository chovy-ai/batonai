package memory_test

import (
	"context"
	"errors"
	"log/slog"
	"strings"
	"testing"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agent/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agent/internal/biz/memory"
)

type stubMemoryStore struct {
	root      string
	entries   map[string]contract.MemoryEntry
	trash     map[string]contract.MemoryEntry
	snapshots map[string][]byte
	parseErr  error
	parsed    contract.MemoryEntry
	writeErr  error
}

func newStubMemoryStore() *stubMemoryStore {
	return &stubMemoryStore{
		root:      "/tmp/agents/a1/memory",
		entries:   map[string]contract.MemoryEntry{},
		trash:     map[string]contract.MemoryEntry{},
		snapshots: map[string][]byte{},
	}
}

func (s *stubMemoryStore) Root(string) string { return s.root }
func (s *stubMemoryStore) ReadIndex(_ context.Context, _ string) (string, error) {
	list := make([]contract.MemoryEntry, 0, len(s.entries))
	for k := range s.entries {
		list = append(list, s.entries[k])
	}
	idx, _ := contract.FormatMemoryIndex(list, 0)
	return idx, nil
}

func (s *stubMemoryStore) ParseDocument(string) (contract.MemoryEntry, error) {
	return s.parsed, s.parseErr
}

func (s *stubMemoryStore) List(_ context.Context, _ string) ([]contract.MemoryEntry, error) {
	out := make([]contract.MemoryEntry, 0, len(s.entries))
	for k := range s.entries {
		out = append(out, s.entries[k])
	}
	return out, nil
}

func (s *stubMemoryStore) Read(_ context.Context, _, path string) (contract.MemoryEntry, error) {
	e, ok := s.entries[path]
	if !ok {
		return contract.MemoryEntry{}, contract.ErrMemoryNotFound
	}
	return e, nil
}

func (s *stubMemoryStore) Search(_ context.Context, _, query string) ([]contract.MemoryHit, error) {
	var hits []contract.MemoryHit
	for k := range s.entries {
		e := s.entries[k]
		if strings.Contains(e.Body, query) || strings.Contains(e.Title, query) {
			hits = append(hits, contract.MemoryHit{Path: e.Path, Title: e.Title, Snippet: e.Body})
		}
	}
	return hits, nil
}

func (s *stubMemoryStore) Write(_ context.Context, _ string, write *memory.StoreWrite) (contract.MemoryEntry, error) {
	if s.writeErr != nil {
		return contract.MemoryEntry{}, s.writeErr
	}
	_, exists := s.entries[write.Entry.Path]
	if exists && !write.Update {
		return contract.MemoryEntry{}, contract.ErrMemoryExists
	}
	if !exists && write.Update {
		return contract.MemoryEntry{}, contract.ErrMemoryNotFound
	}
	entry := write.Entry
	entry.UpdatedAt = time.Unix(1760000000, 0).UTC()
	s.entries[entry.Path] = entry
	return entry, nil
}

func (s *stubMemoryStore) Delete(_ context.Context, _, path string) (string, error) {
	e, ok := s.entries[path]
	if !ok {
		return "", contract.ErrMemoryNotFound
	}
	delete(s.entries, path)
	trashPath := "123/" + path
	s.trash[trashPath] = e
	return trashPath, nil
}

func (s *stubMemoryStore) ListTrash(_ context.Context, _ string) ([]contract.TrashEntry, error) {
	var out []contract.TrashEntry
	for tp := range s.trash {
		e := s.trash[tp]
		out = append(out, contract.TrashEntry{TrashPath: tp, OriginalPath: e.Path, Title: e.Title})
	}
	return out, nil
}

func (s *stubMemoryStore) ReadTrash(_ context.Context, _, path string) (contract.MemoryEntry, error) {
	e, ok := s.trash[path]
	if !ok {
		return contract.MemoryEntry{}, contract.ErrMemoryNotFound
	}
	return e, nil
}

func (s *stubMemoryStore) Restore(_ context.Context, _, path string) (contract.MemoryEntry, error) {
	e, ok := s.trash[path]
	if !ok {
		return contract.MemoryEntry{}, contract.ErrMemoryNotFound
	}
	delete(s.trash, path)
	s.entries[e.Path] = e
	return e, nil
}

func (s *stubMemoryStore) Clear(_ context.Context, _ string) error {
	clear(s.entries)
	return nil
}

func (s *stubMemoryStore) ReadSnapshot(_ context.Context, _, sessionID string) ([]byte, error) {
	data, ok := s.snapshots[sessionID]
	if !ok {
		return nil, contract.ErrMemoryNotFound
	}
	return data, nil
}

func (s *stubMemoryStore) WriteSnapshot(_ context.Context, _, sessionID string, data []byte) error {
	s.snapshots[sessionID] = data
	return nil
}

func (s *stubMemoryStore) ReplaceSnapshot(_ context.Context, _, sessionID string, data []byte) error {
	s.snapshots[sessionID] = data
	return nil
}

func (s *stubMemoryStore) DeleteSnapshot(_ context.Context, _, sessionID string) error {
	delete(s.snapshots, sessionID)
	return nil
}

type stubTokens struct{ valid map[string]string }

func (t stubTokens) Verify(sessionID, token string) bool {
	return t.valid[sessionID] == token && token != ""
}

type stubSessions struct{ byID map[string]string }

func (s stubSessions) GetAgentIDBySessionID(_ context.Context, sessionID string) (string, error) {
	id, ok := s.byID[sessionID]
	if !ok {
		return "", contract.ErrSessionNotFound
	}
	return id, nil
}

type stubAgents struct{ archived map[string]bool }

func (a stubAgents) GetAgentStatus(_ context.Context, agentID string) (bool, error) {
	archived, ok := a.archived[agentID]
	if !ok {
		return false, contract.ErrAgentNotFound
	}
	return archived, nil
}

func TestMemoryManagerAuthValidationAndLifecycle(t *testing.T) {
	t.Parallel()
	ctx := t.Context()
	store := newStubMemoryStore()
	tokens := stubTokens{valid: map[string]string{"s1": "tok-1", "s-deleted": "tok-2"}}
	sessions := stubSessions{byID: map[string]string{"s1": "a1"}}
	agents := stubAgents{archived: map[string]bool{"a1": false, "a-arch": true}}
	mgr := memory.New(store, tokens, sessions, agents, slog.New(slog.DiscardHandler))

	// Invalid token or deleted session fails with ErrInvalidMemoryToken.
	if _, err := mgr.ListMemory(ctx, contract.MemoryAccess{Tool: true, SessionID: "s1", Token: "bad"}); !errors.Is(err, contract.ErrInvalidMemoryToken) {
		t.Fatalf("bad token = %v, want %v", err, contract.ErrInvalidMemoryToken)
	}
	if _, err := mgr.ListMemory(ctx, contract.MemoryAccess{Tool: true, SessionID: "s-deleted", Token: "tok-2"}); !errors.Is(err, contract.ErrInvalidMemoryToken) {
		t.Fatalf("deleted session token = %v, want %v", err, contract.ErrInvalidMemoryToken)
	}

	// Archived agent allows reads but rejects writes.
	if _, err := mgr.ListMemory(ctx, contract.MemoryAccess{AgentID: "a-arch"}); err != nil {
		t.Fatalf("read archived memory: %v", err)
	}
	if _, err := mgr.WriteMemory(ctx, contract.MemoryAccess{AgentID: "a-arch"}, &contract.MemoryWrite{
		Path: "reference/doc", Title: "Doc", Description: "Desc", Body: "Body",
	}); !errors.Is(err, contract.ErrAgentArchived) {
		t.Fatalf("write archived memory = %v, want %v", err, contract.ErrAgentArchived)
	}

	// Tool write stamps sessionID as source and strips body on ListMemory.
	written, err := mgr.WriteMemory(ctx, contract.MemoryAccess{Tool: true, SessionID: "s1", Token: "tok-1"}, &contract.MemoryWrite{
		Path: "reference/guide", Title: "Guide", Description: "Desc", Body: "Hello world",
	})
	if err != nil || written.Path != "reference/guide.md" || written.Source != "s1" {
		t.Fatalf("WriteMemory tool = %+v, %v", written, err)
	}
	listed, err := mgr.ListMemory(ctx, contract.MemoryAccess{AgentID: "a1"})
	if err != nil || len(listed) != 1 || listed[0].Body != "" {
		t.Fatalf("ListMemory stripped body = %+v, %v", listed, err)
	}

	// Conflict error propagates from store on WriteMemoryDocument.
	store.parsed = contract.MemoryEntry{Title: "Updated", Description: "Desc", Body: "Body"}
	store.writeErr = contract.ErrMemoryConflict
	if _, err := mgr.WriteMemoryDocument(ctx, "a1", "reference/guide.md", "---", new(time.Now())); !errors.Is(err, contract.ErrMemoryConflict) {
		t.Fatalf("WriteMemoryDocument conflict = %v, want %v", err, contract.ErrMemoryConflict)
	}
	store.writeErr = nil

	// First-turn context freezes snapshot and subsequent turn emits reminder after memory changes.
	instr, rem, commit := mgr.PrepareContext(ctx, "a1", "s1", true)
	if !strings.Contains(instr, "reference/guide.md") || rem != "" || commit == nil {
		t.Fatalf("first PrepareContext = rem=%q commit=%v", rem, commit != nil)
	}
	commit(ctx)

	if _, err := mgr.WriteMemory(ctx, contract.MemoryAccess{AgentID: "a1"}, &contract.MemoryWrite{
		Path: "feedback/rule", Title: "Rule", Description: "Always check", Body: "Details",
	}); err != nil {
		t.Fatal(err)
	}
	_, rem2, commit2 := mgr.PrepareContext(ctx, "a1", "s1", false)
	if !strings.Contains(rem2, "+ feedback/rule.md") || commit2 == nil {
		t.Fatalf("second PrepareContext reminder = %q", rem2)
	}
	commit2(ctx)
	_, rem3, _ := mgr.PrepareContext(ctx, "a1", "s1", false)
	if rem3 != "" {
		t.Fatalf("third PrepareContext after commit should be empty, got %q", rem3)
	}
}
