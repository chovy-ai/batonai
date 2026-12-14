package persistence

import (
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"testing"

	"github.com/chovy-ai/batonai/daemon/internal/shared/store/sqlite"
)

// TestQueriesPrepareAgainstBaseline checks every query against the real SQLite baseline, which
// catches functions and column references sqlc's parser accepts but SQLite rejects.
func TestQueriesPrepareAgainstBaseline(t *testing.T) {
	t.Parallel()
	ctx := t.Context()
	db, err := sqlite.Open(ctx, filepath.Join(t.TempDir(), "baton.db"), false)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		if err := db.Close(); err != nil {
			t.Error(err)
		}
	})
	schema, err := os.ReadFile("../../../../../infra/store/migrations/0200_baseline.sql")
	if err != nil {
		t.Fatal(err)
	}
	if _, err := db.ExecContext(ctx, string(schema)); err != nil {
		t.Fatal(err)
	}
	source, err := os.ReadFile("queries.sql")
	if err != nil {
		t.Fatal(err)
	}
	params := regexp.MustCompile(`sqlc\.(arg|slice)\([^)]*\)`)
	blocks := strings.Split(string(source), "-- name: ")[1:]
	if len(blocks) == 0 {
		t.Fatal("no queries found")
	}
	for _, block := range blocks {
		name, query, _ := strings.Cut(block, "\n")
		statement, err := db.PrepareContext(ctx, params.ReplaceAllString(query, "?"))
		if err != nil {
			t.Errorf("%s: %v", name, err)
			continue
		}
		if err := statement.Close(); err != nil {
			t.Errorf("%s: close: %v", name, err)
		}
	}
}
