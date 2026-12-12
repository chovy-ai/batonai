// Package fsstore implements local filesystem persistence for memory stores, platform metadata,
// session memory state, dreaming history, and read-only transcript export bundles (§4.2).
package fsstore

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"sync"
	"time"
	"unicode/utf8"

	"github.com/chovy-ai/batonai/daemon/internal/modules/memory/contract"
	bizdreaming "github.com/chovy-ai/batonai/daemon/internal/modules/memory/internal/biz/dreaming"
	bizstore "github.com/chovy-ai/batonai/daemon/internal/modules/memory/internal/biz/store"
	"github.com/chovy-ai/batonai/daemon/internal/shared/home"
)

// Store manages all local memory directories beneath paths.Data().
type Store struct {
	dataDir string

	mu    sync.Mutex
	locks map[string]*sync.Mutex
}

var (
	_ bizstore.Storage    = (*Store)(nil)
	_ bizdreaming.Storage = (*Store)(nil)
)

// New constructs a filesystem memory Store rooted at paths.Data().
func New(paths home.Paths) *Store {
	return &Store{
		dataDir: paths.Data(),
		locks:   make(map[string]*sync.Mutex),
	}
}

// StoreDir returns the absolute path to <owner>/memory.
func (s *Store) StoreDir(ref contract.StoreRef) (string, error) {
	base, err := s.ownerBaseDir(ref)
	if err != nil {
		return "", err
	}
	return filepath.Join(base, "memory"), nil
}

// EnsureStore creates <owner>/memory and <owner>/.memory/sessions directories if missing (§5.1).
func (s *Store) EnsureStore(_ context.Context, ref contract.StoreRef) (string, error) {
	memDir, err := s.StoreDir(ref)
	if err != nil {
		return "", err
	}
	meta, err := s.metaDir(ref)
	if err != nil {
		return "", err
	}
	if err := os.MkdirAll(memDir, 0o700); err != nil {
		return "", fmt.Errorf("create memory store directory: %w", err)
	}
	if err := os.MkdirAll(filepath.Join(meta, "sessions"), 0o700); err != nil {
		return "", fmt.Errorf("create memory metadata directory: %w", err)
	}
	return memDir, nil
}

// ScanStore reads MEMORY.md, notes/, and SHA-256 digests of all non-marks files in memory/.
func (s *Store) ScanStore(ctx context.Context, ref contract.StoreRef) (snap bizstore.Snapshot, retErr error) {
	memDir, err := s.StoreDir(ref)
	if err != nil {
		return bizstore.Snapshot{}, err
	}
	snap = bizstore.Snapshot{
		Mount:  bizstore.MountedStore{OwnerKind: ref.OwnerKind, OwnerID: ref.OwnerID, Dir: memDir},
		Notes:  make(map[string]string),
		Hashes: make(map[string]string),
	}
	if hist, herr := s.ReadDreamingHistory(ctx, ref); herr == nil {
		snap.FailedDreamRuns = countTrailingFailures(hist.Runs)
	}
	root, err := os.OpenRoot(memDir)
	if err != nil {
		if errors.Is(err, os.ErrNotExist) {
			return snap, nil
		}
		return snap, fmt.Errorf("open memory directory: %w", err)
	}
	defer func() {
		if cerr := root.Close(); cerr != nil && retErr == nil {
			retErr = fmt.Errorf("close memory directory: %w", cerr)
		}
	}()

	err = fs.WalkDir(root.FS(), ".", func(rel string, d fs.DirEntry, walkErr error) error {
		return scanMemoryEntry(root, &snap, rel, d, walkErr)
	})
	if err != nil {
		return snap, fmt.Errorf("walk memory directory: %w", err)
	}
	return snap, nil
}

