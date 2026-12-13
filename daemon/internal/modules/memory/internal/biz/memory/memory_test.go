package memory_test

import (
	"context"
	"errors"
	"log/slog"
	"strings"
	"testing"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/modules/memory/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/memory/internal/biz/memory"
)

type stubMemoryStore struct {
	root      string
	entries   map[string]contract.MemoryEntry
	trash     map[string]contract.MemoryEntry
	snapshots map[string][]byte
	parseErr  error
	parsed    contract.MemoryEntry
	writeErr  error
	listErr   error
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
	if s.listErr != nil {
		return nil, s.listErr
	}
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

type stubSessionAuth struct {
	tokens map[string]string
	agents map[string]string
}

func (s stubSessionAuth) VerifyToken(_ context.Context, sessionID, token string) (string, error) {
	if token == "" || s.tokens[sessionID] != token {
		return "", contract.ErrInvalidMemoryToken
	}
	return s.agents[sessionID], nil
}

type stubAgentAccess struct {
	archived map[string]bool
	missing  map[string]bool
	archErr  error
	missErr  error
}

func (a stubAgentAccess) CheckAccess(_ context.Context, agentID string, write bool) error {
	if a.missing[agentID] {
		return a.missErr
	}
	if write && a.archived[agentID] {
		return a.archErr
	}
	return nil
}

func TestMemoryAccessValidationSnapshotAndCompaction(t *testing.T) {
	t.Parallel()
	ctx := t.Context()
	store := newStubMemoryStore()
	archErr := errors.New("archived")
	missErr := errors.New("missing")
	auth := stubSessionAuth{
		tokens: map[string]string{"s1": "tok-1", "generic": "tok-g"},
		agents: map[string]string{"s1": "a1", "generic": ""},
	}
	agents := stubAgentAccess{
		archived: map[string]bool{"archived": true},
		missing:  map[string]bool{"missing": true},
		archErr:  archErr,
		missErr:  missErr,
	}
	mgr := memory.New(store, auth, agents, slog.New(slog.DiscardHandler))

	// Invalid token and generic worker rejections.
	if _, err := mgr.ListMemory(ctx, contract.MemoryAccess{Tool: true, SessionID: "s1", Token: "bad"}); !errors.Is(err, contract.ErrInvalidMemoryToken) {
		t.Fatalf("bad token = %v, want ErrInvalidMemoryToken", err)
	}
	if _, err := mgr.ListMemory(ctx, contract.MemoryAccess{Tool: true, SessionID: "generic", Token: "tok-g"}); !errors.Is(err, contract.ErrMemorySessionNotAttached) {
		t.Fatalf("generic worker = %v, want ErrMemorySessionNotAttached", err)
	}

	// Archived definition blocks writes while still allowing reads.
	if _, err := mgr.WriteMemory(ctx, contract.MemoryAccess{AgentID: "archived"}, &contract.MemoryWrite{
		Path: "reference/guide", Title: "Guide", Description: "Summary", Body: "Body",
	}); !errors.Is(err, archErr) {
		t.Fatalf("archived write = %v, want archErr", err)
	}
	if _, err := mgr.ListMemory(ctx, contract.MemoryAccess{AgentID: "archived"}); err != nil {
		t.Fatalf("archived read = %v", err)
	}

	// Tool write records session ID as source; ListMemory strips body.
	written, err := mgr.WriteMemory(ctx, contract.MemoryAccess{Tool: true, SessionID: "s1", Token: "tok-1"}, &contract.MemoryWrite{
		Path: "reference/guide", Title: "Guide", Description: "Summary", Body: "Body",
	})
	if err != nil || written.Source != "s1" || written.Path != "reference/guide.md" {
		t.Fatalf("WriteMemory = %+v, %v", written, err)
	}
	listed, err := mgr.ListMemory(ctx, contract.MemoryAccess{AgentID: "a1"})
	if err != nil || len(listed) != 1 || listed[0].Body != "" {
		t.Fatalf("ListMemory stripped body = %+v, %v", listed, err)
	}

	// Conflict error propagates from store on WriteMemoryDocument.
	store.parsed = contract.MemoryEntry{Title: "Updated", Description: "Desc", Body: "Body"}
	store.writeErr = contract.ErrMemoryConflict
	if _, err := mgr.WriteMemoryDocument(ctx, "a1", "reference/guide.md", "---", new(time.Now())); !errors.Is(err, contract.ErrMemoryConflict) {
		t.Fatalf("WriteMemoryDocument conflict = %v, want ErrMemoryConflict", err)
	}
	store.writeErr = nil

	// First-turn context freezes snapshot; subsequent changes arrive as reminder.
	instr, rem, commit := mgr.PrepareContext(ctx, "a1", "s1", true, false)
	if !strings.Contains(instr, "reference/guide.md") || rem != "" || commit == nil {
		t.Fatalf("first PrepareContext = rem=%q commit=%v", rem, commit != nil)
	}
	commit(ctx)

	if _, err := mgr.WriteMemory(ctx, contract.MemoryAccess{AgentID: "a1"}, &contract.MemoryWrite{
		Path: "feedback/rule", Title: "Rule", Description: "Always check", Body: "Details",
	}); err != nil {
		t.Fatal(err)
	}

	// Compaction returns instructions only: no reminder and does not advance told.
	compInstr, compRem, compCommit := mgr.PrepareContext(ctx, "a1", "s1", false, true)
	if !strings.Contains(compInstr, "reference/guide.md") || compRem != "" || compCommit != nil {
		t.Fatalf("compact PrepareContext = rem=%q commit=%v", compRem, compCommit != nil)
	}

	// Next normal turn still receives the reminder because compaction did not advance told.
	_, rem2, commit2 := mgr.PrepareContext(ctx, "a1", "s1", false, false)
	if !strings.Contains(rem2, "+ feedback/rule.md") || commit2 == nil {
		t.Fatalf("second PrepareContext reminder = %q", rem2)
	}
	commit2(ctx)
	_, rem3, _ := mgr.PrepareContext(ctx, "a1", "s1", false, false)
	if rem3 != "" {
		t.Fatalf("third PrepareContext after commit should be empty, got %q", rem3)
	}

	// Store read failure degrades to "(unavailable)" without failing the turn.
	store.listErr = errors.New("disk offline")
	fallbackInstr, fallbackRem, fallbackCommit := mgr.PrepareContext(ctx, "a1", "s1", true, false)
	if !strings.Contains(fallbackInstr, "(unavailable)") || fallbackRem != "" || fallbackCommit != nil {
		t.Fatalf("fallback PrepareContext = instr=%q rem=%q commit=%v", fallbackInstr, fallbackRem, fallbackCommit != nil)
	}
}
