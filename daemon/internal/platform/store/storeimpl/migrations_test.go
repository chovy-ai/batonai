package storeimpl

import (
	"encoding/json"
	"path/filepath"
	"slices"
	"strings"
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

func TestUpgradeConversationStarters(t *testing.T) {
	t.Parallel()
	ctx := t.Context()
	files, err := migrate.Read(migrations.Files)
	if err != nil {
		t.Fatal(err)
	}
	db, err := sqlite.Open(ctx, filepath.Join(t.TempDir(), "starters.sqlite3"), false)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		if err := db.Close(); err != nil {
			t.Error(err)
		}
	})
	const previousVersion = 21
	if err := migrate.Apply(ctx, db, 0, files[:previousVersion]); err != nil {
		t.Fatal(err)
	}
	longPrompt := strings.Repeat("界", 81) + " with a newline\nand \"quotes\""
	nulPrompt := "before\x00" + strings.Repeat("🙂", 80)
	legacy, err := json.Marshal([]string{" Explain this ", longPrompt, nulPrompt})
	if err != nil {
		t.Fatal(err)
	}
	if _, err := db.ExecContext(ctx, `INSERT INTO agent
		(id, name, provider, conversation_starters, created_at, updated_at)
		VALUES ('with-starters', 'With starters', 'codex', ?, 1, 2),
		       ('without-starters', 'Without starters', 'codex', '[]', 1, 2)`, string(legacy)); err != nil {
		t.Fatal(err)
	}
	if err := applyMigrations(ctx, db, previousVersion, files); err != nil {
		t.Fatal(err)
	}
	var encoded, empty string
	if err := db.QueryRowContext(ctx, `SELECT
		(SELECT conversation_starters FROM agent WHERE id = 'with-starters'),
		(SELECT conversation_starters FROM agent WHERE id = 'without-starters')`).Scan(&encoded, &empty); err != nil {
		t.Fatal(err)
	}
	type starter struct{ Label, Prompt string }
	var got []starter
	want := []starter{
		{Label: " Explain this ", Prompt: " Explain this "},
		{Label: strings.Repeat("界", 80), Prompt: longPrompt},
		{Label: "before\x00" + strings.Repeat("🙂", 73), Prompt: nulPrompt},
	}
	if err := json.Unmarshal([]byte(encoded), &got); err != nil || !slices.Equal(got, want) || empty != "[]" {
		t.Fatalf("migrated starters = %q, empty = %q, error = %v", encoded, empty, err)
	}
}
