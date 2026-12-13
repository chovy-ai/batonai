package dreaming

import (
	"context"
	"errors"
	"log/slog"
	"strings"
	"testing"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/modules/memory/contract"
	bizstore "github.com/chovy-ai/batonai/daemon/internal/modules/memory/internal/biz/store"
	"github.com/chovy-ai/batonai/daemon/internal/shared/clock"
	"github.com/chovy-ai/batonai/daemon/internal/shared/idgen"
)

type fixedClock struct{ now time.Time }

func (c fixedClock) Now() time.Time                              { return c.now }
func (c fixedClock) NewTimer(time.Duration) clock.Timer          { return nil }
func (c fixedClock) AfterFunc(time.Duration, func()) clock.Timer { return nil }

type fakeStorage struct {
	stores      []contract.StoreSummary
	files       map[contract.StoreRef][]contract.FileEntry
	contents    map[contract.StoreRef]map[string]string
	attachments map[contract.StoreRef][]bizstore.AttachmentRecord
	usage       map[contract.StoreRef]bizstore.UsageData
	history     map[contract.StoreRef]contract.DreamingHistory
	settings    contract.Settings
	lastExport  map[string]string
	lastUsage   string
	lastManif   string
}

func (f *fakeStorage) ListStores(context.Context) ([]contract.StoreSummary, error) {
	return f.stores, nil
}

func (f *fakeStorage) StoreDir(ref contract.StoreRef) (string, error) {
	return "/data/" + string(ref.OwnerKind) + "/" + ref.OwnerID + "/memory", nil
}

func (f *fakeStorage) ListFiles(_ context.Context, ref contract.StoreRef) (string, []contract.FileEntry, error) {
	dir, err := f.StoreDir(ref)
	if err != nil {
		return "", nil, err
	}
	return dir, f.files[ref], nil
}

func (f *fakeStorage) ReadFile(_ context.Context, ref contract.StoreRef, relPath string) (contract.FileContent, error) {
	c, ok := f.contents[ref][relPath]
	if !ok {
		return contract.FileContent{}, contract.ErrFileNotFound
	}
	return contract.FileContent{Path: relPath, Content: c, Size: int64(len(c))}, nil
}

func (f *fakeStorage) ListAttachments(_ context.Context, ref contract.StoreRef) ([]bizstore.AttachmentRecord, error) {
	return f.attachments[ref], nil
}

func (f *fakeStorage) ReadUsage(_ context.Context, ref contract.StoreRef) (bizstore.UsageData, error) {
	return f.usage[ref], nil
}

func (f *fakeStorage) ReadSettings(context.Context) (contract.Settings, error) {
	return f.settings, nil
}

func (f *fakeStorage) ReadDreamingHistory(_ context.Context, ref contract.StoreRef) (contract.DreamingHistory, error) {
	return f.history[ref], nil
}

func (f *fakeStorage) WriteDreamingHistory(_ context.Context, ref contract.StoreRef, h contract.DreamingHistory) error {
	f.history[ref] = h
	return nil
}

func (f *fakeStorage) PrepareExportDir(manifest, usageReport string, transcripts map[string]string) (ExportBundle, error) {
	f.lastManif = manifest
	f.lastUsage = usageReport
	f.lastExport = transcripts
	return ExportBundle{Dir: "/tmp/dream-export", Cleanup: func() {}}, nil
}

type fakeTranscripts struct {
	sessions map[string]ExportedSession
}

func (t *fakeTranscripts) ReadSessionTranscript(_ context.Context, sessionID, source string, _ *time.Time, _ bool) (ExportedSession, bool, error) {
	s, ok := t.sessions[sessionID]
	if !ok {
		return ExportedSession{}, false, nil
	}
	s.Source = source
	return s, true, nil
}

type fakeRunner struct {
	fail error
	reqs []RunRequest
}

func (r *fakeRunner) ResolveModel(context.Context, contract.Settings) (ModelChoice, error) {
	return ModelChoice{Provider: "claude", Model: "claude-opus-4-6"}, nil
}

func (r *fakeRunner) Run(_ context.Context, req *RunRequest) error {
	r.reqs = append(r.reqs, *req)
	return r.fail
}

type syncQueue struct {
	ctx context.Context
	t   *testing.T
}

func (q syncQueue) Enqueue(_ string, fn func(context.Context) error) {
	if err := fn(q.ctx); err != nil {
		q.t.Errorf("queued dreaming job error: %v", err)
	}
}

