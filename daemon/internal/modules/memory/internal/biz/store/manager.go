// Package store implements memory store attachment, prompt injection, diff reminders,
// memory_mark recording, usage tracking, and read-only browsing.
package store

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"path"
	"slices"
	"strings"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/modules/memory/contract"
	"github.com/chovy-ai/batonai/daemon/internal/shared/clock"
	"github.com/chovy-ai/batonai/shared/errs"
)

// SessionState is persisted per runtime session in <data>/sessions/<session_id>/memory_state.json (§4.2).
type SessionState struct {
	SessionID          string                                   `json:"session_id"`
	Source             string                                   `json:"source"`
	Cwd                string                                   `json:"cwd,omitempty"`
	Mounts             []MountedStore                           `json:"mounts"`
	FrozenInstructions string                                   `json:"frozen_instructions"`
	Seen               map[contract.OwnerKind]map[string]string `json:"seen"`
}

// AttachmentRecord is written to <owner>/.memory/sessions/<session_id>.json (§4.2, §5.2).
type AttachmentRecord struct {
	SessionID  string    `json:"session_id"`
	Source     string    `json:"source"`
	Cwd        string    `json:"cwd,omitempty"`
	AttachedAt time.Time `json:"attached_at"`
}

// UsageEntry tracks how often and when a memory file was read by sessions (§7.4).
type UsageEntry struct {
	Count      int64     `json:"count"`
	LastUsedAt time.Time `json:"last_used_at"`
}

// UsageData is stored in <owner>/.memory/usage.json (§4.2, §7.4).
type UsageData struct {
	Files map[string]UsageEntry `json:"files"`
}

// Storage abstracts all local filesystem persistence for memory stores, platform data, and settings.
type Storage interface {
	StoreDir(ref contract.StoreRef) (string, error)
	EnsureStore(ctx context.Context, ref contract.StoreRef) (string, error)
	ScanStore(ctx context.Context, ref contract.StoreRef) (Snapshot, error)
	ListStores(ctx context.Context) ([]contract.StoreSummary, error)
	ListFiles(ctx context.Context, ref contract.StoreRef) (string, []contract.FileEntry, error)
	ReadFile(ctx context.Context, ref contract.StoreRef, relPath string) (contract.FileContent, error)
	AppendMark(ctx context.Context, ref contract.StoreRef, date string, line string) (string, error)
	WriteAttachment(ctx context.Context, ref contract.StoreRef, rec AttachmentRecord) error
	ReadSessionState(ctx context.Context, sessionID string) (SessionState, bool, error)
	WriteSessionState(ctx context.Context, state *SessionState) error
	DeleteSessionState(ctx context.Context, sessionID string) error
	RecordUsage(ctx context.Context, ref contract.StoreRef, relPaths []string, at time.Time) error
	ReadSettings(ctx context.Context) (contract.Settings, error)
	WriteSettings(ctx context.Context, settings contract.Settings) error
	ReadDreamingHistory(ctx context.Context, ref contract.StoreRef) (contract.DreamingHistory, error)
}

// RemoteResolver discovers configured Git remotes for a local working directory.
type RemoteResolver interface {
	Remotes(ctx context.Context, cwd string) ([]Remote, error)
}

// TurnLookup resolves the current turn index of a runtime session for memory_mark lines.
type TurnLookup interface {
	CurrentTurnIndex(ctx context.Context, sessionID string) int64
}

// DreamingTrigger schedules background dreaming runs from the UI or RPC layer.
type DreamingTrigger interface {
	Enqueue(ctx context.Context, ref *contract.StoreRef) (int32, error)
	IsRunning(ref contract.StoreRef) bool
}

// Manager implements contract.SessionService, contract.ToolService, and contract.BrowseService.
type Manager struct {
	storage  Storage
	remotes  RemoteResolver
	turns    TurnLookup
	dreaming DreamingTrigger
	clock    clock.Clock
	logger   *slog.Logger
}

var (
	_ contract.SessionService = (*Manager)(nil)
	_ contract.ToolService    = (*Manager)(nil)
	_ contract.BrowseService  = (*Manager)(nil)
)

