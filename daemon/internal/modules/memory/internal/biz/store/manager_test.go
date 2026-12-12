package store

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"log/slog"
	"strings"
	"testing"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/modules/memory/contract"
	"github.com/chovy-ai/batonai/daemon/internal/shared/clock"
)

type fixedClock struct{ now time.Time }

func (c fixedClock) Now() time.Time                              { return c.now }
func (c fixedClock) NewTimer(time.Duration) clock.Timer          { return nil }
func (c fixedClock) AfterFunc(time.Duration, func()) clock.Timer { return nil }

type memStorage struct {
	files       map[contract.StoreRef]map[string]string
	states      map[string]SessionState
	attachments map[contract.StoreRef][]AttachmentRecord
	marks       map[contract.StoreRef]map[string][]string
	usage       map[contract.StoreRef]map[string]int64
	settings    contract.Settings
}

func newMemStorage() *memStorage {
	return &memStorage{
		files:       make(map[contract.StoreRef]map[string]string),
		states:      make(map[string]SessionState),
		attachments: make(map[contract.StoreRef][]AttachmentRecord),
		marks:       make(map[contract.StoreRef]map[string][]string),
		usage:       make(map[contract.StoreRef]map[string]int64),
		settings:    contract.Settings{DreamingHour: contract.DefaultDreamingHour},
	}
}

func (s *memStorage) StoreDir(ref contract.StoreRef) (string, error) {
	return "/data/" + string(ref.OwnerKind) + "/" + ref.OwnerID + "/memory", nil
}

func (s *memStorage) EnsureStore(_ context.Context, ref contract.StoreRef) (string, error) {
	if _, ok := s.files[ref]; !ok {
		s.files[ref] = make(map[string]string)
	}
	return s.StoreDir(ref)
}

func (s *memStorage) ScanStore(_ context.Context, ref contract.StoreRef) (Snapshot, error) {
	dir, err := s.StoreDir(ref)
	if err != nil {
		return Snapshot{}, err
	}
	snap := Snapshot{
		Mount:  MountedStore{OwnerKind: ref.OwnerKind, OwnerID: ref.OwnerID, Dir: dir},
		Notes:  make(map[string]string),
		Hashes: make(map[string]string),
	}
	for p, content := range s.files[ref] {
		if strings.HasPrefix(p, "marks/") {
			continue
		}
		sum := sha256.Sum256([]byte(content))
		snap.Hashes[p] = hex.EncodeToString(sum[:])
		snap.FileCount++
		snap.TotalBytes += int64(len(content))
		if p == "MEMORY.md" {
			snap.EntryExists = true
			snap.EntryContent = content
		}
		if strings.HasPrefix(p, "notes/") {
			snap.Notes[p] = content
		}
	}
	return snap, nil
}

func (s *memStorage) ListStores(context.Context) ([]contract.StoreSummary, error) { return nil, nil }

func (s *memStorage) ListFiles(context.Context, contract.StoreRef) (string, []contract.FileEntry, error) {
	return "", nil, nil
}

func (s *memStorage) ReadFile(context.Context, contract.StoreRef, string) (contract.FileContent, error) {
	return contract.FileContent{}, contract.ErrFileNotFound
}

func (s *memStorage) AppendMark(_ context.Context, ref contract.StoreRef, date, line string) (string, error) {
	rel := "marks/" + date + ".md"
	if s.marks[ref] == nil {
		s.marks[ref] = make(map[string][]string)
	}
	s.marks[ref][rel] = append(s.marks[ref][rel], line)
	return rel, nil
}

func (s *memStorage) WriteAttachment(_ context.Context, ref contract.StoreRef, rec AttachmentRecord) error {
	s.attachments[ref] = append(s.attachments[ref], rec)
	return nil
}

func (s *memStorage) ReadSessionState(_ context.Context, sessionID string) (SessionState, bool, error) {
	st, ok := s.states[sessionID]
	return st, ok, nil
}

func (s *memStorage) WriteSessionState(_ context.Context, state *SessionState) error {
	s.states[state.SessionID] = *state
	return nil
}

