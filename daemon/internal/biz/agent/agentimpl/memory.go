package agentimpl

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"regexp"
	"strings"
	"unicode/utf8"

	"github.com/chovy-ai/batonai/daemon/internal/biz/agent"
	"github.com/chovy-ai/batonai/daemon/internal/platform/agentmemory"
)

const memoryLimit = 8192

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
		return "", agent.ErrInvalidMemoryPath
	}
	return strings.TrimSuffix(value, ".md") + ".md", nil
}

func memoryFault(err error) error {
	switch {
	case errors.Is(err, agentmemory.ErrNotFound):
		return fmt.Errorf("%w: %w", agent.ErrMemoryNotFound, err)
	case errors.Is(err, agentmemory.ErrExists):
		return fmt.Errorf("%w: %w", agent.ErrMemoryExists, err)
	case errors.Is(err, agentmemory.ErrConflict):
		return fmt.Errorf("%w: %w", agent.ErrMemoryConflict, err)
	case errors.Is(err, agentmemory.ErrPath):
		return fmt.Errorf("%w: %w", agent.ErrInvalidMemoryPath, err)
	case err != nil:
		return fmt.Errorf("access agent memory: %w", err)
	default:
		return nil
	}
}

func (s *Service) memoryAgent(ctx context.Context, access agent.MemoryAccess, write bool) (id, source string, err error) {
	if access.Tool {
		if access.SessionID == "" || !s.credentials.Verify(access.SessionID, access.Token) {
			return "", "", agent.ErrInvalidMemoryToken
		}
		session, err := s.queries(ctx).GetAgentSessionByID(ctx, access.SessionID)
		switch {
		case errors.Is(err, sql.ErrNoRows):
			return "", "", agent.ErrInvalidMemoryToken
		case err != nil:
			return "", "", fmt.Errorf("read memory tool session: %w", err)
		}
		id, source = session.AgentID, session.ID
	} else {
		id, source = access.AgentID, "user"
	}
	row, err := readAgentRow(ctx, s.queries(ctx), id)
	if err != nil {
		return "", "", err
	}
	if write && row.ArchivedAt.Valid {
		return "", "", agent.ErrAgentArchived
	}
	return id, source, nil
}

// ListMemory lists entry metadata for one agent.
func (s *Service) ListMemory(ctx context.Context, access agent.MemoryAccess) ([]agent.MemoryEntry, error) {
	id, _, err := s.memoryAgent(ctx, access, false)
	if err != nil {
		return nil, err
	}
	entries, err := s.memory.List(ctx, id)
	for i := range entries {
		entries[i].Body = ""
		entries[i].Document = ""
	}
	return entries, memoryFault(err)
}

// ReadMemory returns one entry with its body.
func (s *Service) ReadMemory(ctx context.Context, access agent.MemoryAccess, path string) (agent.MemoryEntry, error) {
	id, _, err := s.memoryAgent(ctx, access, false)
	if err != nil {
		return agent.MemoryEntry{}, err
	}
	path, err = memoryPath(path)
	if err != nil {
		return agent.MemoryEntry{}, err
	}
	entry, err := s.memory.Read(ctx, id, path)
	return entry, memoryFault(err)
}

// SearchMemory matches memory entries by their metadata and bodies.
func (s *Service) SearchMemory(ctx context.Context, access agent.MemoryAccess, query string) ([]agent.MemoryHit, error) {
	id, _, err := s.memoryAgent(ctx, access, false)
	if err != nil {
		return nil, err
	}
	query = strings.TrimSpace(query)
	if query == "" {
		return nil, agent.ErrInvalidMemory
	}
	hits, err := s.memory.Search(ctx, id, query)
	return hits, memoryFault(err)
}

// WriteMemory validates and saves an entry, recording the authenticated source.
func (s *Service) WriteMemory(ctx context.Context, access agent.MemoryAccess, input *agent.MemoryWrite) (agent.MemoryEntry, error) {
	id, source, err := s.memoryAgent(ctx, access, true)
	if err != nil {
		return agent.MemoryEntry{}, err
	}
	return s.writeMemory(ctx, id, source, input)
}

