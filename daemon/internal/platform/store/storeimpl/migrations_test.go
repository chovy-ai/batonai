package storeimpl

import (
	"path/filepath"
	"testing"

	"github.com/chovy-ai/batonai/daemon/internal/infra/store/migrate"
	"github.com/chovy-ai/batonai/daemon/internal/infra/store/sqlite"
	"github.com/chovy-ai/batonai/daemon/internal/platform/store/migrations"
)

func TestConcurrentMigrationHistories(t *testing.T) {
	t.Parallel()
	files, err := migrate.Read(migrations.Files)
	if err != nil {
		t.Fatal(err)
	}
	original := previewMigrationHistory(files, 4)
	intermediate := previewMigrationHistory(files, 5)
	for name, history := range map[string][]migrate.File{
		"main before home": files[:4], "main with managed homes": files[:5], "main with agents": files[:6],
		"original preview first version": original[:5], "original preview last version": original,
		"preview with managed homes": intermediate,
	} {
		t.Run(name, func(t *testing.T) {
			t.Parallel()
			verifyMigrationHistory(t, history, files)
		})
	}
}

func previewMigrationHistory(files []migrate.File, base int) []migrate.File {
	history := append([]migrate.File(nil), files[:base]...)
	for _, migration := range files[6:19] {
		migration.Version = len(history) + 1
		history = append(history, migration)
	}
	return history
}

func verifyMigrationHistory(t *testing.T, history, files []migrate.File) {
	t.Helper()
	ctx := t.Context()
	db, err := sqlite.Open(ctx, filepath.Join(t.TempDir(), "fixture.sqlite3"), false)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		if err := db.Close(); err != nil {
			t.Error(err)
		}
	})
	if err := migrate.Apply(ctx, db, 0, history); err != nil {
		t.Fatal(err)
	}
	if err := applyMigrations(ctx, db, len(history), files); err != nil {
		t.Fatal(err)
	}
	version, err := migrate.Version(ctx, db)
	if err != nil || version != len(files) {
		t.Fatalf("unexpected version %d, want %d: %v", version, len(files), err)
	}
	rows, err := db.QueryContext(ctx, "SELECT c.last_turn_sent_at, s.home, s.background_tasks, a.name FROM conversation c JOIN session s ON s.id = c.session_id CROSS JOIN agent a")
	if err != nil {
		t.Fatal(err)
	}
	if err := rows.Close(); err != nil {
		t.Fatal(err)
	}
	if err := applyMigrations(ctx, db, version, files); err != nil {
		t.Fatal(err)
	}
}
