// Package workspacecapture observes files owned by a workspace without changing them.
package workspacecapture

import (
	"bytes"
	"context"
	"crypto/sha256"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"os"
	"path"
	"path/filepath"
	"slices"
	"strings"
	"unicode/utf8"

	"golang.org/x/sys/unix"

	"github.com/chovy-ai/batonai/daemon/internal/platform/process"
)

const (
	maxFileSize = 512 << 10
	maxScanSize = 32 << 20
	maxEntries  = 6000
)

type fileState struct {
	digest [sha256.Size]byte
	body   string
	known  bool
	text   bool
}

// Snapshot holds bounded observations rooted at a single directory.
type Snapshot struct {
	root            fs.FileInfo
	files           map[string]fileState
	complete        bool
	contentComplete bool
	ignored         map[string]bool
}

// Read lists and samples regular files, retaining content only for bounded UTF-8 text.
func Read(ctx context.Context, cwd string, processes process.Manager) (snapshot Snapshot, err error) {
	snapshot.files = make(map[string]fileState)
	if !filepath.IsAbs(cwd) {
		return snapshot, fs.ErrInvalid
	}
	root, err := os.OpenRoot(cwd)
	if err != nil {
		return snapshot, fmt.Errorf("open workspace observation root: %w", err)
	}
	defer func() { err = errors.Join(err, root.Close()) }()
	snapshot.root, err = fs.Stat(root.FS(), ".")
	if err != nil {
		return snapshot, fmt.Errorf("stat workspace observation root: %w", err)
	}
	names, ignored, err := gitFiles(ctx, processes, cwd)
	if err != nil {
		return snapshot, err
	}
	snapshot.complete, snapshot.contentComplete, snapshot.ignored = true, true, ignored
	reader := scan{ctx: ctx, root: root, snapshot: &snapshot}
	if names != nil {
		reader.fromListing(names)
		return snapshot, nil
	}
	if err := fs.WalkDir(root.FS(), ".", reader.visit); err != nil {
		return snapshot, fmt.Errorf("walk workspace observation directory: %w", err)
	}
	return snapshot, nil
}

type scan struct {
	ctx            context.Context
	root           *os.Root
	snapshot       *Snapshot
	total, entries int
}

func (s *scan) limited() bool {
	s.entries++
	if s.ctx.Err() != nil || s.entries > maxEntries || s.total > maxScanSize {
		s.snapshot.complete = false
		return true
	}
	return false
}

func (s *scan) fromListing(names []string) {
	for _, name := range names {
		if s.limited() {
			return
		}
		if !fs.ValidPath(name) || !includeFile(name) {
			continue
		}
		info, err := s.root.Lstat(filepath.FromSlash(name))
		if err == nil && info.Mode().IsRegular() {
			s.read(name, info)
		} else if err != nil && !errors.Is(err, fs.ErrNotExist) {
			s.snapshot.complete = false
		}
	}
}

func includeFile(name string) bool {
	return utf8.ValidString(name) && !slices.ContainsFunc(strings.Split(name, "/"), excluded)
}

func (s *scan) visit(name string, entry fs.DirEntry, inaccessible error) error {
	if s.limited() {
		return fs.SkipAll
	}
	if inaccessible != nil {
		s.snapshot.complete = false
		return fs.SkipDir
	}
	if excluded(name) {
		if entry.IsDir() {
			return fs.SkipDir
		}
		return nil
	}
	if entry.Type().IsRegular() && utf8.ValidString(name) {
		expected, err := entry.Info()
		if err != nil {
			s.snapshot.complete = false
		} else {
			s.read(name, expected)
		}
	}
	return nil
}

func (s *scan) read(name string, expected fs.FileInfo) {
	if _, exists := s.snapshot.files[name]; !exists {
		state, size := sample(s.root, name, expected, maxScanSize-s.total)
		s.total += size
		s.snapshot.files[name] = state
		s.snapshot.contentComplete = s.snapshot.contentComplete && state.known
	}
}

func excluded(name string) bool {
	base := strings.ToLower(path.Base(name))
	switch base {
	case ".git", ".hg", "node_modules", ".pnpm", ".next", "dist", "build", "vendor",
		".cache", ".ssh", ".aws", ".claude", ".codex", ".env", "credentials", "credentials.json":
		return true
	}
	return strings.HasPrefix(base, ".env.") || strings.HasSuffix(base, ".pem") || strings.HasSuffix(base, ".key")
}

func sample(root *os.Root, name string, expected fs.FileInfo, budget int) (state fileState, read int) {
	file, err := root.OpenFile(filepath.FromSlash(name), os.O_RDONLY|unix.O_NONBLOCK|unix.O_NOFOLLOW, 0)
	if err != nil {
		return state, 0
	}
	state, read = readSample(file, expected, budget)
	if file.Close() != nil {
		state = fileState{}
	}
	return state, read
}

func readSample(file *os.File, expected fs.FileInfo, budget int) (fileState, int) {
	before, err := file.Stat()
	if err != nil || !before.Mode().IsRegular() || !os.SameFile(before, expected) || before.Size() > int64(min(maxFileSize, budget)) {
		return fileState{}, 0
	}
	data, err := io.ReadAll(io.LimitReader(file, int64(min(maxFileSize, budget))+1))
	if err != nil || len(data) > min(maxFileSize, budget) {
		return fileState{}, len(data)
	}
	after, err := file.Stat()
	if err != nil || after.Size() != before.Size() || !after.ModTime().Equal(before.ModTime()) {
		return fileState{}, len(data)
	}
	state := fileState{known: true, digest: sha256.Sum256(data)}
	if utf8.Valid(data) && !bytes.ContainsRune(data, 0) {
		state.text = true
		state.body = string(data)
	}
	return state, len(data)
}
