// Package launch starts a single daemon through its public process protocol.
package launch

import (
	"bufio"
	"bytes"
	"context"
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"os"
	"os/exec"
	"path/filepath"
	"syscall"

	"github.com/chovy-ai/batonai/shared/handshake"
)

// Options selects the binary, isolated storage and daemon arguments.
type Options struct {
	Binary string
	Home   string
	Token  string
	Args   []string
}

// Result describes the settled process and its diagnostics.
type Result struct {
	Code   int
	Fatal  handshake.Fatal
	Stderr string
	Err    error
}

// Process owns a daemon's command pipe and wait result.
type Process struct {
	Token     string
	cmd       *exec.Cmd
	input     io.WriteCloser
	ready     chan struct{}
	done      chan struct{}
	handshake handshake.Ready
	result    Result
}

// Start starts a daemon with a private stdin pipe and ephemeral credentials.
func Start(ctx context.Context, options Options) (*Process, error) {
	if options.Home == "" || !filepath.IsAbs(options.Home) {
		return nil, errors.New("an absolute isolated daemon home is required")
	}
	if options.Token == "" {
		var token [32]byte
		if _, err := rand.Read(token[:]); err != nil {
			return nil, fmt.Errorf("generate daemon token: %w", err)
		}
		options.Token = hex.EncodeToString(token[:])
	}
	// The local caller explicitly supplies the daemon binary and its arguments.
	//nolint:gosec // The launch library intentionally executes the caller-selected daemon binary.
	cmd := exec.CommandContext(context.WithoutCancel(ctx), options.Binary, options.Args...)
	cmd.Env = append(os.Environ(), "BATONAI_HOME="+options.Home, "BATONAI_DAEMON_TOKEN="+options.Token)
	input, err := cmd.StdinPipe()
	if err != nil {
		return nil, fmt.Errorf("open daemon stdin: %w", err)
	}
	output, err := cmd.StdoutPipe()
	if err != nil {
		return nil, fmt.Errorf("open daemon stdout: %w", errors.Join(err, input.Close()))
	}
	stderr := &tail{}
	cmd.Stderr = stderr
	if err := cmd.Start(); err != nil {
		return nil, fmt.Errorf("start daemon: %w", errors.Join(err, input.Close(), output.Close()))
	}
	p := &Process{Token: options.Token, cmd: cmd, input: input, ready: make(chan struct{}), done: make(chan struct{})}
	go p.observe(output, stderr)
	return p, nil
}

// Ready waits for the verified process handshake or a fatal startup result.
func (p *Process) Ready(ctx context.Context) (handshake.Ready, error) {
	select {
	case <-p.ready:
		return p.handshake, nil
	default:
	}
	select {
	case <-p.ready:
		return p.handshake, nil
	case <-p.done:
		if p.result.Fatal.Reason != "" {
			return handshake.Ready{}, &handshake.ProcessError{Reason: p.result.Fatal.Reason, Err: errors.New(p.result.Fatal.Msg)}
		}
		return handshake.Ready{}, fmt.Errorf("daemon exited before ready (code %d): %s", p.result.Code, p.result.Stderr)
	case <-ctx.Done():
		return handshake.Ready{}, fmt.Errorf("wait for daemon ready: %w", ctx.Err())
	}
}

// Done closes after the process and its output are collected.
func (p *Process) Done() <-chan struct{} { return p.done }

// Wait returns the settled exit result.
func (p *Process) Wait() Result { <-p.done; return p.result }

// Signal delivers the requested signal to this owned daemon.
func (p *Process) Signal(signal os.Signal) error {
	if err := p.cmd.Process.Signal(signal); err != nil && !errors.Is(err, os.ErrProcessDone) {
		return fmt.Errorf("signal daemon: %w", err)
	}
	return nil
}

// CloseInput requests graceful shutdown. It is also closed by the OS if the caller dies.
func (p *Process) CloseInput() error {
	if err := p.input.Close(); err != nil && !errors.Is(err, os.ErrClosed) {
		return fmt.Errorf("close daemon stdin: %w", err)
	}
	return nil
}

// Stop requests graceful shutdown and escalates if the supplied time budget expires.
func (p *Process) Stop(ctx context.Context) error {
	if err := p.CloseInput(); err != nil {
		return err
	}
	select {
	case <-p.done:
		return nil
	case <-ctx.Done():
		return fmt.Errorf("daemon stop budget expired: %w", errors.Join(ctx.Err(), p.Signal(syscall.SIGKILL)))
	}
}

func (p *Process) observe(output io.Reader, stderr *tail) {
	defer close(p.done)
	lines := bufio.NewScanner(output)
	lines.Buffer(make([]byte, 4096), 1024*1024)
	for lines.Scan() {
		line := lines.Bytes()
		var kind struct{ Event string }
		if err := json.Unmarshal(line, &kind); err != nil {
			p.result.Err = errors.Join(p.result.Err, fmt.Errorf("decode daemon handshake: %w", err))
			continue
		}
		p.decodeEvent(kind.Event, line)
	}
	if err := lines.Err(); err != nil {
		p.result.Err = errors.Join(p.result.Err, err, p.Signal(syscall.SIGKILL))
	}
	p.result.Err = errors.Join(p.result.Err, p.cmd.Wait())
	if p.cmd.ProcessState != nil {
		p.result.Code = p.cmd.ProcessState.ExitCode()
	} else {
		p.result.Code = -1
	}
	p.result.Fatal.Msg = string(bytes.ReplaceAll([]byte(p.result.Fatal.Msg), []byte(p.Token), []byte("[redacted]")))
	p.result.Stderr = string(bytes.ReplaceAll(stderr.data, []byte(p.Token), []byte("[redacted]")))
}

func (p *Process) decodeEvent(kind string, line []byte) {
	switch kind {
	case handshake.ReadyEvent:
		if p.handshake.Event != "" {
			return
		}
		var ready handshake.Ready
		if err := json.Unmarshal(line, &ready); err != nil || ready.PID != p.cmd.Process.Pid ||
			ready.Port < 1 || ready.Port > 65535 || ready.CertPEM == "" || ready.Version == "" {
			p.result.Err = errors.Join(p.result.Err, errors.New("invalid daemon ready handshake"), err)
			return
		}
		p.handshake = ready
		close(p.ready)
	case handshake.FatalEvent:
		if err := json.Unmarshal(line, &p.result.Fatal); err != nil {
			p.result.Err = errors.Join(p.result.Err, err)
		}
	}
}

type tail struct{ data []byte }

func (t *tail) Write(data []byte) (int, error) {
	const limit = 8192
	t.data = append(t.data, data...)
	if len(t.data) > limit {
		t.data = append(t.data[:0], t.data[len(t.data)-limit:]...)
	}
	return len(data), nil
}
