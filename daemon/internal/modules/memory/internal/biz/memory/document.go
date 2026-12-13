package memory

import (
	"context"
	"fmt"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/modules/memory/contract"
)

// GetMemoryIndex returns the current memory index and its absolute directory.
func (m *Manager) GetMemoryIndex(ctx context.Context, agentID string) (contract.MemoryIndex, error) {
	id, _, err := m.memoryAgent(ctx, contract.MemoryAccess{AgentID: agentID}, false)
	if err != nil {
		return contract.MemoryIndex{}, err
	}
	index, err := m.store.ReadIndex(ctx, id)
	if err != nil {
		return contract.MemoryIndex{}, fmt.Errorf("read memory index: %w", err)
	}
	return contract.MemoryIndex{Index: index, Root: m.store.Root(id)}, nil
}

// WriteMemoryDocument edits an existing entry, with a version check when supplied.
func (m *Manager) WriteMemoryDocument(
	ctx context.Context,
	agentID, path, document string,
	expectedUpdatedAt *time.Time,
) (contract.MemoryEntry, error) {
	id, source, err := m.memoryAgent(ctx, contract.MemoryAccess{AgentID: agentID}, true)
	if err != nil {
		return contract.MemoryEntry{}, err
	}
	fields, err := m.store.ParseDocument(document)
	if err != nil {
		return contract.MemoryEntry{}, fmt.Errorf("parse memory document: %w: %w", contract.ErrInvalidMemory, err)
	}
	return m.writeMemory(ctx, id, source, &contract.MemoryWrite{
		Path: path, Title: fields.Title, Description: fields.Description, Body: fields.Body,
		Update: true, ExpectedUpdatedAt: expectedUpdatedAt,
	})
}
