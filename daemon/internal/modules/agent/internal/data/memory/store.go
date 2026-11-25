// Package memory adapts infra/agentmemory to the agent module's memory store port.
package memory

import (
	"context"
	"errors"
	"fmt"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentmemory"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agent/contract"
	bizmemory "github.com/chovy-ai/batonai/daemon/internal/modules/agent/internal/biz/memory"
)

// Store wraps infra/agentmemory.Service and translates its errors into module contract errors.
type Store struct {
	service agentmemory.Service
}

var _ bizmemory.Store = (*Store)(nil)

// NewStore constructs a MemoryStore adapter around agentmemory.Service.
func NewStore(service agentmemory.Service) *Store {
	return &Store{service: service}
}

// Root returns the absolute directory for an agent's memory files.
func (s *Store) Root(agentID string) string {
	return s.service.Root(agentID)
}

// ReadIndex reads the complete MEMORY.md file for an agent.
func (s *Store) ReadIndex(ctx context.Context, agentID string) (string, error) {
	index, err := s.service.ReadIndex(ctx, agentID)
	return index, mapError(err)
}

// ParseDocument parses frontmatter metadata and body from a Markdown memory document.
func (s *Store) ParseDocument(document string) (contract.MemoryEntry, error) {
	entry, err := s.service.ParseDocument(document)
	if err != nil {
		return contract.MemoryEntry{}, fmt.Errorf("parse agent memory document: %w", err)
	}
	return entry, nil
}

// List lists all active memory entries for an agent.
func (s *Store) List(ctx context.Context, agentID string) ([]contract.MemoryEntry, error) {
	entries, err := s.service.List(ctx, agentID)
	return entries, mapError(err)
}

// Read reads one active memory entry by canonical path.
func (s *Store) Read(ctx context.Context, agentID, path string) (contract.MemoryEntry, error) {
	entry, err := s.service.Read(ctx, agentID, path)
	return entry, mapError(err)
}

// Search performs full-text search across an agent's memory entries.
func (s *Store) Search(ctx context.Context, agentID, query string) ([]contract.MemoryHit, error) {
	hits, err := s.service.Search(ctx, agentID, query)
	return hits, mapError(err)
}

// Write persists a created or updated memory entry.
func (s *Store) Write(ctx context.Context, agentID string, write *bizmemory.StoreWrite) (contract.MemoryEntry, error) {
	entry, err := s.service.Write(ctx, agentID, &agentmemory.Write{
		Entry: write.Entry, Update: write.Update, ExpectedUpdatedAt: write.ExpectedUpdatedAt,
	})
	return entry, mapError(err)
}

// Delete moves an active entry to trash.
func (s *Store) Delete(ctx context.Context, agentID, path string) (string, error) {
	trashed, err := s.service.Delete(ctx, agentID, path)
	return trashed, mapError(err)
}

// ListTrash lists recoverable entries in an agent's trash.
func (s *Store) ListTrash(ctx context.Context, agentID string) ([]contract.TrashEntry, error) {
	entries, err := s.service.ListTrash(ctx, agentID)
	return entries, mapError(err)
}

// ReadTrash reads a trashed entry document.
func (s *Store) ReadTrash(ctx context.Context, agentID, path string) (contract.MemoryEntry, error) {
	entry, err := s.service.ReadTrash(ctx, agentID, path)
	return entry, mapError(err)
}

// Restore moves a trashed entry back to its original path.
func (s *Store) Restore(ctx context.Context, agentID, path string) (contract.MemoryEntry, error) {
	entry, err := s.service.Restore(ctx, agentID, path)
	return entry, mapError(err)
}

// Clear moves all active entries into trash.
func (s *Store) Clear(ctx context.Context, agentID string) error {
	return mapError(s.service.Clear(ctx, agentID))
}

// ReadSnapshot reads a session's frozen memory index snapshot.
func (s *Store) ReadSnapshot(ctx context.Context, agentID, sessionID string) ([]byte, error) {
	data, err := s.service.ReadSnapshot(ctx, agentID, sessionID)
	return data, mapError(err)
}

// WriteSnapshot writes a session's initial frozen memory index snapshot.
func (s *Store) WriteSnapshot(ctx context.Context, agentID, sessionID string, data []byte) error {
	return mapError(s.service.WriteSnapshot(ctx, agentID, sessionID, data))
}

// ReplaceSnapshot atomically replaces a session's frozen memory index snapshot.
func (s *Store) ReplaceSnapshot(ctx context.Context, agentID, sessionID string, data []byte) error {
	return mapError(s.service.ReplaceSnapshot(ctx, agentID, sessionID, data))
}

// DeleteSnapshot deletes a session's frozen memory index snapshot.
func (s *Store) DeleteSnapshot(ctx context.Context, agentID, sessionID string) error {
	return mapError(s.service.DeleteSnapshot(ctx, agentID, sessionID))
}

func mapError(err error) error {
	switch {
	case errors.Is(err, agentmemory.ErrNotFound):
		return fmt.Errorf("%w: %w", contract.ErrMemoryNotFound, err)
	case errors.Is(err, agentmemory.ErrExists):
		return fmt.Errorf("%w: %w", contract.ErrMemoryExists, err)
	case errors.Is(err, agentmemory.ErrConflict):
		return fmt.Errorf("%w: %w", contract.ErrMemoryConflict, err)
	case errors.Is(err, agentmemory.ErrPath):
		return fmt.Errorf("%w: %w", contract.ErrInvalidMemoryPath, err)
	case err != nil:
		return fmt.Errorf("access agent memory: %w", err)
	default:
		return nil
	}
}