func (s *memStorage) DeleteSessionState(_ context.Context, sessionID string) error {
	delete(s.states, sessionID)
	return nil
}

func (s *memStorage) RecordUsage(_ context.Context, ref contract.StoreRef, relPaths []string, _ time.Time) error {
	if s.usage[ref] == nil {
		s.usage[ref] = make(map[string]int64)
	}
	for _, p := range relPaths {
		s.usage[ref][p]++
	}
	return nil
}

func (s *memStorage) ReadSettings(context.Context) (contract.Settings, error) { return s.settings, nil }

func (s *memStorage) WriteSettings(_ context.Context, cfg contract.Settings) error {
	s.settings = cfg
	return nil
}

func (s *memStorage) ReadDreamingHistory(context.Context, contract.StoreRef) (contract.DreamingHistory, error) {
	return contract.DreamingHistory{}, nil
}

type fakeRemotes struct{ remotes []Remote }

func (f fakeRemotes) Remotes(context.Context, string) ([]Remote, error) { return f.remotes, nil }

type fakeTurns struct{ idx int64 }

func (f fakeTurns) CurrentTurnIndex(context.Context, string) int64 { return f.idx }

func TestNormalizeGitHubRemoteURL(t *testing.T) {
	t.Parallel()
	cases := map[string]string{
		"git@github.com:Chovy-AI/BatonAI.git":          "github.com/chovy-ai/batonai",
		"https://github.com/Chovy-AI/BatonAI.git":      "github.com/chovy-ai/batonai",
		"https://github.com/chovy-ai/batonai":          "github.com/chovy-ai/batonai",
		"ssh://git@github.com/Chovy-AI/BatonAI.git":    "github.com/chovy-ai/batonai",
		"https://gitlab.com/chovy-ai/batonai.git":      "",
		"git@bitbucket.org:chovy-ai/batonai.git":       "",
		"https://github.com/chovy-ai/batonai/sub/path": "",
	}
	for raw, want := range cases {
		if got := NormalizeGitHubRemoteURL(raw); got != want {
			t.Errorf("NormalizeGitHubRemoteURL(%q) = %q, want %q", raw, got, want)
		}
	}

	got := ResolveGitHubRepoOwner([]Remote{
		{Name: "origin", URL: "https://gitlab.com/foo/bar.git"},
		{Name: "upstream", URL: "git@github.com:Org/Repo.git"},
	})
	if got != "github.com/org/repo" {
		t.Fatalf("ResolveGitHubRepoOwner fallback = %q, want github.com/org/repo", got)
	}
}

func TestPrepareTurnFreezesInstructionsAndEmitsReminder(t *testing.T) {
	t.Parallel()
	ctx := t.Context()
	st, mgr, userRef, repoRef := newTestStoreManager()

	out1, err := mgr.PrepareTurn(ctx, &contract.PrepareTurnInput{
		SessionID: "sess-1",
		Source:    "agent_chat",
		Cwd:       "/repo",
		Mounts: []contract.MountRequest{
			{OwnerKind: contract.OwnerUser},
			{OwnerKind: contract.OwnerRepository},
		},
		FirstTurn: true,
	})
	if err != nil {
		t.Fatalf("PrepareTurn 1: %v", err)
	}
	if !out1.Attached || len(out1.WritableDirs) != 2 {
		t.Fatalf("expected 2 attached dirs, got %+v", out1)
	}
	if !strings.Contains(out1.Instructions, "Always run make check.") || strings.Contains(out1.Instructions, "should never be injected") {
		t.Fatalf("unexpected frozen instructions:\n%s", out1.Instructions)
	}
	if out1.Reminder != "" {
		t.Fatalf("first turn should have no reminder, got %q", out1.Reminder)
	}
	out1.Commit(ctx)

	out2, err := mgr.PrepareTurn(ctx, &contract.PrepareTurnInput{SessionID: "sess-1", FirstTurn: false})
	if err != nil || out2.Reminder != "" || out2.Instructions != out1.Instructions {
		t.Fatalf("unexpected unchanged turn 2: err=%v reminder=%q", err, out2.Reminder)
	}

	st.files[userRef]["notes/lang.md"] = "以后回答都用中文\n"
	st.files[repoRef]["MEMORY.md"] = "Use Go 1.24 + biome.\n"
	st.files[repoRef]["conventions/forms.md"] = "Use controlled inputs.\n"
	st.files[repoRef]["marks/2026-12-12.md"] = "another mark"

	out3, err := mgr.PrepareTurn(ctx, &contract.PrepareTurnInput{SessionID: "sess-1", FirstTurn: false})
	if err != nil {
		t.Fatalf("PrepareTurn 3: %v", err)
	}
	if out3.Instructions != out1.Instructions {
		t.Fatalf("frozen instructions must stay identical for prompt cache")
	}
	for _, want := range []string{"以后回答都用中文", "~ MEMORY.md", "+ conventions/forms.md", "MEMORY.md changed; read it again"} {
		if !strings.Contains(out3.Reminder, want) {
			t.Fatalf("expected %q in reminder:\n%s", want, out3.Reminder)
		}
	}
	if strings.Contains(out3.Reminder, "marks/") {
		t.Fatalf("marks/ must not trigger reminder:\n%s", out3.Reminder)
	}
	out3.Commit(ctx)
}

