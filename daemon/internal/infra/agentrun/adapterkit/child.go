package adapterkit

import (
	"bufio"
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"sync"
	"syscall"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/infra/process"
	"github.com/chovy-ai/batonai/daemon/internal/shared/clock"
	"github.com/chovy-ai/batonai/daemon/internal/shared/safego"
)

const (
	maxLineBytes  = 64 << 20 // one stream-json or JSON-RPC message
	stderrTailMax = 16 << 10
	closeGrace    = 5 * time.Second // after closing stdin, before SIGTERM
)

// KillGrace is how long a process gets after SIGTERM before SIGKILL.
const KillGrace = 2 * time.Second

// errLineTooLong reports a provider message larger than maxLineBytes.
var errLineTooLong = errors.New("provider message exceeds 64 MiB")

// ChildExit describes how a resident Child ended. ReadErr is set when stdout failed before EOF;
// StreamErr records failures reading stderr or closing the pipes, which do not change the result.
type ChildExit struct {
	Status    process.ExitStatus
	Stderr    string
	ReadErr   error
	StreamErr error
}

// Err summarises the exit for a Failure.
func (e ChildExit) Err() error {
	err := fmt.Errorf("process exited with code %d signal %d", e.Status.Code, e.Status.Signal)
	if e.ReadErr != nil {
		err = fmt.Errorf("read provider output: %w (%w)", e.ReadErr, err)
	}
	if e.Stderr != "" {
		err = fmt.Errorf("%w: %s", err, e.Stderr)
	}
	if e.StreamErr != nil {
		err = fmt.Errorf("%w (stdio: %w)", err, e.StreamErr)
	}
	return err
}

// Child is a resident CLI process speaking one JSON message per line. onLine runs on the reader
// goroutine, so blocking in it stops reading stdout (backpressure). onExit runs once after both
// EOF and the exit callback.
type Child struct {
	procs  process.Manager
	clock  clock.Clock
	handle process.Handle

	writeMu sync.Mutex
	stderr  tailBuffer
	errMu   sync.Mutex
	streams error // stderr read and pipe close failures, reported in ChildExit.StreamErr
	exited  chan struct{}
	done    chan struct{}
	status  process.ExitStatus
	stopped func()
}

// ChildHooks receives a child's output lines, its single exit, and reader panics.
type ChildHooks struct {
	OnLine    func(line []byte)
	OnExit    func(ChildExit)
	OnPanic   func(error)
	OnStopped func() // called on process exit or a failed start
	Redact    Redactor
}

// StartChild starts spec with stdio and begins reading stdout and stderr.
func StartChild(ctx context.Context, procs process.Manager, clk clock.Clock, spec *process.Spec, hooks ChildHooks) (*Child, error) {
	c := &Child{procs: procs, clock: clk, exited: make(chan struct{}), done: make(chan struct{}), stopped: hooks.OnStopped}
	spec.Stdio = true
	handle, err := procs.Start(ctx, spec, c)
	if err != nil {
		if c.stopped != nil {
			c.stopped()
		}
		return nil, fmt.Errorf("start %s: %w", spec.Path, err)
	}
	c.handle = handle
	stderrDone := make(chan struct{})
	safego.Go(func() {
		defer close(stderrDone)
		_, copyErr := io.Copy(&c.stderr, handle.Stderr)
		c.recordStream(copyErr, handle.Stderr.Close())
	}, func(recovered any) { close(stderrDone); hooks.OnPanic(safego.Recovered(recovered)) })
	safego.Go(func() {
		readErr := c.readLines(hooks.OnLine)
		<-stderrDone
		<-c.exited
		close(c.done)
		hooks.OnExit(ChildExit{Status: c.status, Stderr: hooks.Redact.Text(c.stderr.String()), ReadErr: readErr, StreamErr: c.streamErr()})
	}, func(recovered any) { hooks.OnPanic(safego.Recovered(recovered)) })
	return c, nil
}

// OnExit implements process.Sink.
func (c *Child) OnExit(_ context.Context, _ string, status process.ExitStatus) error {
	c.status = status
	if c.stopped != nil {
		c.stopped()
	}
	close(c.exited)
	return nil
}

// Write sends one JSON message followed by a newline.
func (c *Child) Write(v any) error {
	data, err := json.Marshal(v)
	if err != nil {
		return fmt.Errorf("encode provider message: %w", err)
	}
	c.writeMu.Lock()
	defer c.writeMu.Unlock()
	if _, err := c.handle.Stdin.Write(append(data, '\n')); err != nil {
		return fmt.Errorf("write provider message: %w", err)
	}
	return nil
}

// Signal sends sig to the child's process group.
func (c *Child) Signal(ctx context.Context, sig process.Signal) error {
	if err := c.procs.Signal(ctx, c.handle.ID, sig); err != nil {
		return fmt.Errorf("signal provider process: %w", err)
	}
	return nil
}

