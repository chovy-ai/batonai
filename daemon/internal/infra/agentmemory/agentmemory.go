// Package agentmemory defines daemon-local storage for agent memory entries and session snapshots.
package agentmemory

import (
	"context"
	"errors"
	"fmt"
	"slices"
	"strings"
	"time"
)

var (
	// ErrNotFound reports a missing entry or snapshot.
	ErrNotFound = errors.New("memory entry not found")
	// ErrExists reports that an entry already occupies the requested path.
	ErrExists = errors.New("memory entry already exists")
	// ErrConflict reports an edit against an outdated version or occupied restore path.
	ErrConflict = errors.New("memory entry conflict")
	// ErrPath rejects unsafe filesystem paths and symbolic links.
	ErrPath = errors.New("unsafe memory path")
)

// Entry contains the Markdown body, its frontmatter and the full file text.
type Entry struct {
	Path        string    `yaml:"-" json:"path"`
	Title       string    `yaml:"title" json:"title"`
	Description string    `yaml:"description" json:"description"`
	CreatedAt   time.Time `yaml:"created_at" json:"created_at"`
	UpdatedAt   time.Time `yaml:"updated_at" json:"updated_at"`
	Source      string    `yaml:"source" json:"source"`
	Body        string    `yaml:"-" json:"body,omitempty"`
	Document    string    `yaml:"-" json:"-"`
	// Size is the UTF-8 byte length of the stored document, including frontmatter.
	Size int64 `yaml:"-" json:"size"`
}

// Write specifies the replacement entry and an optional optimistic version check.
type Write struct {
	Entry
	Update            bool
	ExpectedUpdatedAt *time.Time
}

// Hit identifies an entry matching a full-text search.
type Hit struct {
	Path    string `json:"path"`
	Title   string `json:"title"`
	Snippet string `json:"snippet"`
}

// TrashEntry identifies a recoverable entry and its original location.
type TrashEntry struct {
	TrashPath    string    `json:"trash_path"`
	OriginalPath string    `json:"original_path"`
	Title        string    `json:"title"`
	DeletedAt    time.Time `json:"deleted_at"`
}

// Service stores files beneath the data directory. It serializes operations on
// the same agent. Entry paths must be normalized by the caller.
//
//go:generate go tool mockgen -destination=agentmemorytest/mock.go -package=agentmemorytest github.com/chovy-ai/batonai/daemon/internal/infra/agentmemory Service
type Service interface {
	Root(agentID string) string
	// ReadIndex returns the current, complete MEMORY.md text, repairing the derived file if needed.
	ReadIndex(context.Context, string) (string, error)
	// ParseDocument reads editable metadata and body without trusting stored timestamps or source.
	ParseDocument(document string) (Entry, error)
	List(context.Context, string) ([]Entry, error)
	Read(context.Context, string, string) (Entry, error)
	Search(context.Context, string, string) ([]Hit, error)
	Write(context.Context, string, *Write) (Entry, error)
	Delete(context.Context, string, string) (string, error)
	ListTrash(context.Context, string) ([]TrashEntry, error)
	ReadTrash(context.Context, string, string) (Entry, error)
	Restore(context.Context, string, string) (Entry, error)
	Clear(context.Context, string) error
	ReadSnapshot(context.Context, string, string) ([]byte, error)
	WriteSnapshot(context.Context, string, string, []byte) error
	ReplaceSnapshot(context.Context, string, string, []byte) error
	DeleteSnapshot(context.Context, string, string) error
}

// FormatIndex renders the Markdown index, most recently updated entries first.
// A positive byte limit stops at a complete line and returns the entries it included.
// A zero limit renders the full index. It sorts entries in place.
func FormatIndex(entries []Entry, limit int) (string, []Entry) {
	slices.SortStableFunc(entries, func(a, b Entry) int {
		return b.UpdatedAt.Compare(a.UpdatedAt)
	})
	var out strings.Builder
	out.WriteString("# Memory\n\n")
	for i := range entries {
		entry := &entries[i]
		line := fmt.Sprintf("- [%s](%s) — %s (%s)\n", entry.Title, entry.Path, entry.Description, entry.UpdatedAt.Format("2006-01-02"))
		if limit > 0 && out.Len()+len(line) > limit {
			return out.String(), entries[:i]
		}
		out.WriteString(line)
	}
	return out.String(), entries
}
