//go:build linux

package proc

import (
	"bytes"
	"errors"
	"fmt"
	"os"
	"strconv"
	"strings"
	"time"

	"golang.org/x/sys/unix"
)

const (
	// Linux USER_HZ is 100 on amd64 and arm64; using a fixed tick rate keeps
	// StartedAt deterministic across restarts without requiring CGO.
	linuxClockTicksPerSecond = 100
	// In /proc/<pid>/stat, field 22 is starttime; after the closing ')' of field 2 (comm),
	// field 3 is index 0 so field 22 is index 19.
	procStatStartTimeFieldIndex = 19
)

// Inspect returns kernel metadata for an existing process via /proc.
func Inspect(pid int) (Identity, error) {
	if pid <= 0 {
		return Identity{}, fmt.Errorf("invalid pid %d", pid)
	}
	group, err := unix.Getpgid(pid)
	if err != nil {
		return Identity{}, fmt.Errorf("read process group: %w", err)
	}
	statRaw, err := os.ReadFile(fmt.Sprintf("/proc/%d/stat", pid))
	if err != nil {
		return Identity{}, fmt.Errorf("read process start time: %w", err)
	}
	ticks, err := parseProcStatStartTicks(statRaw)
	if err != nil {
		return Identity{}, fmt.Errorf("parse process start time: %w", err)
	}
	bootRaw, err := os.ReadFile("/proc/stat")
	if err != nil {
		return Identity{}, fmt.Errorf("read system boot time: %w", err)
	}
	bootSec, err := parseBootTime(bootRaw)
	if err != nil {
		return Identity{}, fmt.Errorf("parse system boot time: %w", err)
	}
	exe, err := os.Readlink(fmt.Sprintf("/proc/%d/exe", pid))
	if err != nil {
		return Identity{}, fmt.Errorf("read process executable: %w", err)
	}
	if exe == "" {
		return Identity{}, errors.New("empty executable path in process metadata")
	}
	startedSec := bootSec + ticks/linuxClockTicksPerSecond
	startedNsec := (ticks % linuxClockTicksPerSecond) * (int64(time.Second) / linuxClockTicksPerSecond)
	return Identity{
		PID:        pid,
		Group:      group,
		StartedAt:  time.Unix(startedSec, startedNsec).UTC(),
		Executable: exe,
	}, nil
}

func parseProcStatStartTicks(raw []byte) (int64, error) {
	idx := bytes.LastIndexByte(raw, ')')
	if idx < 0 || idx+1 >= len(raw) {
		return 0, errors.New("missing comm delimiter in /proc stat")
	}
	fields := strings.Fields(string(raw[idx+1:]))
	if len(fields) <= procStatStartTimeFieldIndex {
		return 0, errors.New("too few fields in /proc stat")
	}
	ticks, err := strconv.ParseInt(fields[procStatStartTimeFieldIndex], 10, 64)
	if err != nil || ticks < 0 {
		return 0, fmt.Errorf("invalid starttime %q", fields[procStatStartTimeFieldIndex])
	}
	return ticks, nil
}

func parseBootTime(raw []byte) (int64, error) {
	for line := range bytes.SplitSeq(raw, []byte{'\n'}) {
		if !bytes.HasPrefix(line, []byte("btime ")) {
			continue
		}
		fields := strings.Fields(string(line))
		if len(fields) < 2 {
			return 0, errors.New("malformed btime line")
		}
		sec, err := strconv.ParseInt(fields[1], 10, 64)
		if err != nil || sec <= 0 {
			return 0, fmt.Errorf("invalid btime %q", fields[1])
		}
		return sec, nil
	}
	return 0, errors.New("btime not found in /proc/stat")
}