// New constructs a memory Manager.
func New(storage Storage, remotes RemoteResolver, turns TurnLookup, clk clock.Clock, logger *slog.Logger) *Manager {
	if logger == nil {
		logger = slog.Default()
	}
	return &Manager{
		storage: storage,
		remotes: remotes,
		turns:   turns,
		clock:   clk,
		logger:  logger.With("module", "memory"),
	}
}

// SetDreamingTrigger wires the dreaming manager after both subdomains are constructed.
func (m *Manager) SetDreamingTrigger(trigger DreamingTrigger) {
	m.dreaming = trigger
}

// PrepareTurn resolves mounted stores on turn 1 (freezing instructions and seen hashes) and
// computes incremental <system-reminder> diffs on subsequent turns (§6.1–§6.3).
func (m *Manager) PrepareTurn(ctx context.Context, in *contract.PrepareTurnInput) (contract.PrepareTurnOutput, error) {
	if in == nil || in.SessionID == "" {
		return contract.PrepareTurnOutput{}, errs.ErrInvalidArgument
	}
	if !in.FirstTurn {
		state, found, err := m.storage.ReadSessionState(ctx, in.SessionID)
		if err != nil {
			m.logger.WarnContext(ctx, "read session memory state", "session_id", in.SessionID, "error", err)
		} else if found {
			return m.prepareSubsequentTurn(ctx, &state), nil
		}
	}
	return m.prepareFirstTurn(ctx, in)
}

// DeleteSession discards a deleted session's per-session memory_state.json.
func (m *Manager) DeleteSession(ctx context.Context, sessionID string) {
	if sessionID == "" {
		return
	}
	if err := m.storage.DeleteSessionState(ctx, sessionID); err != nil {
		m.logger.WarnContext(ctx, "delete session memory state", "session_id", sessionID, "error", err)
	}
}

// Mark appends a single uncertain-signal line to marks/<YYYY-MM-DD>.md in the session's mounted store (M24, M29).
func (m *Manager) Mark(ctx context.Context, sessionID string, ownerKind contract.OwnerKind, reason string) (contract.MarkResult, error) {
	sessionID = strings.TrimSpace(sessionID)
	reason = sanitizeMarkReason(reason)
	if sessionID == "" || reason == "" {
		return contract.MarkResult{}, errs.ErrInvalidArgument
	}
	if !validOwnerKind(ownerKind) {
		return contract.MarkResult{}, contract.ErrInvalidOwner
	}
	state, found, err := m.storage.ReadSessionState(ctx, sessionID)
	if err != nil {
		return contract.MarkResult{}, fmt.Errorf("read session memory state: %w", err)
	}
	if !found {
		return contract.MarkResult{}, contract.ErrSessionNotAttached
	}
	var target *MountedStore
	for i := range state.Mounts {
		if state.Mounts[i].OwnerKind == ownerKind {
			target = &state.Mounts[i]
			break
		}
	}
	if target == nil {
		return contract.MarkResult{}, contract.ErrSessionNotAttached
	}
	ref := contract.StoreRef{OwnerKind: target.OwnerKind, OwnerID: target.OwnerID}
	if _, err := m.storage.EnsureStore(ctx, ref); err != nil {
		return contract.MarkResult{}, fmt.Errorf("ensure memory store for mark: %w", err)
	}
	now := m.clock.Now()
	date := now.Format("2006-01-02")
	var turnIdx int64
	if m.turns != nil {
		turnIdx = m.turns.CurrentTurnIndex(ctx, sessionID)
	}
	line := fmt.Sprintf("- [%s] session=%s turn=%d | %s", now.UTC().Format(time.RFC3339), sessionID, turnIdx, reason)
	relPath, err := m.storage.AppendMark(ctx, ref, date, line)
	if err != nil {
		return contract.MarkResult{}, fmt.Errorf("append memory mark: %w", err)
	}
	return contract.MarkResult{Path: relPath, Line: line}, nil
}

