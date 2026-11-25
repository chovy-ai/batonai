// Package memory implements agent long-term memory rules, document parsing, and session context snapshots.
package memory

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"regexp"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agent/contract"
)

const memoryLimit = 8192

// StoreWrite passes a validated entry and optional optimistic version check to Store.
type StoreWrite struct {
	Entry             contract.MemoryEntry
	Update            bool
	ExpectedUpdatedAt *time.Time
}

// Store persists per-agent memory entries, trash, and per-session frozen index snapshots.
type Store interface {
	Root(agentID string) string
	ReadIndex(ctx context.Context, agentID string) (string, error)
	ParseDocument(document string) (contract.MemoryEntry, error)
	List(ctx context.Context, agentID string) ([]contract.MemoryEntry, error)
	Read(ctx context.Context, agentID, path string) (contract.MemoryEntry, error)
	Search(ctx context.Context, agentID, query string) ([]contract.MemoryHit, error)
	Write(ctx context.Context, agentID string, write *StoreWrite) (contract.MemoryEntry, error)
	Delete(ctx context.Context, agentID, path string) (string, error)
	ListTrash(ctx context.Context, agentID string) ([]contract.TrashEntry, error)
	ReadTrash(ctx context.Context, agentID, path string) (contract.MemoryEntry, error)
	Restore(ctx context.Context, agentID, path string) (contract.MemoryEntry, error)
	Clear(ctx context.Context, agentID string) error
	ReadSnapshot(ctx context.Context, agentID, sessionID string) ([]byte, error)
	WriteSnapshot(ctx context.Context, agentID, sessionID string, data []byte) error
	ReplaceSnapshot(ctx context.Context, agentID, sessionID string, data []byte) error
	DeleteSnapshot(ctx context.Context, agentID, sessionID string) error
}

// TokenVerifier validates signed session tokens used by the memory MCP tool route.
type TokenVerifier interface {
	Verify(sessionID, token string) bool
}

// SessionLookup resolves the owning agent ID for a session-authenticated memory tool request.
type SessionLookup interface {
	GetAgentIDBySessionID(ctx context.Context, sessionID string) (string, error)
}

// AgentLookup verifies agent existence and archival state.
type AgentLookup interface {
	GetAgentStatus(ctx context.Context, agentID string) (archived bool, err error)
}

// Manager enforces memory path, size, authentication, and context snapshot policies.
type Manager struct {
	store    Store
	tokens   TokenVerifier
	sessions SessionLookup
	agents   AgentLookup
	logger   *slog.Logger
}

var _ contract.MemoryService = (*Manager)(nil)

// New constructs a Manager domain service.
func New(store Store, tokens TokenVerifier, sessions SessionLookup, agents AgentLookup, logger *slog.Logger) *Manager {
	return &Manager{
		store: store, tokens: tokens, sessions: sessions, agents: agents, logger: logger.With("module", "agent"),
	}
}

// ListMemory lists entry metadata for one agent.
func (m *Manager) ListMemory(ctx context.Context, access contract.MemoryAccess) ([]contract.MemoryEntry, error) {
	id, _, err := m.memoryAgent(ctx, access, false)
	if err != nil {
		return nil, err
	}
	entries, err := m.store.List(ctx, id)
	if err != nil {
		return nil, fmt.Errorf("list agent memory: %w", err)
	}
	for i := range entries {
		entries[i].Body = ""
		entries[i].Document = ""
	}
	return entries, nil
}

// ReadMemory returns one entry with its body.
func (m *Manager) ReadMemory(ctx context.Context, access contract.MemoryAccess, path string) (contract.MemoryEntry, error) {
	id, _, err := m.memoryAgent(ctx, access, false)
	if err != nil {
		return contract.MemoryEntry{}, err
	}
	path, err = memoryPath(path)
	if err != nil {
		return contract.MemoryEntry{}, err
	}
	entry, err := m.store.Read(ctx, id, path)
	if err != nil {
		return contract.MemoryEntry{}, fmt.Errorf("read agent memory: %w", err)
	}
	return entry, nil
}

// SearchMemory matches memory entries by their metadata and bodies.
func (m *Manager) SearchMemory(ctx context.Context, access contract.MemoryAccess, query string) ([]contract.MemoryHit, error) {
	id, _, err := m.memoryAgent(ctx, access, false)
	if err != nil {
		return nil, err
	}
	query = strings.TrimSpace(query)
	if query == "" {
		return nil, contract.ErrInvalidMemory
	}
	hits, err := m.store.Search(ctx, id, query)
	if err != nil {
		return nil, fmt.Errorf("search agent memory: %w", err)
	}
	return hits, nil
}

// WriteMemory validates and saves an entry, recording the authenticated source.
func (m *Manager) WriteMemory(ctx context.Context, access contract.MemoryAccess, input *contract.MemoryWrite) (contract.MemoryEntry, error) {
	id, source, err := m.memoryAgent(ctx, access, true)
	if err != nil {
		return contract.MemoryEntry{}, err
	}
	return m.writeMemory(ctx, id, source, input)
}

// DeleteMemory moves an entry to the agent's trash.
func (m *Manager) DeleteMemory(ctx context.Context, access contract.MemoryAccess, path string) error {
	id, _, err := m.memoryAgent(ctx, access, true)
	if err != nil {
		return err
	}
	path, err = memoryPath(path)
	if err != nil {
		return err
	}
	if _, err := m.store.Delete(ctx, id, path); err != nil {
		return fmt.Errorf("delete agent memory: %w", err)
	}
	return nil
}

