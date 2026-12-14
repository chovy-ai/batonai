package storeimpl

import (
	"context"
	"database/sql"
	"errors"
	"log/slog"
	"os"
	"path/filepath"
	"slices"
	"testing"

	"github.com/chovy-ai/batonai/daemon/internal/infra/store"
	"github.com/chovy-ai/batonai/daemon/internal/infra/store/migrations"
	"github.com/chovy-ai/batonai/daemon/internal/shared/clock"
	"github.com/chovy-ai/batonai/daemon/internal/shared/home"
	"github.com/chovy-ai/batonai/daemon/internal/shared/store/migrate"
	"github.com/chovy-ai/batonai/daemon/internal/shared/store/sqlite"
)

// baselineTables is the table list of docs/business-layer-design.md §12.3.
func baselineTables() []string {
	return []string{
		"agent", "agent_skill", "delegation_grant", "delegation_grant_use", "delegation_question", "delegation_round",
		"event", "example_records", "file", "file_ref", "interaction", "message", "message_attachment", "native_session",
		"schema_migrations", "session", "session_background_task", "session_provider_permission", "session_queue",
		"session_submission", "skill", "skill_file", "turn", "turn_item",
	}
}

func TestFreshDatabaseGetsBaseline(t *testing.T) {
	t.Parallel()
	root := t.TempDir()
	startStore(t, dir(root))
	assertBaseline(t, root)
}

func TestRetiredHistoryWipesLegacyDataAndPreservesUserFiles(t *testing.T) {
	t.Parallel()
	ctx := t.Context()
	paths := home.Paths{Root: t.TempDir()}

	// Seed a legacy daemon home with pre-0100 DB, legacy data dirs, and preserved user/system files.
	for _, d := range []string{
		paths.Data(),
		filepath.Join(paths.Data(), "backups"),
		filepath.Join(paths.Data(), "files"),
		filepath.Join(paths.Data(), "agents", "legacy-agent", "memory"),
		paths.Worktrees(),
		paths.IssueWorkspaces(),
		filepath.Join(paths.Root, "workspace"),
		paths.TLS(),
		paths.Logs(),
		paths.Run(),
	} {
		if err := os.MkdirAll(d, 0o700); err != nil {
			t.Fatal(err)
		}
	}
	legacyFiles := []string{
		filepath.Join(paths.Data(), "backups", "old-v33.sqlite3"),
		filepath.Join(paths.Data(), "files", "old-upload"),
		filepath.Join(paths.Data(), "agents", "legacy-agent", "memory", "MEMORY.md"),
		filepath.Join(paths.Worktrees(), "wt-1"),
		filepath.Join(paths.IssueWorkspaces(), "issue-1"),
	}
	preservedFiles := []string{
		filepath.Join(paths.Root, "workspace", "user-note.txt"),
		filepath.Join(paths.TLS(), "cert.pem"),
		filepath.Join(paths.Logs(), "daemon.jsonl"),
		filepath.Join(paths.Run(), "endpoint.json"),
		filepath.Join(paths.Root, "config.json"),
	}
	for _, file := range append(slices.Clone(legacyFiles), preservedFiles...) {
		if err := os.WriteFile(file, []byte("fixture"), 0o600); err != nil {
			t.Fatal(err)
		}
	}

	old, err := sqlite.Open(ctx, filepath.Join(paths.Data(), store.Filename), false)
	if err != nil {
		t.Fatal(err)
	}
	for _, statement := range []string{
		"CREATE TABLE schema_migrations (version INTEGER PRIMARY KEY)",
		"INSERT INTO schema_migrations (version) VALUES (32), (33)",
		"CREATE TABLE conversation (id TEXT PRIMARY KEY)",
		"CREATE TABLE issue (id TEXT PRIMARY KEY)",
		"INSERT INTO conversation (id) VALUES ('old')",
	} {
		if _, err := old.ExecContext(ctx, statement); err != nil {
			t.Fatal(err)
		}
	}
	if err := old.Close(); err != nil {
		t.Fatal(err)
	}

	startStore(t, paths)
	assertBaseline(t, paths.Data())

	// Legacy files and directories must be gone (no backups retained).
	for _, removed := range append(legacyFiles,
		filepath.Join(paths.Data(), "agents"),
		paths.Worktrees(),
		paths.IssueWorkspaces(),
	) {
		if _, err := os.Stat(removed); !errors.Is(err, os.ErrNotExist) {
			t.Fatalf("expected legacy path %q to be removed, stat err = %v", removed, err)
		}
	}
	// User workspace, TLS, logs, run, and config must remain untouched.
	for _, kept := range preservedFiles {
		if _, err := os.Stat(kept); err != nil {
			t.Fatalf("expected preserved path %q to exist, stat err = %v", kept, err)
		}
	}
}

