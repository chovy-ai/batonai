package lab

import (
	"os"
	"path/filepath"
	"slices"
	"testing"
)

func TestInstanceLogsIncludeSupervisorLogs(t *testing.T) {
	t.Parallel()
	home := t.TempDir()
	logs := filepath.Join(home, "logs")
	if err := os.Mkdir(logs, 0o700); err != nil {
		t.Fatal(err)
	}
	for _, name := range []string{
		"daemon.jsonl", "daemon-2026-11-19T10-00-00.000.jsonl", "supervisor.jsonl",
		"supervisor-2026-11-19T10-00-00.000.jsonl", "other.jsonl", "daemon.jsonl.tmp",
	} {
		if err := os.WriteFile(filepath.Join(logs, name), nil, 0o600); err != nil {
			t.Fatal(err)
		}
	}
	names, err := instanceLogs(home)
	want := []string{
		"daemon-2026-11-19T10-00-00.000.jsonl", "daemon.jsonl",
		"supervisor-2026-11-19T10-00-00.000.jsonl", "supervisor.jsonl",
	}
	if err != nil || !slices.Equal(names, want) {
		t.Fatalf("instance logs = %v, %v; want %v", names, err, want)
	}
}