// ListTrash lists recoverable entries.
func (m *Manager) ListTrash(ctx context.Context, id string) ([]contract.TrashEntry, error) {
	if _, err := m.agents.GetAgentStatus(ctx, id); err != nil {
		return nil, fmt.Errorf("read agent %q: %w", id, err)
	}
	entries, err := m.store.ListTrash(ctx, id)
	if err != nil {
		return nil, fmt.Errorf("list agent memory trash: %w", err)
	}
	return entries, nil
}

// ReadTrash returns a recoverable entry.
func (m *Manager) ReadTrash(ctx context.Context, id, path string) (contract.MemoryEntry, error) {
	if _, err := m.agents.GetAgentStatus(ctx, id); err != nil {
		return contract.MemoryEntry{}, fmt.Errorf("read agent %q: %w", id, err)
	}
	if err := validateTrashPath(path); err != nil {
		return contract.MemoryEntry{}, err
	}
	entry, err := m.store.ReadTrash(ctx, id, path)
	if err != nil {
		return contract.MemoryEntry{}, fmt.Errorf("read agent memory trash: %w", err)
	}
	return entry, nil
}

// RestoreMemory restores an entry to an unoccupied original path.
func (m *Manager) RestoreMemory(ctx context.Context, id, path string) (contract.MemoryEntry, error) {
	if _, _, err := m.memoryAgent(ctx, contract.MemoryAccess{AgentID: id}, true); err != nil {
		return contract.MemoryEntry{}, err
	}
	if err := validateTrashPath(path); err != nil {
		return contract.MemoryEntry{}, err
	}
	entry, err := m.store.Restore(ctx, id, path)
	if err != nil {
		return contract.MemoryEntry{}, fmt.Errorf("restore agent memory: %w", err)
	}
	return entry, nil
}

// ClearMemory moves all active entries into trash.
func (m *Manager) ClearMemory(ctx context.Context, id string) error {
	if _, _, err := m.memoryAgent(ctx, contract.MemoryAccess{AgentID: id}, true); err != nil {
		return err
	}
	if err := m.store.Clear(ctx, id); err != nil {
		return fmt.Errorf("clear agent memory: %w", err)
	}
	return nil
}

func (m *Manager) memoryAgent(ctx context.Context, access contract.MemoryAccess, write bool) (id, source string, err error) {
	if access.Tool {
		if access.SessionID == "" || !m.tokens.Verify(access.SessionID, access.Token) {
			return "", "", contract.ErrInvalidMemoryToken
		}
		agentID, err := m.sessions.GetAgentIDBySessionID(ctx, access.SessionID)
		switch {
		case errors.Is(err, contract.ErrSessionNotFound):
			return "", "", contract.ErrInvalidMemoryToken
		case err != nil:
			return "", "", fmt.Errorf("read memory tool session: %w", err)
		}
		id, source = agentID, access.SessionID
	} else {
		id, source = access.AgentID, "user"
	}
	archived, err := m.agents.GetAgentStatus(ctx, id)
	if err != nil {
		return "", "", fmt.Errorf("read agent %q: %w", id, err)
	}
	if write && archived {
		return "", "", contract.ErrAgentArchived
	}
	return id, source, nil
}

func (m *Manager) writeMemory(ctx context.Context, id, source string, input *contract.MemoryWrite) (contract.MemoryEntry, error) {
	write, err := memoryWrite(source, input)
	if err != nil {
		return contract.MemoryEntry{}, err
	}
	entry, err := m.store.Write(ctx, id, &write)
	if err != nil {
		return contract.MemoryEntry{}, fmt.Errorf("write agent memory: %w", err)
	}
	return entry, nil
}

func memoryWrite(source string, input *contract.MemoryWrite) (StoreWrite, error) {
	path, err := memoryPath(input.Path)
	if err != nil {
		return StoreWrite{}, err
	}
	title, description := strings.TrimSpace(input.Title), strings.TrimSpace(input.Description)
	if !validMemoryLine(title, 100) || !validMemoryLine(description, 200) ||
		!utf8.ValidString(input.Body) || strings.TrimSpace(input.Body) == "" ||
		(input.ExpectedUpdatedAt != nil && !input.Update) {
		return StoreWrite{}, contract.ErrInvalidMemory
	}
	if len(input.Body) > memoryLimit {
		return StoreWrite{}, contract.ErrMemoryTooLarge
	}
	entry := contract.MemoryEntry{Path: path, Title: title, Description: description, Body: input.Body, Source: source}
	return StoreWrite{Entry: entry, Update: input.Update, ExpectedUpdatedAt: input.ExpectedUpdatedAt}, nil
}

func memoryPath(value string) (string, error) {
	category, slug, ok := strings.Cut(value, "/")
	switch category {
	case "feedback", "reference":
	case "project":
		slug, ok = strings.CutPrefix(slug, "general/")
	default:
		ok = false
	}
	name := strings.TrimSuffix(slug, ".md")
	valid, err := regexp.MatchString(`^[a-z0-9][a-z0-9-]{0,63}$`, name)
	if err != nil {
		return "", fmt.Errorf("match memory slug: %w", err)
	}
	if !ok || !valid {
		return "", contract.ErrInvalidMemoryPath
	}
	return strings.TrimSuffix(value, ".md") + ".md", nil
}

func validMemoryLine(value string, limit int) bool {
	return value != "" && utf8.ValidString(value) && !strings.ContainsAny(value, "\r\n") && utf8.RuneCountInString(value) <= limit
}

func validateTrashPath(path string) error {
	_, original, _ := strings.Cut(path, "/")
	canonical, err := memoryPath(original)
	if err != nil || original != canonical {
		return contract.ErrInvalidMemoryPath
	}
	return nil
}
