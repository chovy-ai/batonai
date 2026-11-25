package processimpl

import (
	"bytes"
	"encoding/json"
	"errors"
	"io/fs"
	"log/slog"
	"os"
	"testing"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/shared/proc"
)

func TestIdentityPreservesKernelTimestamp(t *testing.T) {
	t.Parallel()
	identity := proc.Identity{
		PID: 42, Group: 42, Executable: "/fixture",
		StartedAt: time.Unix(1_700_000_000, 123_456_000).UTC(),
	}
	data, err := json.Marshal(identity)
	if err != nil {
		t.Fatal(err)
	}
	if !bytes.Contains(data, []byte(`"started_at":"2023-11-14T22:13:20.123456Z"`)) {
		t.Fatalf("unexpected identity serialization: %s", data)
	}
	var stored proc.Identity
	if err := json.Unmarshal(data, &stored); err != nil {
		t.Fatal(err)
	}
	if stored != identity {
		t.Fatalf("stored identity = %+v, want %+v", stored, identity)
	}
}

func TestLegacyIdentityIsRemovedWithoutMatching(t *testing.T) {
	t.Parallel()
	root, err := os.OpenRoot(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		if err := root.Close(); err != nil {
			t.Error(err)
		}
	})
	if err := root.Mkdir("children", 0o700); err != nil {
		t.Fatal(err)
	}
	const executionID = "10000000-0000-4000-8000-000000000000"
	path := identityPath(executionID)
	data := []byte(`{"pid":42,"group":42,"startSeconds":1700000000,"startMicros":123456,"executable":"/fixture"}`)
	if err := root.WriteFile(path, data, 0o600); err != nil {
		t.Fatal(err)
	}
	var logs bytes.Buffer
	s := &supervisor{dir: root, logger: slog.New(slog.NewJSONHandler(&logs, nil))}
	if _, matched := s.verify(t.Context(), executionID); matched {
		t.Fatal("matched a legacy identity")
	}
	if _, err := root.Stat(path); !errors.Is(err, fs.ErrNotExist) {
		t.Fatalf("legacy identity stat error = %v, want missing", err)
	}
	if !bytes.Contains(logs.Bytes(), []byte(`"level":"WARN"`)) {
		t.Fatalf("expected warning, got %s", &logs)
	}
}
