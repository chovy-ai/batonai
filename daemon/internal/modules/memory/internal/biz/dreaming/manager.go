// Package dreaming orchestrates scheduled and manual consolidation of memory stores (§7.2).
package dreaming

import (
	"context"
	"fmt"
	"log/slog"
	"math"
	"regexp"
	"slices"
	"strings"
	"sync"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/modules/memory/contract"
	bizstore "github.com/chovy-ai/batonai/daemon/internal/modules/memory/internal/biz/store"
	"github.com/chovy-ai/batonai/daemon/internal/shared/clock"
	"github.com/chovy-ai/batonai/daemon/internal/shared/idgen"
)

const dreamingQueueKey = "memory-dreaming"

var markSessionPattern = regexp.MustCompile(`\bsession=([^\s|]+)`)

// ModelChoice identifies the resolved provider and model for a dreaming run (M22).
type ModelChoice struct {
	Provider        string
	Model           string
	ReasoningEffort string
}

// RunRequest supplies isolated execution parameters for one dreaming session (§7.2, §7.2.3).
type RunRequest struct {
	Ref          contract.StoreRef
	StoreDir     string
	ExportDir    string
	Choice       ModelChoice
	Instructions string
	Prompt       string
}

// ExportBundle holds the read-only temporary directory prepared for one dreaming run (§7.2.2).
type ExportBundle struct {
	Dir     string
	Cleanup func()
}

// Storage abstracts filesystem operations needed by dreaming.
type Storage interface {
	ListStores(ctx context.Context) ([]contract.StoreSummary, error)
	StoreDir(ref contract.StoreRef) (string, error)
	ListFiles(ctx context.Context, ref contract.StoreRef) (string, []contract.FileEntry, error)
	ReadFile(ctx context.Context, ref contract.StoreRef, relPath string) (contract.FileContent, error)
	ListAttachments(ctx context.Context, ref contract.StoreRef) ([]bizstore.AttachmentRecord, error)
	ReadUsage(ctx context.Context, ref contract.StoreRef) (bizstore.UsageData, error)
	ReadSettings(ctx context.Context) (contract.Settings, error)
	ReadDreamingHistory(ctx context.Context, ref contract.StoreRef) (contract.DreamingHistory, error)
	WriteDreamingHistory(ctx context.Context, ref contract.StoreRef, history contract.DreamingHistory) error
	PrepareExportDir(manifest string, usageReport string, transcripts map[string]string) (ExportBundle, error)
}

// TranscriptReader reads persisted turns for attached sessions (§7.2.2).
type TranscriptReader interface {
	ReadSessionTranscript(ctx context.Context, sessionID string, source string, after *time.Time, alwaysInclude bool) (ExportedSession, bool, error)
}

// Runner executes one isolated dreaming turn and resolves the configured/default strong model.
type Runner interface {
	ResolveModel(ctx context.Context, settings contract.Settings) (ModelChoice, error)
	Run(ctx context.Context, req *RunRequest) error
}

// Queue serializes dreaming runs globally so at most one store runs at a time (§7.2).
type Queue interface {
	Enqueue(key string, fn func(context.Context) error)
}

// Manager coordinates daily eligibility checks, queueing, transcript export, and dreaming execution.
type Manager struct {
	storage     Storage
	transcripts TranscriptReader
	runner      Runner
	queue       Queue
	clock       clock.Clock
	ids         idgen.Generator
	logger      *slog.Logger

	mu      sync.Mutex
	pending map[contract.StoreRef]bool
}

// New constructs a dreaming Manager.
func New(
	storage Storage,
	transcripts TranscriptReader,
	runner Runner,
	queue Queue,
	clk clock.Clock,
	ids idgen.Generator,
	logger *slog.Logger,
) *Manager {
	if logger == nil {
		logger = slog.Default()
	}
	return &Manager{
		storage:     storage,
		transcripts: transcripts,
		runner:      runner,
		queue:       queue,
		clock:       clk,
		ids:         ids,
		logger:      logger.With("module", "memory.dreaming"),
		pending:     make(map[contract.StoreRef]bool),
	}
}