// ListStores discovers all existing user, repository, and agent memory stores beneath dataDir.
func (s *Store) ListStores(ctx context.Context) ([]contract.StoreSummary, error) {
	var refs []contract.StoreRef
	refs = append(refs, s.discoverSingleLevel(filepath.Join(s.dataDir, "users"), contract.OwnerUser)...)
	refs = append(refs, s.discoverSingleLevel(filepath.Join(s.dataDir, "agents"), contract.OwnerAgent)...)
	refs = append(refs, s.discoverRepositories()...)

	slices.SortFunc(refs, func(a, b contract.StoreRef) int {
		if c := strings.Compare(ownerSortRank(a.OwnerKind), ownerSortRank(b.OwnerKind)); c != 0 {
			return c
		}
		return strings.Compare(a.OwnerID, b.OwnerID)
	})

	summaries := make([]contract.StoreSummary, 0, len(refs))
	for _, ref := range refs {
		if summary, ok := s.summarizeStore(ctx, ref); ok {
			summaries = append(summaries, summary)
		}
	}
	return summaries, nil
}

// ListFiles lists all regular files inside <owner>/memory sorted by relative path.
func (s *Store) ListFiles(_ context.Context, ref contract.StoreRef) (string, []contract.FileEntry, error) {
	memDir, err := s.StoreDir(ref)
	if err != nil {
		return "", nil, err
	}
	if _, err := os.Stat(memDir); errors.Is(err, os.ErrNotExist) {
		return "", nil, contract.ErrStoreNotFound
	} else if err != nil {
		return "", nil, fmt.Errorf("stat memory store: %w", err)
	}
	var files []contract.FileEntry
	err = filepath.WalkDir(memDir, func(fullPath string, d fs.DirEntry, walkErr error) error {
		if walkErr != nil {
			return walkErr
		}
		if fullPath == memDir {
			return nil
		}
		if strings.HasPrefix(d.Name(), ".") {
			if d.IsDir() {
				return filepath.SkipDir
			}
			return nil
		}
		if d.IsDir() || !d.Type().IsRegular() {
			return nil
		}
		info, err := d.Info()
		if err != nil {
			return fmt.Errorf("stat memory file %q: %w", d.Name(), err)
		}
		rel, err := filepath.Rel(memDir, fullPath)
		if err != nil {
			return fmt.Errorf("resolve relative memory path: %w", err)
		}
		files = append(files, contract.FileEntry{
			Path:      filepath.ToSlash(rel),
			Size:      info.Size(),
			UpdatedAt: info.ModTime().UTC(),
		})
		return nil
	})
	if err != nil {
		return "", nil, fmt.Errorf("walk memory store files: %w", err)
	}
	slices.SortFunc(files, func(a, b contract.FileEntry) int {
		return strings.Compare(a.Path, b.Path)
	})
	return memDir, files, nil
}

// ReadFile reads one regular file inside <owner>/memory without following symlinks outside the root.
func (s *Store) ReadFile(_ context.Context, ref contract.StoreRef, relPath string) (out contract.FileContent, retErr error) {
	memDir, err := s.StoreDir(ref)
	if err != nil {
		return contract.FileContent{}, err
	}
	clean, err := bizstore.ValidateRelativePath(relPath)
	if err != nil {
		return contract.FileContent{}, fmt.Errorf("validate memory file path: %w", err)
	}
	root, err := os.OpenRoot(memDir)
	if err != nil {
		if errors.Is(err, os.ErrNotExist) {
			return contract.FileContent{}, contract.ErrStoreNotFound
		}
		return contract.FileContent{}, fmt.Errorf("open memory root: %w", err)
	}
	defer func() {
		if cerr := root.Close(); cerr != nil && retErr == nil {
			retErr = fmt.Errorf("close memory root: %w", cerr)
		}
	}()

	info, err := root.Stat(clean)
	if err != nil {
		if errors.Is(err, os.ErrNotExist) {
			return contract.FileContent{}, contract.ErrFileNotFound
		}
		return contract.FileContent{}, fmt.Errorf("stat memory file %q: %w", clean, err)
	}
	if info.IsDir() {
		return contract.FileContent{}, contract.ErrInvalidPath
	}
	data, err := root.ReadFile(clean)
	if err != nil {
		return contract.FileContent{}, fmt.Errorf("read memory file %q: %w", clean, err)
	}
	binary := !utf8.Valid(data)
	content := ""
	if !binary {
		content = string(data)
	}
	return contract.FileContent{
		Path:      clean,
		Content:   content,
		Size:      info.Size(),
		UpdatedAt: info.ModTime().UTC(),
		Binary:    binary,
	}, nil
}

