// Command batonctl runs the isolated daemon verification workflow.
package main

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"os/exec"
	"os/signal"
	"path/filepath"
	"syscall"
	"time"

	"connectrpc.com/connect"

	"github.com/chovy-ai/batonai/devtools/internal/daemonapi"
	"github.com/chovy-ai/batonai/devtools/internal/lab"
	"github.com/chovy-ai/batonai/shared/gen/batonai/lab/v1/labv1connect"
)

type usageError struct{ msg string }

func (e *usageError) Error() string { return e.msg }

type unavailableError struct{ err error }

func (e *unavailableError) Error() string { return e.err.Error() }
func (e *unavailableError) Unwrap() error { return e.err }

type cli struct {
	rpc labv1connect.LabServiceClient
	bin string
	out io.Writer
}

func main() {
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	code := run(ctx, os.Args[1:])
	stop()
	os.Exit(code)
}

func run(ctx context.Context, args []string) int {
	err := execute(ctx, args)
	if err == nil {
		return 0
	}
	if reportErr := json.NewEncoder(os.Stderr).Encode(errorOutput(err)); reportErr != nil {
		return 1
	}
	if _, ok := errors.AsType[*usageError](err); ok {
		return 2
	}
	if _, ok := errors.AsType[*unavailableError](err); ok || connect.CodeOf(err) == connect.CodeNotFound {
		return 3
	}
	return 1
}

type toolError struct {
	Message     string `json:"msg"`
	ConnectCode string `json:"connect_code"`
}

func errorOutput(err error) any {
	if remote, ok := errors.AsType[*daemonapi.CallError](err); ok {
		return remote
	}
	return toolError{Message: err.Error(), ConnectCode: connect.CodeOf(err).String()}
}

func execute(ctx context.Context, args []string) error {
	if len(args) == 0 {
		return &usageError{"expected up, status, methods, call, watch, logs, db, evidence, snapshot, renew, down, gc or token"}
	}
	if args[0] == "token" {
		return signToken(args[1:], os.Stdout, time.Now())
	}
	_, socket, err := lab.Paths()
	if err != nil {
		return &unavailableError{err}
	}
	executable, err := os.Executable()
	if err != nil {
		return &unavailableError{err}
	}
	bin := filepath.Dir(executable)
	client, transport := lab.Client(socket)
	defer transport.CloseIdleConnections()
	if len(args) == 2 && args[0] == "lab" && args[1] == "restart" {
		if err := restart(ctx, transport); err != nil {
			return err
		}
	}
	if err := connectLab(ctx, transport, bin); err != nil {
		return &unavailableError{err}
	}
	if args[0] == "lab" {
		if len(args) != 2 || args[1] != "restart" {
			return &usageError{"expected lab restart"}
		}
		output := cli{out: os.Stdout}
		return output.json(map[string]string{"status": "ready"})
	}
	app := cli{rpc: client, bin: bin, out: os.Stdout}
	return app.dispatch(ctx, args[0], args[1:])
}

func connectLab(ctx context.Context, transport *http.Client, bin string) error {
	ready, err := health(ctx, transport)
	if err != nil || ready {
		return err
	}
	//nolint:gosec // The sibling batonlab executable is selected by this installation.
	cmd := exec.CommandContext(context.WithoutCancel(ctx), filepath.Join(bin, "batonlab"))
	cmd.SysProcAttr = &syscall.SysProcAttr{Setsid: true}
	if err := cmd.Start(); err != nil {
		return fmt.Errorf("start batonlab: %w", err)
	}
	if err := cmd.Process.Release(); err != nil {
		return fmt.Errorf("detach batonlab: %w", err)
	}
	ctx, cancel := context.WithTimeout(ctx, 5*time.Second)
	defer cancel()
	ticker := time.NewTicker(50 * time.Millisecond)
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			return fmt.Errorf("wait for batonlab socket: %w", ctx.Err())
		case <-ticker.C:
			ready, err := health(ctx, transport)
			if err != nil || ready {
				return err
			}
		}
	}
}

func health(ctx context.Context, transport *http.Client) (bool, error) {
	status, err := endpoint(ctx, transport, http.MethodGet, "/health")
	switch {
	case errors.Is(err, syscall.ENOENT), errors.Is(err, syscall.ECONNREFUSED):
		return false, nil
	case err != nil:
		return false, err
	case status == http.StatusNoContent:
		return true, nil
	case status == http.StatusPreconditionFailed:
		return false, errors.New("batonlab version differs. Run batonctl lab restart")
	default:
		return false, fmt.Errorf("unexpected batonlab HTTP status %d", status)
	}
}

func restart(ctx context.Context, transport *http.Client) error {
	status, err := endpoint(ctx, transport, http.MethodPost, "/restart")
	if err != nil {
		return nil // An absent lab will be started by connectLab.
	}
	if status != http.StatusNoContent {
		return errors.New("stop active instances before restarting batonlab")
	}
	ctx, cancel := context.WithTimeout(ctx, 5*time.Second)
	defer cancel()
	ticker := time.NewTicker(50 * time.Millisecond)
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			return fmt.Errorf("wait for lab restart: %w", ctx.Err())
		case <-ticker.C:
			if status, err := endpoint(ctx, transport, http.MethodGet, "/health"); err != nil || status == 0 {
				return nil
			}
		}
	}
}

func endpoint(ctx context.Context, transport *http.Client, method, path string) (int, error) {
	ctx, cancel := context.WithTimeout(ctx, time.Second)
	defer cancel()
	request, err := http.NewRequestWithContext(ctx, method, "http://localhost"+path, nil)
	if err != nil {
		return 0, fmt.Errorf("prepare lab socket check: %w", err)
	}
	response, err := transport.Do(request)
	if err != nil {
		return 0, fmt.Errorf("check lab socket: %w", err)
	}
	_, readErr := io.Copy(io.Discard, response.Body)
	if err := errors.Join(readErr, response.Body.Close()); err != nil {
		return 0, fmt.Errorf("read lab socket check: %w", err)
	}
	return response.StatusCode, nil
}

func (c *cli) json(value any) error {
	if err := json.NewEncoder(c.out).Encode(value); err != nil {
		return fmt.Errorf("write batonctl JSON: %w", err)
	}
	return nil
}

func (c *cli) dispatch(ctx context.Context, command string, args []string) error {
	switch command {
	case "up":
		return c.up(ctx, args)
	case "status":
		return c.status(ctx, args)
	case "down":
		return c.down(ctx, args)
	case "renew":
		return c.renew(ctx, args)
	case "gc":
		return c.gc(ctx, args)
	case "methods", "call", "watch":
		return c.daemon(ctx, command, args)
	case "logs":
		return c.logs(ctx, args)
	case "db":
		return c.db(ctx, args)
	case "evidence":
		return c.evidence(ctx, args)
	case "snapshot":
		return c.snapshot(ctx, args)
	default:
		return &usageError{"unknown command: " + command}
	}
}