// RecordReadPaths inspects absolute file paths read during a session and updates .memory/usage.json (§7.4).
func (m *Manager) RecordReadPaths(ctx context.Context, sessionID string, absPaths []string) {
	if sessionID == "" || len(absPaths) == 0 {
		return
	}
	state, found, err := m.storage.ReadSessionState(ctx, sessionID)
	if err != nil || !found || len(state.Mounts) == 0 {
		return
	}
	now := m.clock.Now().UTC()
	for _, mount := range state.Mounts {
		matched := matchMountReadPaths(mount.Dir, absPaths)
		if len(matched) == 0 {
			continue
		}
		ref := contract.StoreRef{OwnerKind: mount.OwnerKind, OwnerID: mount.OwnerID}
		if err := m.storage.RecordUsage(ctx, ref, matched, now); err != nil {
			m.logger.WarnContext(ctx, "record memory usage", "owner_kind", mount.OwnerKind, "owner_id", mount.OwnerID, "error", err)
		}
	}
}

// ListStores lists all local memory stores with summary statistics (§8, M15).
func (m *Manager) ListStores(ctx context.Context) ([]contract.StoreSummary, error) {
	stores, err := m.storage.ListStores(ctx)
	if err != nil {
		return nil, fmt.Errorf("list memory stores: %w", err)
	}
	if m.dreaming != nil {
		for i := range stores {
			ref := contract.StoreRef{OwnerKind: stores[i].OwnerKind, OwnerID: stores[i].OwnerID}
			stores[i].DreamingRunning = m.dreaming.IsRunning(ref)
		}
	}
	return stores, nil
}

// ListFiles lists all files in a memory store directory tree (§8, M15).
func (m *Manager) ListFiles(ctx context.Context, ref contract.StoreRef) (string, []contract.FileEntry, error) {
	normalized, err := ValidateStoreRef(ref)
	if err != nil {
		return "", nil, err
	}
	root, files, err := m.storage.ListFiles(ctx, normalized)
	if err != nil {
		return "", nil, fmt.Errorf("list memory files: %w", err)
	}
	return root, files, nil
}

// ReadFile reads one file in a memory store (§8, M15).
func (m *Manager) ReadFile(ctx context.Context, ref contract.StoreRef, relPath string) (contract.FileContent, error) {
	normalized, err := ValidateStoreRef(ref)
	if err != nil {
		return contract.FileContent{}, err
	}
	clean, err := ValidateRelativePath(relPath)
	if err != nil {
		return contract.FileContent{}, err
	}
	file, err := m.storage.ReadFile(ctx, normalized, clean)
	if err != nil {
		return contract.FileContent{}, fmt.Errorf("read memory file: %w", err)
	}
	return file, nil
}

// GetSettings returns the global dreaming settings (M22).
func (m *Manager) GetSettings(ctx context.Context) (contract.Settings, error) {
	s, err := m.storage.ReadSettings(ctx)
	if err != nil {
		return contract.Settings{}, fmt.Errorf("read memory settings: %w", err)
	}
	return s, nil
}

// UpdateSettings validates and persists global dreaming settings (M22).
func (m *Manager) UpdateSettings(ctx context.Context, settings contract.Settings) (contract.Settings, error) {
	settings.DreamingProvider = strings.TrimSpace(settings.DreamingProvider)
	settings.DreamingModel = strings.TrimSpace(settings.DreamingModel)
	settings.DreamingReasoningEffort = strings.TrimSpace(settings.DreamingReasoningEffort)
	if settings.DreamingHour < 0 || settings.DreamingHour > 23 {
		return contract.Settings{}, fmt.Errorf("dreaming_hour must be 0-23: %w", errs.ErrInvalidArgument)
	}
	if settings.DreamingProvider != "" {
		switch settings.DreamingProvider {
		case "claude", "codex", "antigravity", "scripted":
		default:
			return contract.Settings{}, fmt.Errorf("unsupported dreaming provider %q: %w", settings.DreamingProvider, errs.ErrInvalidArgument)
		}
	}
	if err := m.storage.WriteSettings(ctx, settings); err != nil {
		return contract.Settings{}, fmt.Errorf("save memory settings: %w", err)
	}
	return settings, nil
}

