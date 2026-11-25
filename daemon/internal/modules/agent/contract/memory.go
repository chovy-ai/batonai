package contract

import (
	"context"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentmemory"
	"github.com/chovy-ai/batonai/shared/errs"
)

var (
	// ErrMemoryNotFound reports a missing entry.
	ErrMemoryNotFound = errs.New(206012, "memory_not_found", "memory entry not found")
	// ErrMemoryExists reports an occupied memory path.
	ErrMemoryExists = errs.New(206013, "memory_exists", "memory entry already exists")
	// ErrMemoryConflict requires a reload before saving.
	ErrMemoryConflict = errs.New(206014, "memory_conflict", "memory entry conflict")
	// ErrMemoryTooLarge rejects oversized bodies.
	ErrMemoryTooLarge = errs.New(206015, "memory_too_large", "memory body exceeds 8KB")
	// ErrInvalidMemoryPath rejects unsupported entry paths.
	ErrInvalidMemoryPath = errs.New(206016, "invalid_memory_path", "invalid memory path")
	// ErrInvalidMemory rejects malformed entry metadata or bodies.
	ErrInvalidMemory = errs.New(206017, "invalid_memory", "invalid memory entry")
	// ErrInvalidMemoryToken rejects a bad token or a removed session.
	ErrInvalidMemoryToken = errs.New(206020, "invalid_memory_token", "invalid memory token")
)

// MemoryEntry describes a stored memory entry.
type MemoryEntry = agentmemory.Entry

// MemoryHit is a full-text search result.
type MemoryHit = agentmemory.Hit

// TrashEntry identifies a recoverable memory entry.
type TrashEntry = agentmemory.TrashEntry

// MemoryIndex contains the complete current MEMORY.md text and its absolute directory.
type MemoryIndex struct {
	Index string
	Root  string
}

// MemoryWrite supplies validated entry fields and the optional version read by an editor.
type MemoryWrite struct {
	Path, Title, Description, Body string
	Update                         bool
	ExpectedUpdatedAt              *time.Time
}

// MemoryAccess identifies an authenticated MCP session, or a local user request.
type MemoryAccess struct {
	AgentID, SessionID, Token string
	Tool                      bool
}

// FormatMemoryIndex renders the Markdown memory index, most recently updated entries first.
func FormatMemoryIndex(entries []MemoryEntry, limit int) (string, []MemoryEntry) {
	return agentmemory.FormatIndex(entries, limit)
}

// MemoryService handles memory rules for both local users and session-scoped tools.
type MemoryService interface {
	GetMemoryIndex(ctx context.Context, agentID string) (MemoryIndex, error)
	WriteMemoryDocument(ctx context.Context, agentID, path, document string, expectedUpdatedAt *time.Time) (MemoryEntry, error)
	ListMemory(context.Context, MemoryAccess) ([]MemoryEntry, error)
	ReadMemory(context.Context, MemoryAccess, string) (MemoryEntry, error)
	SearchMemory(context.Context, MemoryAccess, string) ([]MemoryHit, error)
	WriteMemory(context.Context, MemoryAccess, *MemoryWrite) (MemoryEntry, error)
	DeleteMemory(context.Context, MemoryAccess, string) error
	ListTrash(context.Context, string) ([]TrashEntry, error)
	ReadTrash(context.Context, string, string) (MemoryEntry, error)
	RestoreMemory(context.Context, string, string) (MemoryEntry, error)
	ClearMemory(context.Context, string) error
}
