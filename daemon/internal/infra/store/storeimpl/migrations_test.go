package storeimpl

import (
	"context"
	"database/sql"
	"log/slog"
	"path/filepath"
	"slices"
	"testing"

	"github.com/chovy-ai/batonai/daemon/internal/infra/store"
	"github.com/chovy-ai/batonai/daemon/internal/infra/store/migrations"
	"github.com/chovy-ai/batonai/daemon/internal/shared/clock"
	"github.com/chovy-ai/batonai/daemon/internal/shared/store/migrate"
	"github.com/chovy-ai/batonai/daemon/internal/shared/store/sqlite"
)

// baselineTables is the table list of docs/business-layer-design.md §12.3.
func baselineTables() []string {
	return []string{
		"agent", "agent_skill", "conversation_provider_permission", "delegation_grant", "delegation_grant_use",
		"delegation_question", "delegation_round", "event", "example_records", "file", "file_ref", "interaction",
		"message", "message_file", "native_session", "schema_migrations", "session", "session_background_task",
		"session_item", "session_queue", "session_submission", "skill", "skill_file", "turn",
	}
}

func TestFreshDatabaseGetsBaseline(t *testing.T) {
	t.Parallel()
	root := t.TempDir()
	startStore(t, root)
	assertBaseline(t, root)
}

func TestRetiredHistoryIsClearedBeforeBaseline(t *testing.T) {
	t.Parallel()
	ctx := t.Context()
	root := t.TempDir()
	old, err := sqlite.Open(ctx, filepath.Join(root, store.Filename), false)
	if err != nil {
		t.Fatal(err)
	}
	for _, statement := range []string{
		"CREATE TABLE schema_migrations (version INTEGER PRIMARY KEY)",
		"INSERT INTO schema_migrations (version) VALUES (32), (33)",
		"CREATE TABLE conversation (id TEXT PRIMARY KEY)",
		"CREATE TABLE issue (id TEXT PRIMARY KEY)",
		"CREATE TABLE issue_comment (issue_id TEXT REFERENCES issue(id))",
		"CREATE INDEX issue_comment_issue ON issue_comment (issue_id)",
		"INSERT INTO issue (id) VALUES ('old')",
		"INSERT INTO issue_comment (issue_id) VALUES ('old')",
		"CREATE TABLE file (id TEXT PRIMARY KEY, path TEXT NOT NULL)",
		"INSERT INTO conversation (id) VALUES ('old')",
	} {
		if _, err := old.ExecContext(ctx, statement); err != nil {
			t.Fatal(err)
		}
	}
	if err := old.Close(); err != nil {
		t.Fatal(err)
	}
	startStore(t, root)
	assertBaseline(t, root)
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
	if !migrate.Retired(33, files) || migrate.Retired(0, files) || migrate.Retired(migrate.Latest(files), files) {
		t.Fatal("retired history detection is wrong")
	}
}

func startStore(t *testing.T, root string) {
	t.Helper()
	s, cleanup := New(dir(root), clock.System{}, slog.New(slog.DiscardHandler))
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
