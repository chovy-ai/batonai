package agentmemoryimpl

import (
	"context"
	"errors"
	"fmt"
	"os"
	"path/filepath"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentmemory"
)

func (s *Service) snapshotPath(id, sessionID string) (string, error) {
	if !component(id) || !component(sessionID) {
		return "", agentmemory.ErrPath
	}
	return safePath(s.data, filepath.Join("agents", id, "sessions", sessionID), "memory_snapshot.json")
}

// ReadSnapshot reads an opaque snapshot prepared by the session owner.
func (s *Service) ReadSnapshot(_ context.Context, id, sessionID string) ([]byte, error) {
	defer s.lock(id)()
	path, err := s.snapshotPath(id, sessionID)
	if err != nil {
		return nil, err
	}
	return readFile(path)
}

// WriteSnapshot atomically stores an opaque snapshot.
func (s *Service) WriteSnapshot(_ context.Context, id, sessionID string, data []byte) error {
	defer s.lock(id)()
	path, err := s.snapshotPath(id, sessionID)
	if err != nil {
		return err
	}
	return atomicWrite(path, data)
}

// ReplaceSnapshot advances a snapshot only if it still belongs to a session.
func (s *Service) ReplaceSnapshot(_ context.Context, id, sessionID string, data []byte) error {
	defer s.lock(id)()
	path, err := s.snapshotPath(id, sessionID)
	if err != nil {
		return err
	}
	if _, err := os.Lstat(path); errors.Is(err, os.ErrNotExist) {
		return agentmemory.ErrNotFound
	} else if err != nil {
		return fmt.Errorf("check session memory snapshot: %w", err)
	}
	return atomicWrite(path, data)
}

// DeleteSnapshot removes the snapshot after its owning session is deleted.
func (s *Service) DeleteSnapshot(_ context.Context, id, sessionID string) error {
	defer s.lock(id)()
	path, err := s.snapshotPath(id, sessionID)
	if err != nil {
		return err
	}
	if err := os.Remove(path); err != nil && !errors.Is(err, os.ErrNotExist) {
		return fmt.Errorf("delete session memory snapshot: %w", err)
	}
	if err := os.Remove(filepath.Dir(path)); err != nil && !errors.Is(err, os.ErrNotExist) {
		return fmt.Errorf("remove session memory snapshot directory: %w", err)
	}
	return nil
}
