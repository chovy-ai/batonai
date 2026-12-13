// Package contract defines per-agent persistent memory types, error codes, and MemoryService.
//
// Each agent definition (including the built-in router) has its own file-backed memory store under
// data/agents/<agentID>/memory/ with entries, a derived MEMORY.md index, and a recoverable trash.
// Generic workers (empty agent_id) have no memory.
//
// From module.go, the module registers its TurnSource at SlotMemory (frozen index on first turn,
// incremental <system-reminder> diffs on subsequent turns, instructions-only on compaction) and its
// BeforeDelete hook (schedules post-commit deletion of the session's snapshot directory).
//
// Vocabulary: memory.md.
package contract

import (
	"context"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentmemory"
	"github.com/chovy-ai/batonai/shared/errs"
)

// Retired codes (never reuse):
//   - 216001 (dreaming memory store)
//   - 216004 (dreaming owner kind)
//   - 216006 (dreaming run)
var (
	// ErrMemoryNotFound reports a missing memory entry.
	ErrMemoryNotFound = errs.New(216002, "memory_file_not_found", "memory entry not found")
	// ErrInvalidMemoryPath rejects unsupported memory entry paths.
	ErrInvalidMemoryPath = errs.New(216003, "memory_path_invalid", "invalid memory path")
	// ErrMemorySessionNotAttached rejects tool calls from a session with no memory (e.g., generic worker).
	ErrMemorySessionNotAttached = errs.New(216005, "memory_session_not_attached", "session has no memory")
	// ErrMemoryExists reports an occupied memory path.
	ErrMemoryExists = errs.New(216007, "memory_exists", "memory entry already exists")
	// ErrMemoryConflict requires a reload before saving.
	ErrMemoryConflict = errs.New(216008, "memory_conflict", "memory entry conflict")
	// ErrMemoryTooLarge rejects oversized memory bodies.
	ErrMemoryTooLarge = errs.New(216009, "memory_too_large", "memory body exceeds 8KB")
	// ErrInvalidMemory rejects malformed memory entry metadata or bodies.
	ErrInvalidMemory = errs.New(216010, "memory_invalid", "invalid memory entry")
	// ErrInvalidMemoryToken rejects a bad session token or a deleted session.
	ErrInvalidMemoryToken = errs.New(216011, "memory_caller_invalid", "invalid memory token")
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

// MemoryAccess identifies an authenticated MCP session or a local user request.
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