// ScheduleHour returns the configured local hour (0-23) for the daily dreaming check.
func (m *Manager) ScheduleHour(ctx context.Context) int {
	settings, err := m.storage.ReadSettings(ctx)
	if err != nil {
		return contract.DefaultDreamingHour
	}
	if settings.DreamingHour < 0 || settings.DreamingHour > 23 {
		return contract.DefaultDreamingHour
	}
	return int(settings.DreamingHour)
}

// CheckAll inspects every local memory store and enqueues dreaming for those with pending inputs (§7.2, M21).
func (m *Manager) CheckAll(ctx context.Context) {
	if _, err := m.enqueueEligible(ctx, false); err != nil {
		m.logger.WarnContext(ctx, "scheduled dreaming check failed", "error", err)
	}
}

// Enqueue implements store.DreamingTrigger for manual RPC triggers (either one store or all eligible stores).
func (m *Manager) Enqueue(ctx context.Context, ref *contract.StoreRef) (int32, error) {
	if ref != nil {
		if !m.markPending(*ref) {
			return 0, nil
		}
		target := *ref
		m.queue.Enqueue(dreamingQueueKey, func(jobCtx context.Context) error {
			defer m.clearPending(target)
			return m.RunStore(jobCtx, target, true)
		})
		return 1, nil
	}
	return m.enqueueEligible(ctx, true)
}

// IsRunning reports whether dreaming is currently queued or running for ref.
func (m *Manager) IsRunning(ref contract.StoreRef) bool {
	m.mu.Lock()
	defer m.mu.Unlock()
	return m.pending[ref]
}

// RunStore executes one dreaming pass synchronously for ref and records the outcome in .memory/dreaming.json.
func (m *Manager) RunStore(ctx context.Context, ref contract.StoreRef, includeTodayMarks bool) error {
	storeDir, err := m.storage.StoreDir(ref)
	if err != nil {
		return fmt.Errorf("resolve store dir for dreaming: %w", err)
	}
	_, files, err := m.storage.ListFiles(ctx, ref)
	if err != nil {
		return fmt.Errorf("list files for dreaming: %w", err)
	}
	now := m.clock.Now()
	notes, marks := pendingInputs(files, now.Format("2006-01-02"), includeTodayMarks)
	if len(notes) == 0 && len(marks) == 0 {
		return nil
	}

	history := m.loadHistory(ctx, ref)
	startedAt := now.UTC()
	run := contract.DreamingRun{
		ID:             m.newID(),
		StartedAt:      startedAt,
		Status:         contract.DreamingStatusFailed,
		NotesProcessed: clampInt32(len(notes)),
		MarksProcessed: clampInt32(len(marks)),
	}

	choice, err := m.resolveDreamingModel(ctx)
	if err != nil {
		return m.recordRun(ctx, ref, &history, &run, err)
	}
	run.Provider = choice.Provider
	run.Model = choice.Model

	bundle, promptIn, exportedCount, err := m.prepareExport(ctx, ref, storeDir, files, notes, marks, history.LastCutoffAt, now)
	run.SessionsExported = clampInt32(exportedCount)
	if err != nil {
		return m.recordRun(ctx, ref, &history, &run, err)
	}
	if bundle.Cleanup != nil {
		defer bundle.Cleanup()
	}

	req := &RunRequest{
		Ref:          ref,
		StoreDir:     storeDir,
		ExportDir:    bundle.Dir,
		Choice:       choice,
		Instructions: RenderDreamingInstructions(&promptIn),
		Prompt:       RenderDreamingPrompt(&promptIn),
	}
	if err := m.runner.Run(ctx, req); err != nil {
		return m.recordRun(ctx, ref, &history, &run, fmt.Errorf("execute dreaming session: %w", err))
	}
	return m.recordRun(ctx, ref, &history, &run, nil)
}