// TestRetiredBaselineIsWiped covers a database on the retired 0100 baseline: 0200 replaces it.
func TestRetiredBaselineIsWiped(t *testing.T) {
	t.Parallel()
	ctx := t.Context()
	paths := home.Paths{Root: t.TempDir()}
	if err := os.MkdirAll(paths.Data(), 0o700); err != nil {
		t.Fatal(err)
	}
	old, err := sqlite.Open(ctx, filepath.Join(paths.Data(), store.Filename), false)
	if err != nil {
		t.Fatal(err)
	}
	for _, statement := range []string{
		"CREATE TABLE schema_migrations (version INTEGER PRIMARY KEY)",
		"INSERT INTO schema_migrations (version) VALUES (100), (101)",
		"CREATE TABLE session (id TEXT PRIMARY KEY, service_tier TEXT)",
		"CREATE TABLE session_item (session_id TEXT, item_id TEXT)",
		"INSERT INTO session (id) VALUES ('old')",
	} {
		if _, err := old.ExecContext(ctx, statement); err != nil {
			t.Fatal(err)
		}
	}
	if err := old.Close(); err != nil {
		t.Fatal(err)
	}
	startStore(t, paths)
	assertBaseline(t, paths.Data())
}

func TestNewerDatabaseIsRejected(t *testing.T) {
	t.Parallel()
	files, err := migrate.Read(migrations.Files)
	if err != nil {
		t.Fatal(err)
	}
	db := openMemory(t)
	if err := migrate.Apply(t.Context(), db, migrate.Latest(files)+1, files); err == nil {
		t.Fatal("applying to a newer database succeeded")
	}
	if !migrate.Retired(33, files) || !migrate.Retired(101, files) || migrate.Retired(0, files) || migrate.Retired(migrate.Latest(files), files) {
		t.Fatal("retired history detection is wrong")
	}
}

func startStore(t *testing.T, loc Location) {
	t.Helper()
	s, cleanup := New(loc, clock.System{}, slog.New(slog.DiscardHandler))
	t.Cleanup(cleanup)
	if err := s.Starting(t.Context()); err != nil {
		t.Fatal(err)
	}
	if err := s.Stopping(context.WithoutCancel(t.Context()), nil); err != nil {
		t.Fatal(err)
	}
}

func assertBaseline(t *testing.T, root string) {
	t.Helper()
	ctx := t.Context()
	db, err := sqlite.Open(ctx, filepath.Join(root, store.Filename), true)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		if err := db.Close(); err != nil {
			t.Error(err)
		}
	})
	var names []string
	rows, err := db.QueryContext(ctx, "SELECT name FROM sqlite_schema WHERE type IN ('table', 'view') AND name NOT LIKE 'sqlite_%' ORDER BY name")
	if err != nil {
		t.Fatal(err)
	}
	for rows.Next() {
		var name string
		if err := rows.Scan(&name); err != nil {
			t.Fatal(err)
		}
		names = append(names, name)
	}
	if err := rows.Err(); err != nil {
		t.Fatal(err)
	}
	if want := baselineTables(); !slices.Equal(names, want) {
		t.Fatalf("tables = %v, want %v", names, want)
	}
	files, err := migrate.Read(migrations.Files)
	if err != nil {
		t.Fatal(err)
	}
	version, err := migrate.Version(ctx, db)
	if err != nil {
		t.Fatal(err)
	}
	if want := migrate.Latest(files); version != want {
		t.Fatalf("version = %d, want %d", version, want)
	}
}

func openMemory(t *testing.T) *sql.DB {
	t.Helper()
	db, err := sql.Open("sqlite", ":memory:")
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		if err := db.Close(); err != nil {
			t.Error(err)
		}
	})
	return db
}
