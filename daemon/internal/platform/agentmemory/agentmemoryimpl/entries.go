package agentmemoryimpl

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"strings"
	"time"

	"gopkg.in/yaml.v3"

	"github.com/chovy-ai/batonai/daemon/internal/platform/agentmemory"
)

// Read returns an entry at a canonical path.
func (s *Service) Read(_ context.Context, id, path string) (agentmemory.Entry, error) {
	defer s.lock(id)()
	return s.read(id, path)
}

func (s *Service) read(id, path string) (agentmemory.Entry, error) {
	target, err := s.memoryPath(id, path)
	if err != nil {
		return agentmemory.Entry{}, err
	}
	return readEntry(target, path)
}

func readEntry(target, path string) (agentmemory.Entry, error) {
	data, err := readFile(target)
	if err != nil {
		return agentmemory.Entry{}, err
	}
	if !bytes.HasPrefix(data, []byte("---\n")) {
		return agentmemory.Entry{}, errors.New("memory entry lacks frontmatter")
	}
	header, body, found := bytes.Cut(data[4:], []byte("\n---\n"))
	if !found {
		return agentmemory.Entry{}, errors.New("memory entry has incomplete frontmatter")
	}
	entry := agentmemory.Entry{Path: path, Body: string(body)}
	if err := yaml.Unmarshal(header, &entry); err != nil {
		return agentmemory.Entry{}, fmt.Errorf("decode memory frontmatter: %w", err)
	}
	return entry, nil
}

func readFile(target string) ([]byte, error) {
	file, err := os.OpenRoot(filepath.Dir(target))
	if errors.Is(err, os.ErrNotExist) {
		return nil, agentmemory.ErrNotFound
	}
	if err != nil {
		return nil, fmt.Errorf("open memory directory: %w", err)
	}
	data, err := readRegular(file, filepath.Base(target))
	if err := errors.Join(err, file.Close()); err != nil {
		return nil, fmt.Errorf("read memory file: %w", err)
	}
	return data, nil
}

func readRegular(root *os.Root, name string) ([]byte, error) {
	info, err := root.Lstat(name)
	if errors.Is(err, os.ErrNotExist) {
		return nil, agentmemory.ErrNotFound
	}
	if err != nil {
		return nil, fmt.Errorf("inspect memory file: %w", err)
	}
	if !info.Mode().IsRegular() {
		return nil, agentmemory.ErrPath
	}
	data, err := root.ReadFile(name)
	if err != nil {
		return nil, fmt.Errorf("read regular memory file: %w", err)
	}
	return data, nil
}

// List returns entries and their frontmatter in path order.
func (s *Service) List(ctx context.Context, id string) ([]agentmemory.Entry, error) {
	defer s.lock(id)()
	return s.entries(ctx, id)
}

func (s *Service) entries(ctx context.Context, id string) ([]agentmemory.Entry, error) {
	root, err := s.memoryPath(id, "")
	if err != nil {
		return nil, err
	}
	var entries []agentmemory.Entry
	err = walkEntries(ctx, root, func(path, rel string) error {
		entry, err := readEntry(path, rel)
		if err != nil {
			return err
		}
		entries = append(entries, entry)
		return nil
	})
	return entries, err
}

func walkEntries(ctx context.Context, root string, collect func(string, string) error) error {
	err := filepath.WalkDir(root, func(path string, d fs.DirEntry, err error) error {
		if err != nil {
			return err
		}
		if err := ctx.Err(); err != nil {
			return fmt.Errorf("walk cancelled: %w", err)
		}
		if path == root {
			return nil
		}
		if strings.HasPrefix(d.Name(), ".") && d.IsDir() {
			return filepath.SkipDir
		}
		if !d.Type().IsRegular() || d.Name() == "MEMORY.md" || filepath.Ext(d.Name()) != ".md" {
			return nil
		}
		rel, err := filepath.Rel(root, path)
		if err != nil {
			return fmt.Errorf("resolve memory entry path: %w", err)
		}
		return collect(path, filepath.ToSlash(rel))
	})
	if err != nil && !errors.Is(err, os.ErrNotExist) {
		return fmt.Errorf("walk memory entries: %w", err)
	}
	return nil
}

// Write creates or updates one entry and advances its optimistic version.
func (s *Service) Write(ctx context.Context, id string, request *agentmemory.Write) (agentmemory.Entry, error) {
	defer s.lock(id)()
	entry := request.Entry
	target, err := s.memoryPath(id, entry.Path)
	if err != nil {
		return agentmemory.Entry{}, err
	}
	if err := s.prepareWrite(request, &entry, target); err != nil {
		return agentmemory.Entry{}, err
	}
	header, err := yaml.Marshal(&entry)
	if err != nil {
		return agentmemory.Entry{}, fmt.Errorf("encode memory frontmatter: %w", err)
	}
	if err := atomicWrite(target, []byte("---\n"+string(header)+"---\n"+entry.Body)); err != nil {
		return agentmemory.Entry{}, err
	}
	s.refresh(ctx, id)
	return entry, nil
}

func (s *Service) prepareWrite(request *agentmemory.Write, entry *agentmemory.Entry, target string) error {
	old, err := readEntry(target, entry.Path)
	switch {
	case err != nil && !errors.Is(err, agentmemory.ErrNotFound):
		return err
	case err == nil && !request.Update:
		return agentmemory.ErrExists
	case err != nil && request.Update:
		return err
	case request.ExpectedUpdatedAt != nil && !old.UpdatedAt.Equal(*request.ExpectedUpdatedAt):
		return agentmemory.ErrConflict
	}
	now := s.clock.Now().UTC().Truncate(time.Millisecond)
	entry.CreatedAt, entry.UpdatedAt = now, now
	if request.Update {
		entry.CreatedAt = old.CreatedAt
		if !now.After(old.UpdatedAt) {
			entry.UpdatedAt = old.UpdatedAt.Add(time.Millisecond)
		}
	}
	return nil
}
