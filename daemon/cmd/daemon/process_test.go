package main

import (
	"bufio"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"syscall"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/chovy-ai/batonai/daemon/internal/infra/clock"
	"github.com/chovy-ai/batonai/daemon/internal/infra/home"
	"github.com/chovy-ai/batonai/daemon/internal/infra/idgen"
	"github.com/chovy-ai/batonai/daemon/internal/infra/proc"
	"github.com/chovy-ai/batonai/daemon/internal/infra/safego"
	"github.com/chovy-ai/batonai/daemon/internal/infra/trace"
	"github.com/chovy-ai/batonai/daemon/internal/platform/process"
	"github.com/chovy-ai/batonai/daemon/internal/platform/process/processimpl"
)

const processFixture = "__process-owner-fixture"

func TestMain(m *testing.M) {
	if len(os.Args) == 4 && os.Args[1] == processimpl.SupervisorCommand {
		os.Exit(runSupervisor(os.Args[2], os.Args[3]))
	}
	if len(os.Args) == 3 {
		switch os.Args[1] {
		case processFixture:
			if err := ownProcessFixture(os.Args[2]); err != nil {
				slog.New(slog.NewTextHandler(os.Stderr, nil)).Error("prepare process fixture", "error", err)
				os.Exit(1)
			}
		}
	}
	os.Exit(m.Run())
}

type ignoringSink struct{}

func (ignoringSink) OnExit(context.Context, string, process.ExitStatus) error { return nil }

func ownProcessFixture(root string) error {
	ctx := context.Background()
	paths := home.Paths{Root: root}
	release, err := paths.Lock()
	if err != nil {
		return err
	}
	defer func() {
		if err := release(); err != nil {
			slog.New(slog.NewTextHandler(os.Stderr, nil)).Error("release fixture home", "error", err)
		}
	}()
	logger := slog.New(slog.NewTextHandler(os.Stderr, nil))
	manager := processimpl.New(paths, idgen.UUIDv7{}, trace.New(), logger)
	if err := manager.Starting(ctx); err != nil {
		return err
	}
	safego.Go(func() {
		if err := manager.Running(ctx); err != nil {
			logger.Error("fixture supervisor stopped", "error", err)
		}
	}, func(recovered any) { logger.Error("fixture supervisor panic", "error", recovered) })
	// The first group exits on SIGTERM and reports its exit to the dead daemon; the second ignores
	// SIGTERM and must still receive SIGKILL after the grace period.
	for _, script := range []struct{ prefix, file string }{
		{"", "child.pids"},
		{`trap "" TERM; `, "stubborn.pids"},
	} {
		spec := &process.Spec{
			Path: "/bin/sh",
			Args: []string{"-c", script.prefix + `/bin/sleep 60 & echo "$$ $!" > "$1"; wait`, "fixture", filepath.Join(root, script.file)},
		}
		if _, err := manager.Start(ctx, spec, ignoringSink{}); err != nil {
			return err
		}
	}
	fmt.Println("ready")
	_, err = bufio.NewReader(os.Stdin).ReadByte()
	stop, cancel := context.WithTimeout(ctx, 3*time.Second)
	defer cancel()
	return errors.Join(err, manager.Stopping(stop, nil))
}

func TestSupervisorEndsChildGroupAfterOwnerSIGKILL(t *testing.T) {
	t.Parallel()
	root := t.TempDir()
	input, ownerInput, err := os.Pipe()
	if err != nil {
		t.Fatal(err)
	}
	owner, err := proc.Start(os.Args[0], []string{processFixture, root}, os.Environ(), "",
		[]*os.File{input, os.Stdout, os.Stderr})
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { testClose(t, ownerInput); testClose(t, input) })
	pids := append(waitForProcessFixture(t, root, "child.pids"), waitForProcessFixture(t, root, "stubborn.pids")...)
	if err := owner.Kill(); err != nil {
		t.Fatal(err)
	}
	if _, err := owner.Wait(); err != nil {
		t.Fatal(err)
	}
	for _, pid := range pids {
		waitForFixture(t, func() bool { return errors.Is(syscall.Kill(pid, 0), syscall.ESRCH) })
	}
}

func waitForProcessFixture(t *testing.T, root, file string) []int {
	t.Helper()
	dir, err := os.OpenRoot(root)
	if err != nil {
		t.Fatal(err)
	}
	defer testClose(t, dir)
	var pids []int
	waitForFixture(t, func() bool {
		line, err := dir.ReadFile(file)
		if err != nil {
			return false
		}
		parts := strings.Fields(string(line))
		if len(parts) != 2 {
			return false
		}
		for _, part := range parts {
			pid, err := strconv.Atoi(part)
			if err != nil || pid <= 1 {
				t.Fatalf("invalid fixture process ID %q", part)
			}
			pids = append(pids, pid)
		}
		return true
	})
	return pids
}

func waitForFixture(t *testing.T, check func() bool) {
	t.Helper()
	timer := time.NewTimer(7 * time.Second)
	defer timer.Stop()
	ticker := time.NewTicker(10 * time.Millisecond)
	defer ticker.Stop()
	for !check() {
		select {
		case <-timer.C:
			t.Fatal("timed out waiting for process fixture")
		case <-ticker.C:
		}
	}
}

