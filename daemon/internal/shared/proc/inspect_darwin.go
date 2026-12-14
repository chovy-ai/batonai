//go:build darwin

package proc

import (
	"bytes"
	"errors"
	"fmt"
	"time"

	"golang.org/x/sys/unix"
)

// Inspect returns kernel metadata for an existing process.
func Inspect(pid int) (Identity, error) {
	info, err := unix.SysctlKinfoProc("kern.proc.pid", pid)
	if err != nil {
		return Identity{}, fmt.Errorf("read process start time: %w", err)
	}
	group, err := unix.Getpgid(pid)
	if err != nil {
		return Identity{}, fmt.Errorf("read process group: %w", err)
	}
	args, err := unix.SysctlRaw("kern.procargs2", pid)
	if err != nil {
		return Identity{}, fmt.Errorf("read process executable: %w", err)
	}
	if len(args) < 5 {
		return Identity{}, errors.New("no executable path in process metadata")
	}
	path, _, found := bytes.Cut(args[4:], []byte{0})
	if !found || len(path) == 0 {
		return Identity{}, errors.New("invalid executable path in process metadata")
	}
	started := info.Proc.P_starttime
	return Identity{
		PID: pid, Group: group, StartedAt: time.Unix(started.Sec, int64(started.Usec)*1000).UTC(), Executable: string(path),
	}, nil
}