// AppendMark appends one line to <owner>/memory/marks/<date>.md (M24).
func (s *Store) AppendMark(_ context.Context, ref contract.StoreRef, date, line string) (relPath string, retErr error) {
	memDir, err := s.StoreDir(ref)
	if err != nil {
		return "", err
	}
	mu := s.lockFor("mark:" + memDir)
	mu.Lock()
	defer mu.Unlock()

	marksDir := filepath.Join(memDir, "marks")
	if err := os.MkdirAll(marksDir, 0o700); err != nil {
		return "", fmt.Errorf("create marks directory: %w", err)
	}
	root, err := os.OpenRoot(marksDir)
	if err != nil {
		return "", fmt.Errorf("open marks directory: %w", err)
	}
	defer func() {
		if cerr := root.Close(); cerr != nil && retErr == nil {
			retErr = fmt.Errorf("close marks directory: %w", cerr)
		}
	}()

	relPath = "marks/" + date + ".md"
	f, err := root.OpenFile(date+".md", os.O_CREATE|os.O_APPEND|os.O_WRONLY, 0o600)
	if err != nil {
		return "", fmt.Errorf("open mark file: %w", err)
	}
	_, writeErr := f.WriteString(line + "\n")
	closeErr := f.Close()
	if err := errors.Join(writeErr, closeErr); err != nil {
		return "", fmt.Errorf("write mark line: %w", err)
	}
	return relPath, nil
}

// WriteAttachment writes <owner>/.memory/sessions/<session_id>.json (§4.2, §5.2).
func (s *Store) WriteAttachment(_ context.Context, ref contract.StoreRef, rec bizstore.AttachmentRecord) error {
	meta, err := s.metaDir(ref)
	if err != nil {
		return err
	}
	sessDir := filepath.Join(meta, "sessions")
	if err := os.MkdirAll(sessDir, 0o700); err != nil {
		return fmt.Errorf("create attachment sessions dir: %w", err)
	}
	return writeJSONAtomic(filepath.Join(sessDir, rec.SessionID+".json"), rec)
}

// ListAttachments reads all session attachment records in <owner>/.memory/sessions/.
func (s *Store) ListAttachments(_ context.Context, ref contract.StoreRef) (out []bizstore.AttachmentRecord, retErr error) {
	meta, err := s.metaDir(ref)
	if err != nil {
		return nil, err
	}
	sessDir := filepath.Join(meta, "sessions")
	entries, err := os.ReadDir(sessDir)
	if err != nil {
		if errors.Is(err, os.ErrNotExist) {
			return nil, nil
		}
		return nil, fmt.Errorf("read attachment sessions dir: %w", err)
	}
	root, err := os.OpenRoot(sessDir)
	if err != nil {
		return nil, fmt.Errorf("open attachment sessions dir: %w", err)
	}
	defer func() {
		if cerr := root.Close(); cerr != nil && retErr == nil {
			retErr = fmt.Errorf("close attachment sessions dir: %w", cerr)
		}
	}()

	for _, entry := range entries {
		if entry.IsDir() || !strings.HasSuffix(entry.Name(), ".json") {
			continue
		}
		data, err := root.ReadFile(entry.Name())
		if err != nil {
			continue
		}
		var rec bizstore.AttachmentRecord
		if err := json.Unmarshal(data, &rec); err == nil && rec.SessionID != "" {
			out = append(out, rec)
		}
	}
	return out, nil
}

// ReadSessionState loads <data>/sessions/<session_id>/memory_state.json (§4.2).
func (s *Store) ReadSessionState(_ context.Context, sessionID string) (bizstore.SessionState, bool, error) {
	data, err := readRootFile(filepath.Join(s.dataDir, "sessions", sessionID), "memory_state.json")
	if err != nil {
		if errors.Is(err, os.ErrNotExist) {
			return bizstore.SessionState{}, false, nil
		}
		return bizstore.SessionState{}, false, fmt.Errorf("read session memory state: %w", err)
	}
	var state bizstore.SessionState
	if err := json.Unmarshal(data, &state); err != nil {
		return bizstore.SessionState{}, false, fmt.Errorf("decode session memory state: %w", err)
	}
	return state, true, nil
}

