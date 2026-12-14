//go:build linux

package proc

import (
	"os"
	"testing"
)

func TestParseProcStatStartTicks(t *testing.T) {
	t.Parallel()
	// Comm contains spaces and nested parentheses to verify LastIndexByte(')') handling.
	raw := []byte("42 (my (daemon) 1) S 1 42 42 0 -1 4194304 100 0 0 0 5 2 0 0 20 0 8 0 123456 9999999\n")
	ticks, err := parseProcStatStartTicks(raw)
	if err != nil {
		t.Fatalf("parseProcStatStartTicks: %v", err)
	}
	if ticks != 123456 {
		t.Fatalf("ticks = %d, want 123456", ticks)
	}
}

func TestParseBootTime(t *testing.T) {
	t.Parallel()
	raw := []byte("cpu 1 2 3 4\nbtime 1730000000\nprocesses 99\n")
	sec, err := parseBootTime(raw)
	if err != nil {
		t.Fatalf("parseBootTime: %v", err)
	}
	if sec != 1730000000 {
		t.Fatalf("btime = %d, want 1730000000", sec)
	}
}

func TestInspectSelf(t *testing.T) {
	t.Parallel()
	pid := os.Getpid()
	first, err := Inspect(pid)
	if err != nil {
		t.Fatalf("Inspect(%d): %v", pid, err)
	}
	second, err := Inspect(pid)
	if err != nil {
		t.Fatalf("Inspect(%d) second: %v", pid, err)
	}
	if first != second {
		t.Fatalf("Inspect not deterministic: %+v vs %+v", first, second)
	}
	if first.PID != pid || first.Group <= 0 || first.StartedAt.IsZero() || first.Executable == "" {
		t.Fatalf("unexpected identity: %+v", first)
	}
}
