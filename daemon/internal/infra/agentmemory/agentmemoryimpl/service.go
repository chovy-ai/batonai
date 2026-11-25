// Package agentmemoryimpl owns memory files, search indexes, snapshots and trash retention.
package agentmemoryimpl

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"

	"github.com/goforj/wire"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentmemory"
	"github.com/chovy-ai/batonai/daemon/internal/shared/clock"
	"github.com/chovy-ai/batonai/daemon/internal/shared/home"
	"github.com/chovy-ai/batonai/daemon/internal/shared/lifecycle"
)

// Service owns the memory files under one daemon data directory.
type Service struct {
	data   string
	clock  clock.Clock
	logger *slog.Logger
	mu     sync.Mutex
	locks  map[string]*agentLock
}

type agentLock struct {
	sync.Mutex
	refs int
}

var (
	_ agentmemory.Service = (*Service)(nil)
	_ lifecycle.Runner    = (*Service)(nil)
)

// ProviderSet binds memory storage.
var ProviderSet = wire.NewSet(New, wire.Bind(new(agentmemory.Service), new(*Service)))

// New prepares memory storage without opening files.
func New(paths home.Paths, clk clock.Clock, logger *slog.Logger) *Service {
	return &Service{data: paths.Data(), clock: clk, logger: logger.With("module", "agentmemory"), locks: make(map[string]*agentLock)}
}

// Root returns the path advertised in the model's memory instructions.
func (s *Service) Root(agentID string) string {
	return filepath.Join(s.data, "agents", agentID, "memory")
}

const retention = 30 * 24 * time.Hour

// Running prunes expired trash on startup and daily until shutdown.
func (s *Service) Running(ctx context.Context) error {
	for ctx.Err() == nil {
		if err := s.prune(ctx); err != nil {
			s.logger.WarnContext(ctx, "prune agent memory trash", "error", err)
		}
		timer := s.clock.NewTimer(24 * time.Hour)
		select {
		case <-ctx.Done():
			timer.Stop()
		case <-timer.C():
		}
	}
	return nil
}

func (s *Service) lock(id string) func() {
	s.mu.Lock()
	entry := s.locks[id]
	if entry == nil {
		entry = &agentLock{}
		s.locks[id] = entry
	}
	entry.refs++
	s.mu.Unlock()
	entry.Lock()
	return func() {
		entry.Unlock()
		s.mu.Lock()
		defer s.mu.Unlock()
		entry.refs--
		if entry.refs == 0 {
			delete(s.locks, id)
		}
	}
}

func (s *Service) memoryPath(id, path string) (string, error) {
	if !component(id) {
		return "", agentmemory.ErrPath
	}
	return safePath(s.data, filepath.Join("agents", id, "memory"), path)
}

func component(value string) bool {
	return value != "." && value != "" && filepath.IsLocal(value) && !strings.ContainsAny(value, `/\`)
}

// safePath checks all existing components, even the internal directories.
func safePath(base, prefix, path string) (string, error) {
	if path != "" && (!filepath.IsLocal(path) || filepath.ToSlash(filepath.Clean(path)) != path || strings.Contains(path, `\`)) {
		return "", agentmemory.ErrPath
	}
	target := base
	for part := range strings.SplitSeq(filepath.ToSlash(filepath.Join(prefix, path)), "/") {
		if !component(part) {
			return "", agentmemory.ErrPath
		}
		target = filepath.Join(target, part)
		info, err := os.Lstat(target)
		switch {
		case errors.Is(err, os.ErrNotExist):
		case err != nil:
			return "", fmt.Errorf("inspect memory path: %w", err)
		case info.Mode()&os.ModeSymlink != 0:
			return "", agentmemory.ErrPath
		}
	}
	return target, nil
}

func atomicWrite(path string, data []byte) (err error) {
	if err := os.MkdirAll(filepath.Dir(path), 0o700); err != nil {
		return fmt.Errorf("create memory directory: %w", err)
	}
	file, err := os.CreateTemp(filepath.Dir(path), ".entry-*")
	if err != nil {
		return fmt.Errorf("open temporary memory file: %w", err)
	}
	defer func() {
		if cleanup := os.Remove(file.Name()); cleanup != nil && !errors.Is(cleanup, os.ErrNotExist) {
			err = errors.Join(err, fmt.Errorf("remove temporary memory file: %w", cleanup))
		}
	}()
	_, writeErr := file.Write(data)
	if err := errors.Join(writeErr, file.Close()); err != nil {
		return fmt.Errorf("write temporary memory file: %w", err)
	}
	if err := os.Rename(file.Name(), path); err != nil {
		return fmt.Errorf("replace memory file: %w", err)
	}
	return nil
}
