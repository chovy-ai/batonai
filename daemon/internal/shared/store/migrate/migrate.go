// Package migrate applies numbered SQLite migrations atomically, one version at a time.
package migrate

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"io/fs"
	"strconv"
	"strings"
)

// ErrDatabaseNewer reports an applied migration absent from this build.
var ErrDatabaseNewer = errors.New("database is newer than this daemon")

// Version reads the version table if it exists. A fresh database starts at version zero.
func Version(ctx context.Context, db *sql.DB) (int, error) {
	var exists int
	if err := db.QueryRowContext(ctx, "SELECT count(*) FROM sqlite_schema WHERE type='table' AND name='schema_migrations'").Scan(&exists); err != nil {
		return 0, fmt.Errorf("inspect database version table: %w", err)
	}
	if exists == 0 {
		return 0, nil
	}
	var version int
	if err := db.QueryRowContext(ctx, "SELECT COALESCE(MAX(version), 0) FROM schema_migrations").Scan(&version); err != nil {
		return 0, fmt.Errorf("read database version: %w", err)
	}
	return version, nil
}

// File is one globally ordered embedded migration.
type File struct {
	Version int
	SQL     string
}

// Read verifies the filename order and loads the embedded migration statements. Versions are
// consecutive; the first may be greater than one when an earlier history was retired.
func Read(source fs.FS) ([]File, error) {
	entries, err := fs.ReadDir(source, ".")
	if err != nil {
		return nil, fmt.Errorf("list database migrations: %w", err)
	}
	var files []File
	for _, entry := range entries {
		if entry.IsDir() || !strings.HasSuffix(entry.Name(), ".sql") {
			continue
		}
		number, _, _ := strings.Cut(entry.Name(), "_")
		version, err := strconv.Atoi(number)
		if err != nil || version < 1 || (len(files) > 0 && version != files[len(files)-1].Version+1) {
			return nil, fmt.Errorf("invalid migration order at %q", entry.Name())
		}
		sql, err := fs.ReadFile(source, entry.Name())
		if err != nil {
			return nil, fmt.Errorf("load migration %q: %w", entry.Name(), err)
		}
		files = append(files, File{version, string(sql)})
	}
	return files, nil
}

// Latest returns the newest version in files, or zero when there are none.
func Latest(files []File) int {
	if len(files) == 0 {
		return 0
	}
	return files[len(files)-1].Version
}

// Retired reports whether a database at version current belongs to a history this build no
// longer carries: it has some version, but one below the first file's.
func Retired(current int, files []File) bool {
	return len(files) > 0 && current > 0 && current < files[0].Version
}

// Apply upgrades the database and records each version in the same transaction as its SQL.
// It applies every file newer than current and rejects a retired history.
func Apply(ctx context.Context, db *sql.DB, current int, files []File) error {
	if latest := Latest(files); current > latest {
		return fmt.Errorf("database version %d exceeds build version %d: %w", current, latest, ErrDatabaseNewer)
	}
	if Retired(current, files) {
		return fmt.Errorf("database version %d predates the first migration %d", current, files[0].Version)
	}
	for _, file := range files {
		if file.Version <= current {
			continue
		}
		if err := apply(ctx, db, file); err != nil {
			return fmt.Errorf("apply migration %d: %w", file.Version, err)
		}
	}
	return nil
}

func apply(ctx context.Context, db *sql.DB, file File) error {
	tx, err := db.BeginTx(ctx, nil)
	if err != nil {
		return fmt.Errorf("begin migration: %w", err)
	}
	if err := execute(ctx, tx, file); err != nil {
		if rollback := tx.Rollback(); rollback != nil && !errors.Is(rollback, sql.ErrTxDone) {
			err = errors.Join(err, fmt.Errorf("roll back migration: %w", rollback))
		}
		return err
	}
	if err := tx.Commit(); err != nil {
		return fmt.Errorf("commit migration: %w", err)
	}
	return nil
}

func execute(ctx context.Context, tx *sql.Tx, file File) error {
	if _, err := tx.ExecContext(ctx, "CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY)"); err != nil {
		return fmt.Errorf("initialize migration tracking: %w", err)
	}
	if _, err := tx.ExecContext(ctx, file.SQL); err != nil {
		return fmt.Errorf("execute migration SQL: %w", err)
	}
	if _, err := tx.ExecContext(ctx, "INSERT INTO schema_migrations (version) VALUES (?)", file.Version); err != nil {
		return fmt.Errorf("record migration version: %w", err)
	}
	return nil
}
