// Package contract defines the public types, business error codes, and service interfaces for modules/memory.
//
// Memory stores are plain-file directories scoped by (owner_kind, owner_id) for user, repository,
// and preset agent owners. Sessions attach stores at start, receive frozen instructions plus
// per-turn <system-reminder> diffs, write user guidance into notes/, and record uncertain signals
// into marks/ via memory_mark. Daily dreaming consolidates notes/ and marks/ into MEMORY.md and
// organized topic files.
package contract

import (
	"context"
	"time"

	"github.com/chovy-ai/batonai/shared/errs"
)

// OwnerKind classifies who a memory_store belongs to (§5.1).
type OwnerKind string

// Known memory store owner kinds.
const (
	OwnerUser       OwnerKind = "user"
	OwnerRepository OwnerKind = "repository"
	OwnerAgent      OwnerKind = "agent"
)

// LocalUserID is the fixed user owner_id in local single-user mode (§5.1).
const LocalUserID = "local"

// MCPServerName and MCPToolMark identify the local memory MCP server and its sole tool (§8, M10).
const (
	MCPServerName = "batonai_memory"
	MCPToolMark   = "memory_mark"
	MCPAllowed    = "mcp__batonai_memory__memory_mark"
)

// SessionEnvVar passes the daemon runtime session ID to the unauthenticated memory MCP subcommand (M29).
const SessionEnvVar = "BATONAI_MEMORY_SESSION"

// Dreaming run statuses persisted in .memory/dreaming.json (§7.2).
const (
	DreamingStatusCompleted = "completed"
	DreamingStatusFailed    = "failed"
	DreamingStatusSkipped   = "skipped"
)

// DefaultDreamingHour is the default local wall-clock hour for the daily dreaming check (03:00).
const DefaultDreamingHour = 3

var (
	// ErrStoreNotFound reports a missing memory store.
	ErrStoreNotFound = errs.New(216001, "memory_store_not_found", "memory store not found")
	// ErrFileNotFound reports a missing file inside a memory store.
	ErrFileNotFound = errs.New(216002, "memory_file_not_found", "memory file not found")
	// ErrInvalidPath rejects unsafe or malformed paths inside a memory store.
	ErrInvalidPath = errs.New(216003, "memory_path_invalid", "memory file path is invalid")
	// ErrInvalidOwner rejects an unsupported owner_kind or malformed owner_id.
	ErrInvalidOwner = errs.New(216004, "memory_owner_invalid", "memory store owner is invalid")
	// ErrSessionNotAttached reports that a session has no attached store for the requested owner_kind.
	ErrSessionNotAttached = errs.New(216005, "memory_session_not_attached", "session has no attached memory store for that owner kind")
	// ErrDreamingUnavailable reports that no provider is available to run dreaming.
	ErrDreamingUnavailable = errs.New(216006, "memory_dreaming_unavailable", "no provider is available to run memory dreaming")
)

// StoreRef uniquely identifies one memory_store directory.
type StoreRef struct {
	OwnerKind OwnerKind `json:"owner_kind"`
	OwnerID   string    `json:"owner_id"`
}

// MountRequest asks the memory module to attach one store type to a session.
// For OwnerRepository, an empty OwnerID is resolved from PrepareTurnInput.Cwd (§5.1.1).
// For OwnerUser, an empty OwnerID defaults to LocalUserID.
type MountRequest struct {
	OwnerKind OwnerKind
	OwnerID   string
}

// PrepareTurnInput supplies session-layer attachment policy for one turn.
type PrepareTurnInput struct {
	SessionID string
	Source    string
	Cwd       string
	Mounts    []MountRequest
	FirstTurn bool
}

// PrepareTurnOutput returns frozen memory instructions, incremental <system-reminder>,
// directories to open to the provider, and a post-commit persistence callback.
type PrepareTurnOutput struct {
	Attached     bool
	Instructions string
	Reminder     string
	WritableDirs []string
	SessionID    string
	Commit       func(context.Context)
}

// MarkResult reports the appended mark file path and formatted line.
type MarkResult struct {
	Path string
	Line string
}

// StoreSummary summarizes one memory_store for read-only UI listing (§8, M15).
type StoreSummary struct {
	OwnerKind          OwnerKind
	OwnerID            string
	Root               string
	FileCount          int32
	TotalBytes         int64
	PendingNotes       int32
	PendingMarks       int32
	LastDreamingAt     *time.Time
	LastDreamingStatus string
	LastDreamingError  string
	DreamingRunning    bool
}

// FileEntry describes one file inside a memory_store directory tree.
type FileEntry struct {
	Path      string
	Size      int64
	UpdatedAt time.Time
}

// FileContent holds the read-only contents of one file in a memory_store.
type FileContent struct {
	Path      string
	Content   string
	Size      int64
	UpdatedAt time.Time
	Binary    bool
}

// Settings configures background memory dreaming (M22).
type Settings struct {
	DreamingProvider        string `json:"dreaming_provider"`
	DreamingModel           string `json:"dreaming_model"`
	DreamingReasoningEffort string `json:"dreaming_reasoning_effort"`
	DreamingHour            int32  `json:"dreaming_hour"`
}

// DreamingRun records one dreaming execution in .memory/dreaming.json (§7.2).
type DreamingRun struct {
	ID               string     `json:"id"`
	StartedAt        time.Time  `json:"started_at"`
	EndedAt          *time.Time `json:"ended_at,omitempty"`
	Status           string     `json:"status"`
	NotesProcessed   int32      `json:"notes_processed"`
	MarksProcessed   int32      `json:"marks_processed"`
	SessionsExported int32      `json:"sessions_exported"`
	Provider         string     `json:"provider,omitempty"`
	Model            string     `json:"model,omitempty"`
	Error            string     `json:"error,omitempty"`
}

// DreamingHistory holds the cutoff timestamp and recent runs for one memory_store.
type DreamingHistory struct {
	LastCutoffAt *time.Time    `json:"last_cutoff_at,omitempty"`
	Runs         []DreamingRun `json:"runs"`
}

// SessionService is called by session layers (agent, agentconversation, issue) during turn
// preparation and session deletion. It has no knowledge of session sources or delegation rules.
type SessionService interface {
	PrepareTurn(ctx context.Context, input *PrepareTurnInput) (PrepareTurnOutput, error)
	DeleteSession(ctx context.Context, sessionID string)
}

// BrowseService exposes read-only store inspection and dreaming settings/runs for the UI.
type BrowseService interface {
	ListStores(ctx context.Context) ([]StoreSummary, error)
	ListFiles(ctx context.Context, ref StoreRef) (root string, files []FileEntry, err error)
	ReadFile(ctx context.Context, ref StoreRef, relPath string) (FileContent, error)
	GetSettings(ctx context.Context) (Settings, error)
	UpdateSettings(ctx context.Context, settings Settings) (Settings, error)
	ListDreamingRuns(ctx context.Context, ref StoreRef) (DreamingHistory, error)
	RunDreaming(ctx context.Context, ref *StoreRef) (int32, error)
}

// ToolService handles the unauthenticated local MCP `memory_mark` call (M29).
type ToolService interface {
	Mark(ctx context.Context, sessionID string, ownerKind OwnerKind, reason string) (MarkResult, error)
}