// ListDreamingRuns reads .memory/dreaming.json for one memory store (§7.2).
func (m *Manager) ListDreamingRuns(ctx context.Context, ref contract.StoreRef) (contract.DreamingHistory, error) {
	normalized, err := ValidateStoreRef(ref)
	if err != nil {
		return contract.DreamingHistory{}, err
	}
	history, err := m.storage.ReadDreamingHistory(ctx, normalized)
	if err != nil {
		return contract.DreamingHistory{}, fmt.Errorf("read dreaming runs: %w", err)
	}
	return history, nil
}

// RunDreaming enqueues dreaming for one store or all stores with pending inputs.
func (m *Manager) RunDreaming(ctx context.Context, ref *contract.StoreRef) (int32, error) {
	if m.dreaming == nil {
		return 0, contract.ErrDreamingUnavailable
	}
	var normalized *contract.StoreRef
	if ref != nil && (ref.OwnerKind != "" || ref.OwnerID != "") {
		n, err := ValidateStoreRef(*ref)
		if err != nil {
			return 0, err
		}
		normalized = &n
	}
	queued, err := m.dreaming.Enqueue(ctx, normalized)
	if err != nil {
		return 0, fmt.Errorf("enqueue memory dreaming: %w", err)
	}
	return queued, nil
}

func (m *Manager) prepareFirstTurn(ctx context.Context, in *contract.PrepareTurnInput) (contract.PrepareTurnOutput, error) {
	refs := m.resolveMounts(ctx, in.Cwd, in.Mounts)
	if len(refs) == 0 {
		return contract.PrepareTurnOutput{Attached: false}, nil
	}

	snapshots := make([]Snapshot, 0, len(refs))
	mounts := make([]MountedStore, 0, len(refs))
	dirs := make([]string, 0, len(refs))
	seen := make(map[contract.OwnerKind]map[string]string, len(refs))

	for _, ref := range refs {
		dir, err := m.storage.StoreDir(ref)
		if err != nil {
			m.logger.WarnContext(ctx, "resolve memory store dir", "owner_kind", ref.OwnerKind, "owner_id", ref.OwnerID, "error", err)
			continue
		}
		snap, err := m.storage.ScanStore(ctx, ref)
		if err != nil {
			m.logger.WarnContext(ctx, "scan memory store", "owner_kind", ref.OwnerKind, "owner_id", ref.OwnerID, "error", err)
			snap = Snapshot{Mount: MountedStore{OwnerKind: ref.OwnerKind, OwnerID: ref.OwnerID, Dir: dir}, Hashes: map[string]string{}, Notes: map[string]string{}}
		}
		snap.Mount = MountedStore{OwnerKind: ref.OwnerKind, OwnerID: ref.OwnerID, Dir: dir}
		if snap.Hashes == nil {
			snap.Hashes = map[string]string{}
		}
		snapshots = append(snapshots, snap)
		mounts = append(mounts, snap.Mount)
		dirs = append(dirs, dir)
		seen[ref.OwnerKind] = snap.Hashes
	}
	if len(mounts) == 0 {
		return contract.PrepareTurnOutput{Attached: false}, nil
	}

	instructions := RenderMemoryInstructions(snapshots)
	state := SessionState{
		SessionID:          in.SessionID,
		Source:             in.Source,
		Cwd:                in.Cwd,
		Mounts:             mounts,
		FrozenInstructions: instructions,
		Seen:               seen,
	}
	attachedAt := m.clock.Now().UTC()
	refsCopy := slices.Clone(refs)
	sessionID, source, cwd := in.SessionID, in.Source, in.Cwd
	commit := func(postCtx context.Context) {
		for _, ref := range refsCopy {
			if _, err := m.storage.EnsureStore(postCtx, ref); err != nil {
				m.logger.WarnContext(postCtx, "ensure memory store directory", "owner_kind", ref.OwnerKind, "owner_id", ref.OwnerID, "error", err)
				continue
			}
			if err := m.storage.WriteAttachment(postCtx, ref, AttachmentRecord{
				SessionID:  sessionID,
				Source:     source,
				Cwd:        cwd,
				AttachedAt: attachedAt,
			}); err != nil {
				m.logger.WarnContext(postCtx, "write memory attachment record", "session_id", sessionID, "owner_kind", ref.OwnerKind, "error", err)
			}
		}
		if err := m.storage.WriteSessionState(postCtx, &state); err != nil {
			m.logger.WarnContext(postCtx, "write session memory state", "session_id", sessionID, "error", err)
		}
	}

	return contract.PrepareTurnOutput{
		Attached:     true,
		Instructions: instructions,
		Reminder:     "",
		WritableDirs: dirs,
		SessionID:    sessionID,
		Commit:       commit,
	}, nil
}