// WriteSessionState saves <data>/sessions/<session_id>/memory_state.json atomically.
func (s *Store) WriteSessionState(_ context.Context, state *bizstore.SessionState) error {
	p := s.sessionStatePath(state.SessionID)
	if err := os.MkdirAll(filepath.Dir(p), 0o700); err != nil {
		return fmt.Errorf("create session memory state dir: %w", err)
	}
	return writeJSONAtomic(p, state)
}

// DeleteSessionState removes <data>/sessions/<session_id>/memory_state.json.
func (s *Store) DeleteSessionState(_ context.Context, sessionID string) error {
	p := s.sessionStatePath(sessionID)
	if err := os.Remove(p); err != nil && !errors.Is(err, os.ErrNotExist) {
		return fmt.Errorf("remove session memory state: %w", err)
	}
	if err := os.Remove(filepath.Dir(p)); err != nil && !errors.Is(err, os.ErrNotExist) {
		// Directory may still contain other session artifacts; non-empty removal is expected to fail.
		return nil
	}
	return nil
}

// RecordUsage updates <owner>/.memory/usage.json for each read file (§7.4).
func (s *Store) RecordUsage(_ context.Context, ref contract.StoreRef, relPaths []string, at time.Time) error {
	meta, err := s.metaDir(ref)
	if err != nil {
		return err
	}
	mu := s.lockFor("usage:" + meta)
	mu.Lock()
	defer mu.Unlock()

	if err := os.MkdirAll(meta, 0o700); err != nil {
		return fmt.Errorf("create metadata dir for usage: %w", err)
	}
	usage := bizstore.UsageData{Files: make(map[string]bizstore.UsageEntry)}
	if data, err := readRootFile(meta, "usage.json"); err == nil {
		if decodeErr := json.Unmarshal(data, &usage); decodeErr != nil || usage.Files == nil {
			usage.Files = make(map[string]bizstore.UsageEntry)
		}
	}
	for _, rel := range relPaths {
		entry := usage.Files[rel]
		entry.Count++
		entry.LastUsedAt = at.UTC()
		usage.Files[rel] = entry
	}
	return writeJSONAtomic(filepath.Join(meta, "usage.json"), usage)
}

// ReadUsage loads <owner>/.memory/usage.json (§7.4).
func (s *Store) ReadUsage(_ context.Context, ref contract.StoreRef) (bizstore.UsageData, error) {
	meta, err := s.metaDir(ref)
	if err != nil {
		return bizstore.UsageData{}, err
	}
	data, err := readRootFile(meta, "usage.json")
	if err != nil {
		if errors.Is(err, os.ErrNotExist) {
			return bizstore.UsageData{Files: map[string]bizstore.UsageEntry{}}, nil
		}
		return bizstore.UsageData{}, fmt.Errorf("read usage.json: %w", err)
	}
	var usage bizstore.UsageData
	if err := json.Unmarshal(data, &usage); err != nil {
		return bizstore.UsageData{}, fmt.Errorf("decode usage.json: %w", err)
	}
	if usage.Files == nil {
		usage.Files = make(map[string]bizstore.UsageEntry)
	}
	return usage, nil
}

// ReadSettings loads global dreaming settings from <data>/memory/settings.json (M22).
func (s *Store) ReadSettings(_ context.Context) (contract.Settings, error) {
	defaults := contract.Settings{DreamingHour: contract.DefaultDreamingHour}
	data, err := readRootFile(filepath.Join(s.dataDir, "memory"), "settings.json")
	if err != nil {
		if errors.Is(err, os.ErrNotExist) {
			return defaults, nil
		}
		return contract.Settings{}, fmt.Errorf("read memory settings: %w", err)
	}
	var cfg contract.Settings
	if err := json.Unmarshal(data, &cfg); err != nil {
		return contract.Settings{}, fmt.Errorf("decode memory settings: %w", err)
	}
	if cfg.DreamingHour < 0 || cfg.DreamingHour > 23 {
		cfg.DreamingHour = contract.DefaultDreamingHour
	}
	return cfg, nil
}

// WriteSettings saves global dreaming settings atomically to <data>/memory/settings.json.
func (s *Store) WriteSettings(_ context.Context, settings contract.Settings) error {
	p := s.settingsPath()
	if err := os.MkdirAll(filepath.Dir(p), 0o700); err != nil {
		return fmt.Errorf("create memory settings dir: %w", err)
	}
	return writeJSONAtomic(p, settings)
}