func (s *Service) writeMemory(ctx context.Context, id, source string, input *agent.MemoryWrite) (agent.MemoryEntry, error) {
	write, err := memoryWrite(source, input)
	if err != nil {
		return agent.MemoryEntry{}, err
	}
	entry, err := s.memory.Write(ctx, id, &write)
	return entry, memoryFault(err)
}

func memoryWrite(source string, input *agent.MemoryWrite) (agentmemory.Write, error) {
	path, err := memoryPath(input.Path)
	if err != nil {
		return agentmemory.Write{}, err
	}
	title, description := strings.TrimSpace(input.Title), strings.TrimSpace(input.Description)
	if !validMemoryLine(title, 100) || !validMemoryLine(description, 200) ||
		!utf8.ValidString(input.Body) || strings.TrimSpace(input.Body) == "" ||
		(input.ExpectedUpdatedAt != nil && !input.Update) {
		return agentmemory.Write{}, agent.ErrInvalidMemory
	}
	if len(input.Body) > memoryLimit {
		return agentmemory.Write{}, agent.ErrMemoryTooLarge
	}
	entry := agentmemory.Entry{Path: path, Title: title, Description: description, Body: input.Body, Source: source}
	return agentmemory.Write{Entry: entry, Update: input.Update, ExpectedUpdatedAt: input.ExpectedUpdatedAt}, nil
}

func validMemoryLine(value string, limit int) bool {
	return value != "" && utf8.ValidString(value) && !strings.ContainsAny(value, "\r\n") && utf8.RuneCountInString(value) <= limit
}

// DeleteMemory moves an entry to the agent's trash.
func (s *Service) DeleteMemory(ctx context.Context, access agent.MemoryAccess, path string) error {
	id, _, err := s.memoryAgent(ctx, access, true)
	if err != nil {
		return err
	}
	path, err = memoryPath(path)
	if err != nil {
		return err
	}
	_, err = s.memory.Delete(ctx, id, path)
	return memoryFault(err)
}

// ListTrash lists recoverable entries.
func (s *Service) ListTrash(ctx context.Context, id string) ([]agent.TrashEntry, error) {
	if _, err := readAgentRow(ctx, s.queries(ctx), id); err != nil {
		return nil, err
	}
	entries, err := s.memory.ListTrash(ctx, id)
	return entries, memoryFault(err)
}

// ReadTrash returns a recoverable entry.
func (s *Service) ReadTrash(ctx context.Context, id, path string) (agent.MemoryEntry, error) {
	if _, err := readAgentRow(ctx, s.queries(ctx), id); err != nil {
		return agent.MemoryEntry{}, err
	}
	if err := validateTrashPath(path); err != nil {
		return agent.MemoryEntry{}, err
	}
	entry, err := s.memory.ReadTrash(ctx, id, path)
	return entry, memoryFault(err)
}

// RestoreMemory restores an entry to an unoccupied original path.
func (s *Service) RestoreMemory(ctx context.Context, id, path string) (agent.MemoryEntry, error) {
	if _, _, err := s.memoryAgent(ctx, agent.MemoryAccess{AgentID: id}, true); err != nil {
		return agent.MemoryEntry{}, err
	}
	if err := validateTrashPath(path); err != nil {
		return agent.MemoryEntry{}, err
	}
	entry, err := s.memory.Restore(ctx, id, path)
	return entry, memoryFault(err)
}

func validateTrashPath(path string) error {
	_, original, _ := strings.Cut(path, "/")
	canonical, err := memoryPath(original)
	if err != nil || original != canonical {
		return agent.ErrInvalidMemoryPath
	}
	return nil
}

// ClearMemory moves all active entries into trash.
func (s *Service) ClearMemory(ctx context.Context, id string) error {
	if _, _, err := s.memoryAgent(ctx, agent.MemoryAccess{AgentID: id}, true); err != nil {
		return err
	}
	return memoryFault(s.memory.Clear(ctx, id))
}