func (m *Manager) prepareSubsequentTurn(ctx context.Context, state *SessionState) contract.PrepareTurnOutput {
	if len(state.Mounts) == 0 {
		return contract.PrepareTurnOutput{Attached: false}
	}
	snapshots := make([]Snapshot, 0, len(state.Mounts))
	dirs := make([]string, 0, len(state.Mounts))
	nextSeen := make(map[contract.OwnerKind]map[string]string, len(state.Mounts))

	for _, mount := range state.Mounts {
		ref := contract.StoreRef{OwnerKind: mount.OwnerKind, OwnerID: mount.OwnerID}
		snap, err := m.storage.ScanStore(ctx, ref)
		if err != nil {
			m.logger.WarnContext(ctx, "scan mounted memory store", "session_id", state.SessionID, "owner_kind", mount.OwnerKind, "error", err)
			snap = Snapshot{Mount: mount, Hashes: state.Seen[mount.OwnerKind], Notes: map[string]string{}}
		}
		snap.Mount = mount
		if snap.Hashes == nil {
			snap.Hashes = map[string]string{}
		}
		snapshots = append(snapshots, snap)
		dirs = append(dirs, mount.Dir)
		nextSeen[mount.OwnerKind] = snap.Hashes
	}

	reminder := RenderReminder(state.Seen, snapshots)
	updated := *state
	updated.Seen = nextSeen
	commit := func(postCtx context.Context) {
		for _, mount := range updated.Mounts {
			if _, err := m.storage.EnsureStore(postCtx, contract.StoreRef{OwnerKind: mount.OwnerKind, OwnerID: mount.OwnerID}); err != nil {
				m.logger.WarnContext(postCtx, "ensure memory store directory", "owner_kind", mount.OwnerKind, "error", err)
			}
		}
		if err := m.storage.WriteSessionState(postCtx, &updated); err != nil {
			m.logger.WarnContext(postCtx, "update session memory state", "session_id", updated.SessionID, "error", err)
		}
	}

	return contract.PrepareTurnOutput{
		Attached:     true,
		Instructions: state.FrozenInstructions,
		Reminder:     reminder,
		WritableDirs: dirs,
		SessionID:    state.SessionID,
		Commit:       commit,
	}
}

func (m *Manager) resolveMounts(ctx context.Context, cwd string, requests []contract.MountRequest) []contract.StoreRef {
	byKind := make(map[contract.OwnerKind]contract.StoreRef, 3)
	for _, req := range requests {
		if ref, ok := m.resolveSingleMount(ctx, cwd, req); ok {
			byKind[ref.OwnerKind] = ref
		}
	}
	// Canonical order matches §6.2: agent, repository, user.
	var out []contract.StoreRef
	for _, kind := range []contract.OwnerKind{contract.OwnerAgent, contract.OwnerRepository, contract.OwnerUser} {
		if ref, ok := byKind[kind]; ok {
			out = append(out, ref)
		}
	}
	return out
}

func (m *Manager) resolveSingleMount(ctx context.Context, cwd string, req contract.MountRequest) (contract.StoreRef, bool) {
	id := strings.TrimSpace(req.OwnerID)
	switch req.OwnerKind {
	case contract.OwnerAgent:
		if id == "" || !validSimpleOwnerID(id) {
			return contract.StoreRef{}, false
		}
		return contract.StoreRef{OwnerKind: contract.OwnerAgent, OwnerID: id}, true
	case contract.OwnerUser:
		if id == "" {
			id = contract.LocalUserID
		}
		if !validSimpleOwnerID(id) {
			return contract.StoreRef{}, false
		}
		return contract.StoreRef{OwnerKind: contract.OwnerUser, OwnerID: id}, true
	case contract.OwnerRepository:
		return m.resolveRepoMount(ctx, cwd, id)
	default:
		return contract.StoreRef{}, false
	}
}