// ReadDreamingHistory loads <owner>/.memory/dreaming.json (§4.2, §7.2).
func (s *Store) ReadDreamingHistory(_ context.Context, ref contract.StoreRef) (contract.DreamingHistory, error) {
	meta, err := s.metaDir(ref)
	if err != nil {
		return contract.DreamingHistory{}, err
	}
	data, err := readRootFile(meta, "dreaming.json")
	if err != nil {
		if errors.Is(err, os.ErrNotExist) {
			return contract.DreamingHistory{}, nil
		}
		return contract.DreamingHistory{}, fmt.Errorf("read dreaming.json: %w", err)
	}
	var history contract.DreamingHistory
	if err := json.Unmarshal(data, &history); err != nil {
		return contract.DreamingHistory{}, fmt.Errorf("decode dreaming.json: %w", err)
	}
	return history, nil
}

// WriteDreamingHistory saves <owner>/.memory/dreaming.json atomically.
func (s *Store) WriteDreamingHistory(_ context.Context, ref contract.StoreRef, history contract.DreamingHistory) error {
	meta, err := s.metaDir(ref)
	if err != nil {
		return err
	}
	if err := os.MkdirAll(meta, 0o700); err != nil {
		return fmt.Errorf("create metadata dir for dreaming.json: %w", err)
	}
	return writeJSONAtomic(filepath.Join(meta, "dreaming.json"), history)
}

// PrepareExportDir writes manifest.md, usage_report.md, and session transcripts into a temporary
// read-only directory (§7.2.2) and returns a cleanup callback.
func (s *Store) PrepareExportDir(manifest, usageReport string, transcripts map[string]string) (bizdreaming.ExportBundle, error) {
	dir, err := os.MkdirTemp("", "batonai-dreaming-*")
	if err != nil {
		return bizdreaming.ExportBundle{}, fmt.Errorf("create dreaming export temp dir: %w", err)
	}
	cleanup := func() { removeReadOnlyDir(dir) }

	sessionsDir := filepath.Join(dir, "sessions")
	if err := os.MkdirAll(sessionsDir, 0o700); err != nil {
		cleanup()
		return bizdreaming.ExportBundle{}, fmt.Errorf("create export sessions dir: %w", err)
	}
	if err := os.WriteFile(filepath.Join(dir, "manifest.md"), []byte(manifest), 0o400); err != nil {
		cleanup()
		return bizdreaming.ExportBundle{}, fmt.Errorf("write export manifest: %w", err)
	}
	if err := os.WriteFile(filepath.Join(dir, "usage_report.md"), []byte(usageReport), 0o400); err != nil {
		cleanup()
		return bizdreaming.ExportBundle{}, fmt.Errorf("write export usage report: %w", err)
	}
	for id, text := range transcripts {
		safeID := strings.NewReplacer("/", "_", "\\", "_", "..", "_").Replace(id)
		if err := os.WriteFile(filepath.Join(sessionsDir, safeID+".txt"), []byte(text), 0o400); err != nil {
			cleanup()
			return bizdreaming.ExportBundle{}, fmt.Errorf("write export transcript %q: %w", id, err)
		}
	}
	// Restrict directories to read+traverse only so the dreaming process cannot write there.
	if err := os.Chmod(sessionsDir, 0o500); err != nil { //nolint:gosec // G302: read-only directory requires execute bit (0500) for traversal.
		cleanup()
		return bizdreaming.ExportBundle{}, fmt.Errorf("chmod export sessions dir: %w", err)
	}
	if err := os.Chmod(dir, 0o500); err != nil { //nolint:gosec // G302: read-only directory requires execute bit (0500) for traversal.
		cleanup()
		return bizdreaming.ExportBundle{}, fmt.Errorf("chmod export dir: %w", err)
	}
	return bizdreaming.ExportBundle{Dir: dir, Cleanup: cleanup}, nil
}

func (s *Store) lockFor(key string) *sync.Mutex {
	s.mu.Lock()
	defer s.mu.Unlock()
	m := s.locks[key]
	if m == nil {
		m = &sync.Mutex{}
		s.locks[key] = m
	}
	return m
}