func TestRedactSecrets(t *testing.T) {
	t.Parallel()
	input := "Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9 API_KEY=supersecretvalue123 sk-ant-1234567890abcdef1234 ghp_1234567890abcdefghij"
	out := RedactSecrets(input)
	for _, secret := range []string{"eyJhbGci", "supersecretvalue123", "sk-ant-1234567890", "ghp_1234567890"} {
		if strings.Contains(out, secret) {
			t.Fatalf("secret %q leaked in %q", secret, out)
		}
	}
	if !strings.Contains(out, redactedPlaceholder) {
		t.Fatalf("expected %s in %q", redactedPlaceholder, out)
	}
}

func TestCheckAllSkipsTodayOnlyMarksAndRunsEligible(t *testing.T) {
	t.Parallel()
	ctx := t.Context()
	ref1 := contract.StoreRef{OwnerKind: contract.OwnerUser, OwnerID: contract.LocalUserID}
	ref2 := contract.StoreRef{OwnerKind: contract.OwnerAgent, OwnerID: "agent-1"}
	now := time.Date(2026, 12, 12, 3, 0, 0, 0, time.UTC)

	st := &fakeStorage{
		stores: []contract.StoreSummary{
			{OwnerKind: ref1.OwnerKind, OwnerID: ref1.OwnerID},
			{OwnerKind: ref2.OwnerKind, OwnerID: ref2.OwnerID},
		},
		files: map[contract.StoreRef][]contract.FileEntry{
			// Only today's mark -> must be skipped in daily CheckAll (M24).
			ref1: {{Path: "marks/2026-12-12.md", UpdatedAt: now}},
			// Has a note and yesterday's mark -> eligible!
			ref2: {
				{Path: "MEMORY.md", UpdatedAt: now.Add(-48 * time.Hour)},
				{Path: "notes/feedback.md", UpdatedAt: now},
				{Path: "marks/2026-12-11.md", UpdatedAt: now.Add(-24 * time.Hour)},
			},
		},
		contents: map[contract.StoreRef]map[string]string{
			ref2: {
				"marks/2026-12-11.md": "- [2026-12-11T10:00:00Z] session=sess-42 turn=3 | kept edits short\n",
			},
		},
		attachments: map[contract.StoreRef][]bizstore.AttachmentRecord{},
		usage:       map[contract.StoreRef]bizstore.UsageData{},
		history:     map[contract.StoreRef]contract.DreamingHistory{},
	}
	tr := &fakeTranscripts{
		sessions: map[string]ExportedSession{
			"sess-42": {
				SessionID:        "sess-42",
				FirstTurnAt:      now.Add(-20 * time.Hour),
				LastTurnAt:       now.Add(-19 * time.Hour),
				TurnCount:        1,
				FirstUserMessage: "Please use token=mysecret12345",
				Turns: []TranscriptTurn{{
					Index:     3,
					StartedAt: now.Add(-20 * time.Hour),
					UserText:  "Please keep answers brief",
					Assistant: []string{"Understood."},
					Tools:     []TranscriptTool{{Name: "Read", Input: `{"path":"a.go"}`, Output: "API_KEY=topsecret999"}},
				}},
			},
		},
	}
	runner := &fakeRunner{}
	mgr := New(st, tr, runner, syncQueue{ctx: ctx, t: t}, fixedClock{now: now}, idgen.UUIDv7{}, slog.New(slog.DiscardHandler))

	mgr.CheckAll(ctx)

	if len(runner.reqs) != 1 || runner.reqs[0].Ref != ref2 {
		t.Fatalf("expected dreaming only for ref2, got %+v", runner.reqs)
	}
	if !strings.Contains(st.lastExport["sess-42"], "<user_message>") || strings.Contains(st.lastExport["sess-42"], "topsecret999") {
		t.Fatalf("unexpected exported transcript:\n%s", st.lastExport["sess-42"])
	}
	hist := st.history[ref2]
	if hist.LastCutoffAt == nil || len(hist.Runs) != 1 || hist.Runs[0].Status != contract.DreamingStatusCompleted {
		t.Fatalf("unexpected dreaming history: %+v", hist)
	}

	// Failure preserves LastCutoffAt and records failed status.
	runner.fail = errors.New("provider timeout")
	if err := mgr.RunStore(ctx, ref2, false); err == nil {
		t.Fatal("expected RunStore error")
	}
	hist2 := st.history[ref2]
	if len(hist2.Runs) != 2 || hist2.Runs[1].Status != contract.DreamingStatusFailed {
		t.Fatalf("expected failed run recorded: %+v", hist2)
	}
}