func (m *Manager) resolveRepoMount(ctx context.Context, cwd, id string) (contract.StoreRef, bool) {
	if id == "" && cwd != "" && m.remotes != nil {
		remotes, err := m.remotes.Remotes(ctx, cwd)
		if err != nil {
			m.logger.DebugContext(ctx, "resolve git remotes for memory repository mount", "cwd", cwd, "error", err)
		} else {
			id = ResolveGitHubRepoOwner(remotes)
		}
	}
	if id == "" {
		return contract.StoreRef{}, false
	}
	norm, err := ValidateStoreRef(contract.StoreRef{OwnerKind: contract.OwnerRepository, OwnerID: id})
	if err != nil {
		return contract.StoreRef{}, false
	}
	return norm, true
}

func matchMountReadPaths(mountDir string, absPaths []string) []string {
	prefix := strings.TrimRight(mountDir, "/") + "/"
	var matched []string
	seen := make(map[string]bool)
	for _, p := range absPaths {
		rel, ok := strings.CutPrefix(p, prefix)
		if !ok {
			continue
		}
		rel = path.Clean(strings.ReplaceAll(rel, "\\", "/"))
		if rel == "." || rel == "" || strings.HasPrefix(rel, "..") || strings.HasPrefix(rel, "marks/") {
			continue
		}
		if !seen[rel] {
			seen[rel] = true
			matched = append(matched, rel)
		}
	}
	return matched
}

// ValidateStoreRef normalizes and validates a StoreRef.
func ValidateStoreRef(ref contract.StoreRef) (contract.StoreRef, error) {
	id := strings.TrimSpace(ref.OwnerID)
	switch ref.OwnerKind {
	case contract.OwnerUser:
		if id == "" {
			id = contract.LocalUserID
		}
		if !validSimpleOwnerID(id) {
			return contract.StoreRef{}, contract.ErrInvalidOwner
		}
		return contract.StoreRef{OwnerKind: contract.OwnerUser, OwnerID: id}, nil
	case contract.OwnerAgent:
		if !validSimpleOwnerID(id) {
			return contract.StoreRef{}, contract.ErrInvalidOwner
		}
		return contract.StoreRef{OwnerKind: contract.OwnerAgent, OwnerID: id}, nil
	case contract.OwnerRepository:
		id = strings.ToLower(id)
		parts := strings.Split(id, "/")
		if len(parts) != 3 || parts[0] != "github.com" || !validRepoSegment(parts[1]) || !validRepoSegment(parts[2]) {
			return contract.StoreRef{}, contract.ErrInvalidOwner
		}
		return contract.StoreRef{OwnerKind: contract.OwnerRepository, OwnerID: id}, nil
	default:
		return contract.StoreRef{}, contract.ErrInvalidOwner
	}
}

// ValidateRelativePath ensures a memory file path stays strictly inside memory/.
func ValidateRelativePath(rel string) (string, error) {
	rel = strings.TrimSpace(rel)
	if rel == "" || strings.ContainsRune(rel, 0) || strings.HasPrefix(rel, "/") || strings.Contains(rel, "\\") {
		return "", contract.ErrInvalidPath
	}
	clean := path.Clean(rel)
	if clean == "." || clean == ".." || strings.HasPrefix(clean, "../") || strings.HasPrefix(clean, "/") {
		return "", contract.ErrInvalidPath
	}
	return clean, nil
}

func validOwnerKind(kind contract.OwnerKind) bool {
	return kind == contract.OwnerAgent || kind == contract.OwnerRepository || kind == contract.OwnerUser
}

func validSimpleOwnerID(id string) bool {
	if id == "" || id == "." || id == ".." || strings.ContainsAny(id, `/\`) || strings.ContainsRune(id, 0) {
		return false
	}
	return true
}

func sanitizeMarkReason(reason string) string {
	reason = strings.TrimSpace(reason)
	if reason == "" {
		return ""
	}
	return strings.Join(strings.Fields(reason), " ")
}

// ErrNotFound wraps sentinel error checks for storage implementations.
var ErrNotFound = errors.New("not found")