func TestMarkAndUsageTracking(t *testing.T) {
	t.Parallel()
	ctx := t.Context()
	st, mgr, _, repoRef := newTestStoreManager()

	out, err := mgr.PrepareTurn(ctx, &contract.PrepareTurnInput{
		SessionID: "sess-1",
		Source:    "agent_chat",
		Cwd:       "/repo",
		Mounts: []contract.MountRequest{
			{OwnerKind: contract.OwnerUser},
			{OwnerKind: contract.OwnerRepository},
		},
		FirstTurn: true,
	})
	if err != nil {
		t.Fatalf("PrepareTurn: %v", err)
	}
	out.Commit(ctx)

	markRes, err := mgr.Mark(ctx, "sess-1", contract.OwnerUser, "User shortened two long replies")
	if err != nil {
		t.Fatalf("Mark: %v", err)
	}
	if markRes.Path != "marks/2026-12-12.md" || !strings.Contains(markRes.Line, "session=sess-1 turn=2") {
		t.Fatalf("unexpected mark result: %+v", markRes)
	}
	if _, err := mgr.Mark(ctx, "sess-1", contract.OwnerAgent, "something"); !errors.Is(err, contract.ErrSessionNotAttached) {
		t.Fatalf("expected ErrSessionNotAttached, got %v", err)
	}

	mgr.RecordReadPaths(ctx, "sess-1", []string{
		"/data/repository/github.com/chovy-ai/batonai/memory/conventions/forms.md",
		"/data/repository/github.com/chovy-ai/batonai/memory/marks/2026-12-12.md",
		"/other/file.go",
	})
	if st.usage[repoRef]["conventions/forms.md"] != 1 || st.usage[repoRef]["marks/2026-12-12.md"] != 0 {
		t.Fatalf("unexpected usage counts: %+v", st.usage[repoRef])
	}
}

func newTestStoreManager() (*memStorage, *Manager, contract.StoreRef, contract.StoreRef) {
	st := newMemStorage()
	userRef := contract.StoreRef{OwnerKind: contract.OwnerUser, OwnerID: contract.LocalUserID}
	repoRef := contract.StoreRef{OwnerKind: contract.OwnerRepository, OwnerID: "github.com/chovy-ai/batonai"}
	st.files[userRef] = map[string]string{"MEMORY.md": "Prefer concise answers.\n"}
	st.files[repoRef] = map[string]string{
		"MEMORY.md":           "Use Go 1.24.\n",
		"notes/initial.md":    "Always run make check.\n",
		"marks/2026-12-12.md": "should never be injected",
	}
	clk := fixedClock{now: time.Date(2026, 12, 12, 10, 0, 0, 0, time.UTC)}
	mgr := New(st, fakeRemotes{remotes: []Remote{{Name: "origin", URL: "git@github.com:chovy-ai/batonai.git"}}}, fakeTurns{idx: 2}, clk, slog.New(slog.DiscardHandler))
	return st, mgr, userRef, repoRef
}
