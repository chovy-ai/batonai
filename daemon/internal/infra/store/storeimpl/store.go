// Package storeimpl owns the database pools, forward migrations and shutdown checkpoint.
package storeimpl

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"log/slog"
	"os"
	"path/filepath"

	"github.com/goforj/wire"

	"github.com/chovy-ai/batonai/daemon/internal/infra/store"
	"github.com/chovy-ai/batonai/daemon/internal/infra/store/migrations"
	"github.com/chovy-ai/batonai/daemon/internal/shared/clock"
	"github.com/chovy-ai/batonai/daemon/internal/shared/lifecycle"
	"github.com/chovy-ai/batonai/daemon/internal/shared/store/migrate"
	"github.com/chovy-ai/batonai/daemon/internal/shared/store/sqlite"
	"github.com/chovy-ai/batonai/shared/handshake"
)

// Location provides the directory for the database and migration backups.
type Location interface{ Data() string }

type retiredDataPaths interface {
	Worktrees() string
	IssueWorkspaces() string
}

// Store owns the pools for one daemon home.
type Store struct {
	location Location
	dir      string
	clock    clock.Clock
	logger   *slog.Logger
	write    *sql.DB
	read     *sql.DB
}

var (
	_ store.Store       = (*Store)(nil)
	_ lifecycle.Starter = (*Store)(nil)
	_ lifecycle.Stopper = (*Store)(nil)
)

// ProviderSet wires the store contracts to one pool owner.
var ProviderSet = wire.NewSet(New, wire.Bind(new(store.Store), new(*Store)), wire.Bind(new(store.TxRunner), new(*Store)))

// New assembles an unopened store and returns its resource cleanup.
func New(location Location, clock clock.Clock, logger *slog.Logger) (*Store, func()) {
	s := &Store{location: location, dir: location.Data(), clock: clock, logger: logger.With("module", "store")}
	return s, s.close
}

// Starting opens the writer, upgrades the database and enables read-only access.
func (s *Store) Starting(ctx context.Context) error {
	path := filepath.Join(s.dir, store.Filename)
	_, statErr := os.Stat(path)
	if statErr != nil && !errors.Is(statErr, os.ErrNotExist) {
		return fmt.Errorf("inspect database file: %w", statErr)
	}
	write, err := sqlite.Open(ctx, path, false)
	if err != nil {
		return databaseError(err)
	}
	write, err = s.upgrade(ctx, path, write, statErr == nil)
	if err != nil {
		if write != nil {
			if closeErr := write.Close(); closeErr != nil {
				s.logger.ErrorContext(ctx, "close failed database startup", "error", closeErr)
			}
		}
		return err
	}
	read, err := sqlite.Open(ctx, path, true)
	if err != nil {
		return databaseError(errors.Join(err, write.Close()))
	}
	s.write, s.read = write, read
	return nil
}

// Stopping checkpoints WAL once callers have stopped using the store.
func (s *Store) Stopping(ctx context.Context, _ error) error {
	var busy, total, done int
	if err := s.write.QueryRowContext(ctx, "PRAGMA wal_checkpoint(TRUNCATE)").Scan(&busy, &total, &done); err != nil {
		return fmt.Errorf("checkpoint daemon database: %w", err)
	}
	if busy != 0 {
		return fmt.Errorf("database checkpoint busy: %d of %d pages written", done, total)
	}
	return nil
}

func (s *Store) upgrade(ctx context.Context, path string, write *sql.DB, existing bool) (*sql.DB, error) {
	files, err := migrate.Read(migrations.Files)
	if err != nil {
		return write, &handshake.ProcessError{Reason: handshake.MigrationFailed, Err: err}
	}
	current, err := migrate.Version(ctx, write)
	if err != nil {
		return write, databaseError(err)
	}
	latest := migrate.Latest(files)
	if current > latest {
		err := fmt.Errorf("database version %d exceeds build version %d: %w", current, latest, migrate.ErrDatabaseNewer)
		return write, &handshake.ProcessError{Reason: handshake.DBNewerThanApp, Err: err}
	}
	if migrate.Retired(current, files) {
		s.logger.WarnContext(ctx, "clearing legacy data from a retired migration history", "version", current, "first", files[0].Version)
		if closeErr := write.Close(); closeErr != nil {
			return nil, &handshake.ProcessError{Reason: handshake.MigrationFailed, Err: fmt.Errorf("close retired database: %w", closeErr)}
		}
		if wipeErr := s.wipeRetiredData(); wipeErr != nil {
			return nil, &handshake.ProcessError{Reason: handshake.MigrationFailed, Err: wipeErr}
		}
		reopened, openErr := sqlite.Open(ctx, path, false)
		if openErr != nil {
			return nil, databaseError(openErr)
		}
		write = reopened
		current = 0
		existing = false
	}
	if existing && current > 0 && current < latest {
		if err := s.backup(ctx, write, current); err != nil {
			return write, &handshake.ProcessError{Reason: handshake.BackupFailed, Err: err}
		}
	}
	if err := migrate.Apply(ctx, write, current, files); err != nil {
		if sqlite.Corrupt(err) {
			return write, databaseError(err)
		}
		return write, &handshake.ProcessError{Reason: handshake.MigrationFailed, Err: err}
	}
	return write, nil
}

// wipeRetiredData removes legacy daemon state per design §12.4 without backups:
// everything under data/ (DB, backups, files/, agents/), worktrees/, and workspaces/issues/,
// while preserving workspace/, tls/, logs/, run/, and config files.
func (s *Store) wipeRetiredData() error {
	if err := os.RemoveAll(s.dir); err != nil {
		return fmt.Errorf("remove retired data directory: %w", err)
	}
	for _, dir := range []string{s.dir, filepath.Join(s.dir, "backups"), filepath.Join(s.dir, "files")} {
		if err := os.MkdirAll(dir, 0o700); err != nil {
			return fmt.Errorf("recreate data directory %q: %w", dir, err)
		}
	}
	if extra, ok := s.location.(retiredDataPaths); ok {
		for _, path := range []string{extra.Worktrees(), extra.IssueWorkspaces()} {
			if path == "" {
				continue
			}
			if err := os.RemoveAll(path); err != nil {
				return fmt.Errorf("remove retired directory %q: %w", path, err)
			}
		}
	}
	return nil
}

func (s *Store) backup(ctx context.Context, write *sql.DB, current int) error {
	dir := filepath.Join(s.dir, "backups")
	name := fmt.Sprintf("before-%s-v%d.sqlite3", s.clock.Now().UTC().Format("20060102T150405.000000000"), current)
	if err := sqlite.Backup(ctx, write, filepath.Join(dir, name)); err != nil {
		return fmt.Errorf("back up database before migration: %w", err)
	}
	entries, err := filepath.Glob(filepath.Join(dir, "before-*-v*.sqlite3"))
	if err != nil {
		return fmt.Errorf("list migration backups: %w", err)
	}
	for _, old := range entries[:max(0, len(entries)-3)] {
		if err := os.Remove(old); err != nil {
			s.logger.WarnContext(ctx, "remove previous migration backup failed", "error", err)
		}
	}
	return nil
}

func databaseError(err error) error {
	if sqlite.Corrupt(err) {
		return &handshake.ProcessError{Reason: handshake.DBCorrupted, Err: err}
	}
	return fmt.Errorf("prepare daemon database: %w", err)
}

func (s *Store) close() {
	if s.write == nil {
		return
	}
	if err := errors.Join(s.read.Close(), s.write.Close()); err != nil {
		s.logger.Error("close daemon database failed", "error", err)
	}
}