func TestSupervisorRecoversPersistedIdentities(t *testing.T) {
	t.Parallel()
	t.Run("valid residual", func(t *testing.T) { t.Parallel(); verifyPersistedIdentity(t, false) })
	t.Run("reused PID", func(t *testing.T) { t.Parallel(); verifyPersistedIdentity(t, true) })
}

func verifyPersistedIdentity(t *testing.T, mismatch bool) {
	t.Helper()
	owner, err := proc.Start("/bin/sleep", []string{"60"}, os.Environ(), "", nil)
	if err != nil {
		t.Fatal(err)
	}
	waited := false
	t.Cleanup(func() {
		if waited {
			return
		}
		if err := owner.Kill(); err != nil && !errors.Is(err, os.ErrProcessDone) {
			t.Error(err)
		}
		if _, err := owner.Wait(); err != nil {
			t.Error(err)
		}
	})
	identity, err := proc.Inspect(owner.Pid)
	if err != nil {
		t.Fatal(err)
	}
	if mismatch {
		identity.StartedAt = identity.StartedAt.Add(-time.Microsecond)
	}
	directory := t.TempDir()
	root, err := os.OpenRoot(directory)
	if err != nil {
		t.Fatal(err)
	}
	defer testClose(t, root)
	if err := root.Mkdir("children", 0o700); err != nil {
		t.Fatal(err)
	}
	id, err := uuid.NewV7()
	if err != nil {
		t.Fatal(err)
	}
	data, err := json.Marshal(identity)
	if err != nil {
		t.Fatal(err)
	}
	if err := root.WriteFile(filepath.Join("children", id.String()+".json"), data, 0o600); err != nil {
		t.Fatal(err)
	}
	if err := processimpl.Supervise(t.Context(), clock.System{}, directory, strings.NewReader(""), os.Stdout, nil, slog.New(slog.DiscardHandler)); err != nil {
		t.Fatal(err)
	}
	if mismatch {
		assertStillRunning(t, owner)
		return
	}
	info, err := owner.Wait()
	waited = true
	if err != nil || info.Success() {
		t.Fatalf("expected residual process to be terminated, got %v %v", info, err)
	}
}

func assertStillRunning(t *testing.T, owner *os.Process) {
	t.Helper()
	if err := owner.Signal(syscall.Signal(0)); err != nil {
		t.Fatalf("mismatched identity was signaled: %v", err)
	}
}

type exitRecorder chan process.ExitStatus

func (r exitRecorder) OnExit(_ context.Context, _ string, status process.ExitStatus) error {
	r <- status
	return nil
}

func TestManagerConnectsChildStdio(t *testing.T) {
	t.Parallel()
	root := t.TempDir()
	paths := home.Paths{Root: root}
	release, err := paths.Lock() // creates the run and log directories
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		if err := release(); err != nil {
			t.Error(err)
		}
	})
	logger := slog.New(slog.DiscardHandler)
	manager := processimpl.New(paths, idgen.UUIDv7{}, trace.New(), logger)
	if err := manager.Starting(t.Context()); err != nil {
		t.Fatal(err)
	}
	running := make(chan error, 1)
	safego.Go(func() { running <- manager.Running(t.Context()) }, func(recovered any) { running <- safego.Recovered(recovered) })
	t.Cleanup(func() {
		stop, cancel := context.WithTimeout(context.WithoutCancel(t.Context()), 3*time.Second)
		defer cancel()
		if err := manager.Stopping(stop, nil); err != nil {
			t.Error(err)
		}
		if err := <-running; err != nil {
			t.Error(err)
		}
	})
	exits := make(exitRecorder, 1)
	handle, err := manager.Start(t.Context(), &process.Spec{
		Path: "/bin/sh", Args: []string{"-c", `read line; echo "out:$line"; echo "err:$line" >&2`}, Stdio: true,
	}, exits)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := handle.Stdin.Write([]byte("ping\n")); err != nil {
		t.Fatal(err)
	}
	testClose(t, handle.Stdin)
	stdout, stdoutErr := readAllClose(handle.Stdout)
	stderr, stderrErr := readAllClose(handle.Stderr)
	if stdoutErr != nil || stderrErr != nil {
		t.Fatal(stdoutErr, stderrErr)
	}
	if stdout != "out:ping\n" || stderr != "err:ping\n" {
		t.Fatalf("stdout %q, stderr %q", stdout, stderr)
	}
	if status := <-exits; status.Code != 0 {
		t.Fatalf("exit status %+v", status)
	}
	quiet, err := manager.Start(t.Context(), &process.Spec{Path: "/bin/sh", Args: []string{"-c", "cat"}}, exits)
	if err != nil {
		t.Fatal(err)
	}
	if quiet.Stdin != nil || quiet.Stdout != nil {
		t.Fatal("streams returned without Stdio")
	}
	if status := <-exits; status.Code != 0 {
		t.Fatalf("cat on /dev/null exit status %+v", status)
	}
}

func readAllClose(r io.ReadCloser) (string, error) {
	data, err := io.ReadAll(r)
	return string(data), errors.Join(err, r.Close())
}
