package worktreeimpl

import (
	"context"
	"errors"
	"fmt"
	"io"
	"os"
	"strings"
	"syscall"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/infra/process"
	"github.com/chovy-ai/batonai/daemon/internal/shared/proc"
	"github.com/chovy-ai/batonai/daemon/internal/shared/safego"
)

const (
	gitCommandTimeout = 2 * time.Minute
	maxGitOutputBytes = 4 << 20
)

type gitExit chan process.ExitStatus

func (done gitExit) OnExit(_ context.Context, _ string, result process.ExitStatus) error {
	done <- result
	return nil
}

type streamChunk struct {
	data []byte
	err  error
}

type gitResult struct {
	stdout   string
	stderr   string
	exitCode int
}

func runGit(ctx context.Context, processes process.Manager, dir string, args ...string) (gitResult, error) {
	gitBin, err := proc.LookPath("git")
	if err != nil {
		return gitResult{}, fmt.Errorf("locate git executable: %w", err)
	}
	cmdCtx, cancel := context.WithTimeout(ctx, gitCommandTimeout)
	defer cancel()

	env := cleanGitEnv()
	fullArgs := append([]string{"-c", "core.fsmonitor=false"}, args...)
	exit := make(gitExit, 1)
	handle, err := processes.Start(cmdCtx, &process.Spec{
		Path:  gitBin,
		Args:  fullArgs,
		Dir:   dir,
		Env:   env,
		Stdio: true,
	}, exit)
	if err != nil {
		return gitResult{}, fmt.Errorf("start git %v: %w", args, err)
	}
	if closeErr := handle.Stdin.Close(); closeErr != nil {
		killErr := processes.Signal(context.WithoutCancel(cmdCtx), handle.ID, syscall.SIGKILL)
		return gitResult{}, errors.Join(closeErr, handle.Stdout.Close(), handle.Stderr.Close(), killErr)
	}

	outCh := make(chan streamChunk, 1)
	errCh := make(chan streamChunk, 1)
	safego.Go(func() {
		body, readErr := io.ReadAll(io.LimitReader(handle.Stdout, maxGitOutputBytes+1))
		outCh <- streamChunk{data: body, err: errors.Join(readErr, handle.Stdout.Close())}
	}, func(v any) { outCh <- streamChunk{err: safego.Recovered(v)} })
	safego.Go(func() {
		body, readErr := io.ReadAll(io.LimitReader(handle.Stderr, maxGitOutputBytes+1))
		errCh <- streamChunk{data: body, err: errors.Join(readErr, handle.Stderr.Close())}
	}, func(v any) { errCh <- streamChunk{err: safego.Recovered(v)} })

	var outData, errData streamChunk
	select {
	case outData = <-outCh:
	case <-cmdCtx.Done():
		return gitResult{}, stopGit(cmdCtx, processes, handle.ID)
	}
	select {
	case errData = <-errCh:
	case <-cmdCtx.Done():
		return gitResult{}, stopGit(cmdCtx, processes, handle.ID)
	}
	select {
	case status := <-exit:
		readErr := errors.Join(outData.err, errData.err)
		if readErr != nil {
			return gitResult{}, fmt.Errorf("read git output: %w", readErr)
		}
		if status.Signal != 0 {
			return gitResult{
				stdout:   string(outData.data),
				stderr:   string(errData.data),
				exitCode: -1,
			}, fmt.Errorf("git terminated by signal %d: %s", status.Signal, strings.TrimSpace(string(errData.data)))
		}
		return gitResult{
			stdout:   string(outData.data),
			stderr:   string(errData.data),
			exitCode: status.Code,
		}, nil
	case <-cmdCtx.Done():
		return gitResult{}, stopGit(cmdCtx, processes, handle.ID)
	}
}

func stopGit(ctx context.Context, processes process.Manager, id string) error {
	return fmt.Errorf("stop git command: %w", errors.Join(ctx.Err(), processes.Signal(context.WithoutCancel(ctx), id, syscall.SIGKILL)))
}

func cleanGitEnv() []string {
	env := []string{
		"GIT_OPTIONAL_LOCKS=0",
		"GIT_TERMINAL_PROMPT=0",
		"LC_ALL=C",
	}
	for _, entry := range os.Environ() {
		if strings.HasPrefix(entry, "GIT_") || strings.HasPrefix(entry, "LC_ALL=") {
			continue
		}
		env = append(env, entry)
	}
	return env
}