func (m *Manager) enqueueEligible(ctx context.Context, includeTodayMarks bool) (int32, error) {
	stores, err := m.storage.ListStores(ctx)
	if err != nil {
		return 0, fmt.Errorf("list stores for dreaming check: %w", err)
	}
	today := m.clock.Now().Format("2006-01-02")
	var queued int32
	for _, st := range stores {
		ref := contract.StoreRef{OwnerKind: st.OwnerKind, OwnerID: st.OwnerID}
		_, files, err := m.storage.ListFiles(ctx, ref)
		if err != nil {
			m.logger.WarnContext(ctx, "list files for dreaming eligibility", "owner_kind", ref.OwnerKind, "owner_id", ref.OwnerID, "error", err)
			continue
		}
		notes, marks := pendingInputs(files, today, includeTodayMarks)
		if len(notes) == 0 && len(marks) == 0 {
			continue
		}
		if !m.markPending(ref) {
			continue
		}
		target := ref
		incToday := includeTodayMarks
		m.queue.Enqueue(dreamingQueueKey, func(jobCtx context.Context) error {
			defer m.clearPending(target)
			return m.RunStore(jobCtx, target, incToday)
		})
		queued++
	}
	return queued, nil
}

func (m *Manager) loadHistory(ctx context.Context, ref contract.StoreRef) contract.DreamingHistory {
	history, err := m.storage.ReadDreamingHistory(ctx, ref)
	if err != nil {
		m.logger.WarnContext(ctx, "read dreaming history; starting fresh", "owner_kind", ref.OwnerKind, "owner_id", ref.OwnerID, "error", err)
		return contract.DreamingHistory{}
	}
	return history
}

func (m *Manager) resolveDreamingModel(ctx context.Context) (ModelChoice, error) {
	settings, err := m.storage.ReadSettings(ctx)
	if err != nil {
		return ModelChoice{}, fmt.Errorf("read dreaming settings: %w", err)
	}
	choice, err := m.runner.ResolveModel(ctx, settings)
	if err != nil {
		return ModelChoice{}, fmt.Errorf("resolve dreaming model: %w", err)
	}
	return choice, nil
}

func (m *Manager) prepareExport(
	ctx context.Context,
	ref contract.StoreRef,
	storeDir string,
	files []contract.FileEntry,
	notes, marks []string,
	lastCutoff *time.Time,
	now time.Time,
) (ExportBundle, PromptInput, int, error) {
	markedSessions := m.collectMarkedSessionIDs(ctx, ref, marks)
	exported, transcriptTexts := m.exportSessions(ctx, ref, lastCutoff, markedSessions)
	manifest := FormatManifest(exported)
	usageData, err := m.storage.ReadUsage(ctx, ref)
	if err != nil {
		usageData = bizstore.UsageData{Files: map[string]bizstore.UsageEntry{}}
	}
	usageReport := FormatUsageReport(files, usageData, now.UTC())
	bundle, err := m.storage.PrepareExportDir(manifest, usageReport, transcriptTexts)
	if err != nil {
		return ExportBundle{}, PromptInput{}, len(exported), fmt.Errorf("prepare dreaming export directory: %w", err)
	}
	promptIn := PromptInput{
		Ref:             ref,
		StoreDir:        storeDir,
		ExportDir:       bundle.Dir,
		PendingNotes:    notes,
		PendingMarks:    marks,
		ExportedCount:   len(exported),
		ManifestSummary: manifest,
		Now:             now,
	}
	return bundle, promptIn, len(exported), nil
}

func (m *Manager) recordRun(
	ctx context.Context,
	ref contract.StoreRef,
	history *contract.DreamingHistory,
	run *contract.DreamingRun,
	runErr error,
) error {
	ended := m.clock.Now().UTC()
	run.EndedAt = &ended
	if runErr == nil {
		run.Status = contract.DreamingStatusCompleted
		cutoff := run.StartedAt
		history.LastCutoffAt = &cutoff
	} else {
		run.Status = contract.DreamingStatusFailed
		run.Error = runErr.Error()
	}
	history.Runs = append(history.Runs, *run)
	const maxHistoryRuns = 50
	if len(history.Runs) > maxHistoryRuns {
		history.Runs = history.Runs[len(history.Runs)-maxHistoryRuns:]
	}
	if writeErr := m.storage.WriteDreamingHistory(ctx, ref, *history); writeErr != nil {
		m.logger.WarnContext(ctx, "write dreaming history", "owner_kind", ref.OwnerKind, "owner_id", ref.OwnerID, "error", writeErr)
	}
	return runErr
}

