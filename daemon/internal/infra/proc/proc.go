// Package proc implements the Darwin process-group and identity operations.
package proc

import (
	"bytes"
	"errors"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"syscall"
	"time"

	"golang.org/x/sys/unix"
)

// Identity guards persisted process-group operations against PID reuse.
type Identity struct {
	PID        int       `json:"pid"`
	Group      int       `json:"group"`
	StartedAt  time.Time `json:"started_at"`
	Executable string    `json:"executable"`
}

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

// Start starts a group leader with the supplied descriptors and environment.
func Start(path string, args, env []string, dir string, files []*os.File) (*os.Process, error) {
	resolved, err := exec.LookPath(path)
	if err != nil {
		return nil, fmt.Errorf("resolve executable: %w", err)
	}
	child, err := os.StartProcess(resolved, append([]string{path}, args...), &os.ProcAttr{
		Dir: dir, Env: env, Files: files, Sys: &syscall.SysProcAttr{Setpgid: true},
	})
	if err != nil {
		return nil, fmt.Errorf("start isolated process: %w", err)
	}
	return child, nil
}

// LookPath resolves a command name or path to an absolute executable path.
func LookPath(file string) (string, error) {
	path, err := exec.LookPath(file)
	if err != nil {
		return "", fmt.Errorf("look up executable %q: %w", file, err)
	}
	abs, err := filepath.Abs(path)
	if err != nil {
		return "", fmt.Errorf("make executable path absolute: %w", err)
	}
	return abs, nil
}

// SignalGroup sends a signal to the group and tolerates a group which already exited.
func SignalGroup(group int, signal syscall.Signal) error {
	if group <= 1 {
		return errors.New("invalid process group")
	}
	if err := syscall.Kill(-group, signal); err != nil && !errors.Is(err, syscall.ESRCH) {
		return fmt.Errorf("signal process group %d: %w", group, err)
	}
	return nil
}

// ChildEnv excludes daemon credentials and sets the child trace context.
func ChildEnv(values []string, parent string) []string {
	out := make([]string, 0, len(values)+1)
	for _, item := range values {
		key, _, _ := strings.Cut(item, "=")
		if key != "BATONAI_DAEMON_TOKEN" && key != "TRACEPARENT" {
			out = append(out, item)
		}
	}
	if parent != "" {
		out = append(out, "TRACEPARENT="+parent)
	}
	return out
}