func (s *Store) ownerBaseDir(ref contract.StoreRef) (string, error) {
	norm, err := bizstore.ValidateStoreRef(ref)
	if err != nil {
		return "", fmt.Errorf("validate store ref: %w", err)
	}
	switch norm.OwnerKind {
	case contract.OwnerUser:
		return filepath.Join(s.dataDir, "users", norm.OwnerID), nil
	case contract.OwnerAgent:
		return filepath.Join(s.dataDir, "agents", norm.OwnerID), nil
	case contract.OwnerRepository:
		// norm.OwnerID is "github.com/<owner>/<repo>"
		parts := strings.Split(norm.OwnerID, "/")
		return filepath.Join(s.dataDir, "repositories", parts[0], parts[1], parts[2]), nil
	default:
		return "", contract.ErrInvalidOwner
	}
}

func (s *Store) metaDir(ref contract.StoreRef) (string, error) {
	base, err := s.ownerBaseDir(ref)
	if err != nil {
		return "", err
	}
	return filepath.Join(base, ".memory"), nil
}

func (s *Store) sessionStatePath(sessionID string) string {
	return filepath.Join(s.dataDir, "sessions", sessionID, "memory_state.json")
}

func (s *Store) settingsPath() string {
	return filepath.Join(s.dataDir, "memory", "settings.json")
}

func (s *Store) summarizeStore(ctx context.Context, ref contract.StoreRef) (contract.StoreSummary, bool) {
	root, files, err := s.ListFiles(ctx, ref)
	if err != nil {
		return contract.StoreSummary{}, false
	}
	summary := contract.StoreSummary{
		OwnerKind: ref.OwnerKind,
		OwnerID:   ref.OwnerID,
		Root:      root,
	}
	for _, f := range files {
		summary.FileCount++
		summary.TotalBytes += f.Size
		if strings.HasPrefix(f.Path, "notes/") {
			summary.PendingNotes++
		}
		if strings.HasPrefix(f.Path, "marks/") && strings.HasSuffix(f.Path, ".md") {
			summary.PendingMarks++
		}
	}
	if hist, err := s.ReadDreamingHistory(ctx, ref); err == nil && len(hist.Runs) > 0 {
		last := hist.Runs[len(hist.Runs)-1]
		at := last.StartedAt
		if last.EndedAt != nil {
			at = *last.EndedAt
		}
		summary.LastDreamingAt = &at
		summary.LastDreamingStatus = last.Status
		summary.LastDreamingError = last.Error
	}
	return summary, true
}

func (s *Store) discoverSingleLevel(root string, kind contract.OwnerKind) []contract.StoreRef {
	entries, err := os.ReadDir(root)
	if err != nil {
		return nil
	}
	var refs []contract.StoreRef
	for _, entry := range entries {
		if !entry.IsDir() || strings.HasPrefix(entry.Name(), ".") {
			continue
		}
		memPath := filepath.Join(root, entry.Name(), "memory")
		if info, err := os.Stat(memPath); err == nil && info.IsDir() {
			refs = append(refs, contract.StoreRef{OwnerKind: kind, OwnerID: entry.Name()})
		}
	}
	return refs
}

func (s *Store) discoverRepositories() []contract.StoreRef {
	ghRoot := filepath.Join(s.dataDir, "repositories", "github.com")
	owners, err := os.ReadDir(ghRoot)
	if err != nil {
		return nil
	}
	var refs []contract.StoreRef
	for _, ownerEntry := range owners {
		if !ownerEntry.IsDir() || strings.HasPrefix(ownerEntry.Name(), ".") {
			continue
		}
		repos, err := os.ReadDir(filepath.Join(ghRoot, ownerEntry.Name()))
		if err != nil {
			continue
		}
		for _, repoEntry := range repos {
			if !repoEntry.IsDir() || strings.HasPrefix(repoEntry.Name(), ".") {
				continue
			}
			memPath := filepath.Join(ghRoot, ownerEntry.Name(), repoEntry.Name(), "memory")
			if info, err := os.Stat(memPath); err == nil && info.IsDir() {
				refs = append(refs, contract.StoreRef{
					OwnerKind: contract.OwnerRepository,
					OwnerID:   "github.com/" + ownerEntry.Name() + "/" + repoEntry.Name(),
				})
			}
		}
	}
	return refs
}

