package workspacecapture

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"strings"
	"syscall"

	"github.com/chovy-ai/batonai/daemon/internal/infra/proc"
	"github.com/chovy-ai/batonai/daemon/internal/infra/safego"
	"github.com/chovy-ai/batonai/daemon/internal/platform/process"
)

func insideWorktree(cwd string) bool {
	for folder := cwd; ; folder = filepath.Dir(folder) {
		if _, err := os.Lstat(filepath.Join(folder, ".git")); err == nil {
			return true
		}
		if filepath.Dir(folder) == folder {
			return false
		}
	}
}

func gitFiles(ctx context.Context, processes process.Manager, cwd string) ([]string, map[string]bool, error) {
	if processes == nil || !insideWorktree(cwd) {
		return nil, nil, nil
	}
	git, err := proc.LookPath("git")
	if err != nil {
		return nil, nil, fmt.Errorf("find git for workspace observation: %w", err)
	}
	files, err := listGitFiles(ctx, processes, git, cwd, "--cached", "--others", "--exclude-standard")
	if err != nil {
		return nil, nil, err
	}
	ignored, err := listGitFiles(ctx, processes, git, cwd, "--others", "--ignored", "--exclude-standard", "--directory")
	if err != nil {
		return nil, nil, err
	}
	omitted := make(map[string]bool, len(ignored))
	for _, name := range ignored {
		omitted[strings.TrimSuffix(name, "/")] = true
	}
	return files, omitted, nil
}

func listGitFiles(ctx context.Context, processes process.Manager, git, cwd string, options ...string) ([]string, error) {
	env := []string{"GIT_OPTIONAL_LOCKS=0", "GIT_TERMINAL_PROMPT=0"}
	for _, entry := range os.Environ() {
		if !strings.HasPrefix(entry, "GIT_") {
			env = append(env, entry)
		}
	}
	args := append([]string{"-c", "core.fsmonitor=false", "ls-files", "-z"}, options...)
	args = append(args, "--", ".")
	raw, err := readListing(ctx, processes, &process.Spec{Path: git, Args: args, Dir: cwd, Env: env, Stdio: true})
	if err != nil {
		return nil, err
	}
	names := make([]string, 0)
	for name := range bytes.SplitSeq(raw, []byte{0}) {
		if len(name) != 0 {
			names = append(names, string(name))
		}
	}
	return names, nil
}

type listingExit chan process.ExitStatus

func (done listingExit) OnExit(_ context.Context, _ string, result process.ExitStatus) error {
	done <- result
	return nil
}

type listingData struct {
	bytes []byte
	err   error
}

const maxGitListingBytes = 4 << 20

func readListing(ctx context.Context, processes process.Manager, spec *process.Spec) (_ []byte, err error) {
	exit := make(listingExit, 1)
	handle, err := processes.Start(ctx, spec, exit)
	if err != nil {
		return nil, fmt.Errorf("start git workspace listing: %w", err)
	}
	if err := handle.Stdin.Close(); err != nil {
		cleanup := processes.Signal(context.WithoutCancel(ctx), handle.ID, syscall.SIGKILL)
		return nil, errors.Join(err, handle.Stdout.Close(), handle.Stderr.Close(), cleanup)
	}
	out, stderr := make(chan listingData, 1), make(chan error, 1)
	safego.Go(func() {
		body, readErr := io.ReadAll(io.LimitReader(handle.Stdout, maxGitListingBytes+1))
		out <- listingData{body, errors.Join(readErr, handle.Stdout.Close())}
	}, func(value any) { out <- listingData{err: safego.Recovered(value)} })
	safego.Go(func() {
		_, readErr := io.Copy(io.Discard, handle.Stderr)
		stderr <- errors.Join(readErr, handle.Stderr.Close())
	}, func(value any) { stderr <- safego.Recovered(value) })
	var data listingData
	select {
	case data = <-out:
	case <-ctx.Done():
		return nil, endListing(ctx, processes, handle.ID)
	}
	select {
	case result := <-exit:
		readErr := errors.Join(data.err, <-stderr)
		if result.Code != 0 || result.Signal != 0 || len(data.bytes) > maxGitListingBytes || readErr != nil {
			return nil, fmt.Errorf("git did not finish listing workspace files (exit %d): %w", result.Code, errors.Join(readErr, os.ErrInvalid))
		}
		return data.bytes, nil
	case <-ctx.Done():
		return nil, endListing(ctx, processes, handle.ID)
	}
}

func endListing(ctx context.Context, processes process.Manager, id string) error {
	return fmt.Errorf("stop git workspace listing: %w", errors.Join(ctx.Err(), processes.Signal(context.WithoutCancel(ctx), id, syscall.SIGKILL)))
}
