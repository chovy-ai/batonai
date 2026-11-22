package agentimpl

import (
	"context"
	"fmt"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/biz/agent"
)

// GetMemoryIndex returns the current memory index and its absolute directory.
func (s *Service) GetMemoryIndex(ctx context.Context, agentID string) (agent.MemoryIndex, error) {
	id, _, err := s.memoryAgent(ctx, agent.MemoryAccess{AgentID: agentID}, false)
	if err != nil {
		return agent.MemoryIndex{}, err
	}
	index, err := s.memory.ReadIndex(ctx, id)
	if err != nil {
		return agent.MemoryIndex{}, memoryFault(err)
	}
	return agent.MemoryIndex{Index: index, Root: s.memory.Root(id)}, nil
}

// WriteMemoryDocument edits an existing entry, with a version check when supplied.
func (s *Service) WriteMemoryDocument(ctx context.Context, agentID, path, document string, expectedUpdatedAt *time.Time) (agent.MemoryEntry, error) {
	id, source, err := s.memoryAgent(ctx, agent.MemoryAccess{AgentID: agentID}, true)
	if err != nil {
		return agent.MemoryEntry{}, err
	}
	fields, err := s.memory.ParseDocument(document)
	if err != nil {
		return agent.MemoryEntry{}, fmt.Errorf("parse memory document: %w: %w", agent.ErrInvalidMemory, err)
	}
	return s.writeMemory(ctx, id, source, &agent.MemoryWrite{
		Path: path, Title: fields.Title, Description: fields.Description, Body: fields.Body,
		Update: true, ExpectedUpdatedAt: expectedUpdatedAt,
	})
}