func scanMemoryEntry(root *os.Root, snap *bizstore.Snapshot, rel string, d fs.DirEntry, walkErr error) error {
	if walkErr != nil {
		return walkErr
	}
	if rel == "." {
		return nil
	}
	if strings.HasPrefix(d.Name(), ".") {
		if d.IsDir() {
			return fs.SkipDir
		}
		return nil
	}
	if d.IsDir() {
		if rel == "marks" {
			return fs.SkipDir
		}
		return nil
	}
	if !d.Type().IsRegular() {
		return nil
	}
	data, err := root.ReadFile(rel)
	if err != nil {
		return fmt.Errorf("read memory file %q: %w", rel, err)
	}
	sum := sha256.Sum256(data)
	snap.Hashes[rel] = hex.EncodeToString(sum[:])
	snap.FileCount++
	snap.TotalBytes += int64(len(data))
	if rel == "MEMORY.md" {
		snap.EntryExists = true
		snap.EntryContent = string(data)
	}
	if strings.HasPrefix(rel, "notes/") {
		snap.Notes[rel] = string(data)
	}
	return nil
}

func readRootFile(dir, name string) (data []byte, retErr error) {
	root, err := os.OpenRoot(dir)
	if err != nil {
		return nil, fmt.Errorf("open directory %q: %w", dir, err)
	}
	defer func() {
		if cerr := root.Close(); cerr != nil && retErr == nil {
			retErr = fmt.Errorf("close directory %q: %w", dir, cerr)
		}
	}()
	data, err = root.ReadFile(name)
	if err != nil {
		return nil, fmt.Errorf("read file %q: %w", name, err)
	}
	return data, nil
}

func removeReadOnlyDir(dir string) {
	if err := os.Chmod(dir, 0o700); err != nil && !errors.Is(err, os.ErrNotExist) { //nolint:gosec // G302: directory requires owner rwx (0700) before cleanup removal.
		return
	}
	sessionsDir := filepath.Join(dir, "sessions")
	if err := os.Chmod(sessionsDir, 0o700); err != nil && !errors.Is(err, os.ErrNotExist) { //nolint:gosec // G302: directory requires owner rwx (0700) before cleanup removal.
		return
	}
	if err := os.RemoveAll(dir); err != nil {
		return
	}
}

func writeJSONAtomic(target string, value any) error {
	data, err := json.MarshalIndent(value, "", "  ")
	if err != nil {
		return fmt.Errorf("encode json for %s: %w", filepath.Base(target), err)
	}
	data = append(data, '\n')
	tmp, err := os.CreateTemp(filepath.Dir(target), ".tmp-*")
	if err != nil {
		return fmt.Errorf("create temp file for %s: %w", filepath.Base(target), err)
	}
	tmpPath := tmp.Name()
	_, wErr := tmp.Write(data)
	cErr := tmp.Close()
	if err := errors.Join(wErr, cErr); err != nil {
		return errors.Join(fmt.Errorf("write temp file for %s: %w", filepath.Base(target), err), os.Remove(tmpPath))
	}
	if err := os.Chmod(tmpPath, 0o600); err != nil {
		return errors.Join(fmt.Errorf("chmod temp file for %s: %w", filepath.Base(target), err), os.Remove(tmpPath))
	}
	if err := os.Rename(tmpPath, target); err != nil {
		return errors.Join(fmt.Errorf("rename temp file to %s: %w", filepath.Base(target), err), os.Remove(tmpPath))
	}
	return nil
}

func ownerSortRank(kind contract.OwnerKind) string {
	switch kind {
	case contract.OwnerUser:
		return "0"
	case contract.OwnerRepository:
		return "1"
	case contract.OwnerAgent:
		return "2"
	default:
		return "9"
	}
}

func countTrailingFailures(runs []contract.DreamingRun) int {
	n := 0
	for i := range slices.Backward(runs) {
		if runs[i].Status != contract.DreamingStatusFailed {
			break
		}
		n++
	}
	return n
}
