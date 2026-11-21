package agentmemoryimpl

import (
	"context"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/platform/agentmemory"
)

const trashTime = "20060102T150405.000000000Z"

func trashParts(path string) (string, time.Time, error) {
	batch, original, found := strings.Cut(path, "/")
	if !found || len(batch) < len(trashTime) {
		return "", time.Time{}, agentmemory.ErrPath
	}
	deleted, err := time.Parse(trashTime, batch[:len(trashTime)])
	if err != nil {
		return "", time.Time{}, fmt.Errorf("parse memory trash date: %w: %w", agentmemory.ErrPath, err)
	}
	return original, deleted, nil
}

// Delete moves an entry to a fresh trash batch.
func (s *Service) Delete(ctx context.Context, id, path string) (string, error) {
	defer s.lock(id)()
	if _, err := s.read(id, path); err != nil {
		return "", err
	}
	batch, err := s.newBatch(id)
	if err != nil {
		return "", err
	}
	if err := s.move(id, path, ".trash/"+batch+"/"+path); err != nil {
		return "", err
	}
	s.refresh(ctx, id)
	return batch + "/" + path, nil
}

func (s *Service) newBatch(id string) (string, error) {
	parent, err := s.memoryPath(id, ".trash")
	if err != nil {
		return "", err
	}
	if err := os.MkdirAll(parent, 0o700); err != nil {
		return "", fmt.Errorf("create memory trash: %w", err)
	}
	batch, err := os.MkdirTemp(parent, s.clock.Now().UTC().Format(trashTime)+"-")
	if err != nil {
		return "", fmt.Errorf("create memory trash batch: %w", err)
	}
	return filepath.Base(batch), nil
}

func (s *Service) move(id, from, to string) error {
	source, err := s.memoryPath(id, from)
	if err != nil {
		return err
	}
	target, err := s.memoryPath(id, to)
	if err != nil {
		return err
	}
	if err := os.MkdirAll(filepath.Dir(target), 0o700); err != nil {
		return fmt.Errorf("create memory entry destination: %w", err)
	}
	if err := os.Rename(source, target); err != nil {
		if errors.Is(err, os.ErrNotExist) {
			return agentmemory.ErrNotFound
		}
		return fmt.Errorf("move memory entry: %w", err)
	}
	return nil
}

// ListTrash enumerates entries in all retained batches.
func (s *Service) ListTrash(ctx context.Context, id string) ([]agentmemory.TrashEntry, error) {
	defer s.lock(id)()
	root, err := s.memoryPath(id, ".trash")
	if err != nil {
		return nil, err
	}
	var entries []agentmemory.TrashEntry
	err = walkEntries(ctx, root, func(path, rel string) error {
		original, deleted, err := trashParts(rel)
		if err != nil {
			return err
		}
		entry, err := readEntry(path, original)
		if err != nil {
			return err
		}
		entries = append(entries, agentmemory.TrashEntry{
			TrashPath: rel, OriginalPath: original, Title: entry.Title, DeletedAt: deleted,
		})
		return nil
	})
	return entries, err
}

// ReadTrash reads a previously deleted entry.
func (s *Service) ReadTrash(_ context.Context, id, path string) (agentmemory.Entry, error) {
	defer s.lock(id)()
	return s.readTrash(id, path)
}

func (s *Service) readTrash(id, path string) (agentmemory.Entry, error) {
	original, _, err := trashParts(path)
	if err != nil {
		return agentmemory.Entry{}, err
	}
	target, err := s.memoryPath(id, ".trash/"+path)
	if err != nil {
		return agentmemory.Entry{}, err
	}
	return readEntry(target, original)
}

// Restore moves an entry back to its original path if it is free.
func (s *Service) Restore(ctx context.Context, id, path string) (agentmemory.Entry, error) {
	defer s.lock(id)()
	entry, err := s.readTrash(id, path)
	if err != nil {
		return agentmemory.Entry{}, err
	}
	target, err := s.memoryPath(id, entry.Path)
	if err != nil {
		return agentmemory.Entry{}, err
	}
	if _, err := os.Lstat(target); err == nil {
		return agentmemory.Entry{}, agentmemory.ErrConflict
	} else if !errors.Is(err, os.ErrNotExist) {
		return agentmemory.Entry{}, fmt.Errorf("check memory restore destination: %w", err)
	}
	if err := s.move(id, ".trash/"+path, entry.Path); err != nil {
		return agentmemory.Entry{}, err
	}
	s.refresh(ctx, id)
	return entry, nil
}

// Clear moves all current entries into one trash batch.
func (s *Service) Clear(ctx context.Context, id string) error {
	defer s.lock(id)()
	entries, err := s.entries(ctx, id)
	if err != nil || len(entries) == 0 {
		return err
	}
	batch, err := s.newBatch(id)
	if err != nil {
		return err
	}
	var moved []string
	for i := range entries {
		entry := &entries[i]
		if err := s.move(id, entry.Path, ".trash/"+batch+"/"+entry.Path); err != nil {
			for _, path := range moved {
				err = errors.Join(err, s.move(id, ".trash/"+batch+"/"+path, path))
			}
			s.refresh(ctx, id)
			return err
		}
		moved = append(moved, entry.Path)
	}
	s.refresh(ctx, id)
	return nil
}

func (s *Service) prune(ctx context.Context) error {
	agents, err := os.ReadDir(filepath.Join(s.data, "agents"))
	if errors.Is(err, os.ErrNotExist) {
		return nil
	}
	if err != nil {
		return fmt.Errorf("list agent memory roots: %w", err)
	}
	cutoff := s.clock.Now().Add(-retention)
	var result error
	for _, dir := range agents {
		if ctx.Err() != nil {
			break
		}
		if dir.IsDir() {
			result = errors.Join(result, s.pruneAgent(dir.Name(), cutoff))
		}
	}
	return result
}

func (s *Service) pruneAgent(id string, cutoff time.Time) error {
	defer s.lock(id)()
	root, err := s.memoryPath(id, ".trash")
	if err != nil {
		return err
	}
	batches, err := os.ReadDir(root)
	if errors.Is(err, os.ErrNotExist) {
		return nil
	}
	if err != nil {
		return fmt.Errorf("list memory trash batches: %w", err)
	}
	var result error
	for _, batch := range batches {
		_, date, err := trashParts(batch.Name() + "/.")
		if batch.IsDir() && err == nil && date.Before(cutoff) {
			if err := os.RemoveAll(filepath.Join(root, batch.Name())); err != nil {
				result = errors.Join(result, fmt.Errorf("remove expired memory trash: %w", err))
			}
		}
	}
	return result
}