func clampInt32(n int) int32 {
	if n <= 0 {
		return 0
	}
	if n > math.MaxInt32 {
		return math.MaxInt32
	}
	return int32(n)
}

func (m *Manager) collectMarkedSessionIDs(ctx context.Context, ref contract.StoreRef, markPaths []string) map[string]bool {
	out := make(map[string]bool)
	for _, p := range markPaths {
		file, err := m.storage.ReadFile(ctx, ref, p)
		if err != nil || file.Binary {
			continue
		}
		for _, match := range markSessionPattern.FindAllStringSubmatch(file.Content, -1) {
			if len(match) == 2 && match[1] != "" {
				out[match[1]] = true
			}
		}
	}
	return out
}

func (m *Manager) exportSessions(
	ctx context.Context,
	ref contract.StoreRef,
	cutoff *time.Time,
	markedSessions map[string]bool,
) ([]ExportedSession, map[string]string) {
	if m.transcripts == nil {
		return nil, nil
	}
	attachments, err := m.storage.ListAttachments(ctx, ref)
	if err != nil {
		m.logger.WarnContext(ctx, "list memory attachments for dreaming", "owner_kind", ref.OwnerKind, "owner_id", ref.OwnerID, "error", err)
	}
	sourceByID := make(map[string]string, len(attachments))
	sessionIDs := make([]string, 0, len(attachments)+len(markedSessions))
	seen := make(map[string]bool)
	for _, att := range attachments {
		if att.SessionID == "" || seen[att.SessionID] {
			continue
		}
		seen[att.SessionID] = true
		sourceByID[att.SessionID] = att.Source
		sessionIDs = append(sessionIDs, att.SessionID)
	}
	for id := range markedSessions {
		if !seen[id] {
			seen[id] = true
			sessionIDs = append(sessionIDs, id)
		}
	}
	slices.Sort(sessionIDs)

	var exported []ExportedSession
	texts := make(map[string]string)
	for _, id := range sessionIDs {
		sess, ok, err := m.transcripts.ReadSessionTranscript(ctx, id, sourceByID[id], cutoff, markedSessions[id])
		if err != nil {
			m.logger.DebugContext(ctx, "skip session transcript export", "session_id", id, "error", err)
			continue
		}
		if !ok || len(sess.Turns) == 0 {
			continue
		}
		exported = append(exported, sess)
		texts[id] = FormatSessionTranscript(&sess)
	}
	return exported, texts
}

func pendingInputs(files []contract.FileEntry, today string, includeTodayMarks bool) (notes, marks []string) {
	for _, f := range files {
		if strings.HasPrefix(f.Path, "notes/") {
			notes = append(notes, f.Path)
			continue
		}
		if rest, ok := strings.CutPrefix(f.Path, "marks/"); ok && strings.HasSuffix(rest, ".md") {
			date := strings.TrimSuffix(rest, ".md")
			if includeTodayMarks || date < today {
				marks = append(marks, f.Path)
			}
		}
	}
	slices.Sort(notes)
	slices.Sort(marks)
	return notes, marks
}

func (m *Manager) markPending(ref contract.StoreRef) bool {
	m.mu.Lock()
	defer m.mu.Unlock()
	if m.pending[ref] {
		return false
	}
	m.pending[ref] = true
	return true
}

func (m *Manager) clearPending(ref contract.StoreRef) {
	m.mu.Lock()
	defer m.mu.Unlock()
	delete(m.pending, ref)
}

func (m *Manager) newID() string {
	if m.ids != nil {
		if id, err := m.ids.New(); err == nil {
			return id.String()
		}
	}
	return fmt.Sprintf("dream-%d", m.clock.Now().UnixNano())
}