// Stop closes stdin and escalates to SIGTERM and SIGKILL when the Child does not exit. It
// returns after the reader finished or ctx ends.
func (c *Child) Stop(ctx context.Context) error {
	c.writeMu.Lock()
	closeErr := c.handle.Stdin.Close()
	c.writeMu.Unlock()
	if c.waitFor(ctx, closeGrace) {
		return nil
	}
	termErr := c.Signal(ctx, syscall.SIGTERM)
	if c.waitFor(ctx, KillGrace) {
		return nil
	}
	killErr := c.Signal(ctx, syscall.SIGKILL)
	select {
	case <-c.done:
		return nil
	case <-ctx.Done():
		return fmt.Errorf("stop provider process: %w", errors.Join(ctx.Err(), closeErr, termErr, killErr))
	}
}

func (c *Child) readLines(onLine func([]byte)) error {
	defer func() { c.recordStream(c.handle.Stdout.Close()) }()
	reader := bufio.NewReaderSize(c.handle.Stdout, 64<<10)
	var long []byte
	for {
		part, err := reader.ReadSlice('\n')
		if errors.Is(err, bufio.ErrBufferFull) {
			if len(long)+len(part) > maxLineBytes {
				return errLineTooLong
			}
			long = append(long, part...)
			continue
		}
		line := part
		if long != nil {
			long = append(long, part...)
			line, long = long, nil
		}
		if trimmed := bytes.TrimSpace(line); len(trimmed) > 0 {
			onLine(trimmed)
		}
		if errors.Is(err, io.EOF) {
			return nil
		}
		if err != nil {
			return fmt.Errorf("read stdout: %w", err)
		}
	}
}

func (c *Child) recordStream(errs ...error) {
	c.errMu.Lock()
	defer c.errMu.Unlock()
	c.streams = errors.Join(append([]error{c.streams}, errs...)...)
}

func (c *Child) streamErr() error {
	c.errMu.Lock()
	defer c.errMu.Unlock()
	return c.streams
}

func (c *Child) waitFor(ctx context.Context, d time.Duration) bool {
	timer := c.clock.NewTimer(d)
	defer timer.Stop()
	select {
	case <-c.done:
		return true
	case <-timer.C():
		return false
	case <-ctx.Done():
		return false
	}
}

// tailBuffer keeps the last stderrTailMax bytes written to it.
type tailBuffer struct {
	mu   sync.Mutex
	data []byte
}

func (t *tailBuffer) Write(p []byte) (int, error) {
	t.add(p)
	return len(p), nil
}

func (t *tailBuffer) String() string {
	t.mu.Lock()
	defer t.mu.Unlock()
	return string(bytes.TrimSpace(t.data))
}

func (t *tailBuffer) add(p []byte) {
	t.mu.Lock()
	defer t.mu.Unlock()
	t.data = append(t.data, p...)
	if extra := len(t.data) - stderrTailMax; extra > 0 {
		t.data = append(t.data[:0], t.data[extra:]...)
	}
}

// RunResult is the output of a short command.
type RunResult struct {
	Stdout string
	Stderr string
	Status process.ExitStatus
}

// RunOnce runs a short command with stdin closed. After timeout it sends SIGTERM, and SIGKILL
// KillGrace later; it then returns an error wrapping context.DeadlineExceeded.
func RunOnce(ctx context.Context, procs process.Manager, clk clock.Clock, spec *process.Spec, timeout time.Duration) (RunResult, error) {
	return runCommand(ctx, procs, clk, spec, timeout, nil)
}

func runCommand(ctx context.Context, procs process.Manager, clk clock.Clock, spec *process.Spec, timeout time.Duration, input json.RawMessage) (RunResult, error) {
	var stdout tailBuffer
	exit := make(chan ChildExit, 2)
	c, err := StartChild(ctx, procs, clk, spec, ChildHooks{
		OnLine:  func(line []byte) { stdout.add(append(line, '\n')) },
		OnExit:  func(e ChildExit) { exit <- e },
		OnPanic: func(err error) { exit <- ChildExit{ReadErr: err} },
	})
	if err != nil {
		return RunResult{}, err
	}
	if len(input) > 0 {
		if err := c.Write(input); err != nil {
			return RunResult{}, errors.Join(fmt.Errorf("write command input: %w", err), c.Stop(context.WithoutCancel(ctx)))
		}
	}
	if err := c.handle.Stdin.Close(); err != nil {
		return RunResult{}, errors.Join(fmt.Errorf("close command stdin: %w", err), c.Stop(context.WithoutCancel(ctx)))
	}
	timer := clk.NewTimer(timeout)
	defer timer.Stop()
	select {
	case e := <-exit:
		return RunResult{Stdout: stdout.String(), Stderr: e.Stderr, Status: e.Status}, e.ReadErr
	case <-timer.C():
	case <-ctx.Done():
	}
	termErr := c.Signal(context.WithoutCancel(ctx), syscall.SIGTERM)
	if !c.waitFor(context.WithoutCancel(ctx), KillGrace) {
		termErr = errors.Join(termErr, c.Signal(context.WithoutCancel(ctx), syscall.SIGKILL))
	}
	return RunResult{}, fmt.Errorf("run %s: %w", spec.Path, errors.Join(context.DeadlineExceeded, ctx.Err(), termErr))
}
