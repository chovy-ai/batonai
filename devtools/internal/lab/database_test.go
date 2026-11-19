package lab

import (
	"database/sql"
	"encoding/json"
	"errors"
	"os"
	"path/filepath"
	"testing"
)

func TestSnapshotLeavesReadOnlyQueriesRestricted(t *testing.T) {
	t.Parallel()
	ctx := t.Context()
	home := t.TempDir()
	if err := os.Mkdir(filepath.Join(home, "data"), 0o700); err != nil {
		t.Fatal(err)
	}
	writer, err := sql.Open("sqlite", filepath.Join(home, "data", databaseFile))
	if err != nil {
		t.Fatal(err)
	}
	defer func() {
		if err := writer.Close(); err != nil {
			t.Error(err)
		}
	}()
	if _, err := writer.ExecContext(ctx, "PRAGMA journal_mode=WAL; CREATE TABLE example (value TEXT); INSERT INTO example VALUES ('record')"); err != nil {
		t.Fatal(err)
	}
	reader, err := readDB(home, true)
	if err != nil {
		t.Fatal(err)
	}
	defer func() {
		if err := reader.Close(); err != nil {
			t.Error(err)
		}
	}()
	for _, statement := range []string{"DELETE FROM example", "PRAGMA query_only=0", "ATTACH DATABASE ':memory:' AS extra"} {
		if _, err := query(ctx, reader, statement); err == nil {
			t.Fatalf("read-only query accepted %q", statement)
		}
	}
	data, err := query(ctx, reader, "SELECT value FROM example")
	if err != nil || !json.Valid(data) {
		t.Fatalf("query fixture: %s %v", data, err)
	}
	if err := snapshot(ctx, home); err != nil {
		t.Fatal(err)
	}
	saved, err := sql.Open("sqlite", filepath.Join(home, "run", "evidence", "snapshot.sqlite3"))
	if err != nil {
		t.Fatal(err)
	}
	var value string
	queryErr := saved.QueryRowContext(ctx, "SELECT value FROM example").Scan(&value)
	if err := errors.Join(queryErr, saved.Close()); err != nil || value != "record" {
		t.Fatalf("restore fixture snapshot: %q %v", value, err)
	}
}
