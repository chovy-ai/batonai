package processimpl

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"os"
	"sync"
	"syscall"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/infra/clock"
	"github.com/chovy-ai/batonai/daemon/internal/infra/proc"
	"github.com/chovy-ai/batonai/daemon/internal/infra/safego"
	"github.com/chovy-ai/batonai/daemon/internal/platform/process"
)

const grace = 750 * time.Millisecond

type supervisor struct {
	clock    clock.Clock
	dir      *os.Root
	out      *json.Encoder
	logger   *slog.Logger
	mu       sync.Mutex
	groups   map[string]proc.Identity
	children sync.WaitGroup
}

// Supervise owns the child process groups until the daemon command pipe closes.
func Supervise(ctx context.Context, clk clock.Clock, directory string, input io.Reader, output io.Writer, logger *slog.Logger) (err error) {
	encoder := json.NewEncoder(output)
	root, err := os.OpenRoot(directory)
	if err != nil {
		return errors.Join(err, encoder.Encode(response{Error: err.Error()}))
	}
	defer func() { err = errors.Join(err, root.Close()) }()
	s := &supervisor{clock: clk, dir: root, out: encoder, logger: logger, groups: make(map[string]proc.Identity)}
	if err := s.recoverGroups(ctx); err != nil {
		return errors.Join(err, encoder.Encode(response{Error: err.Error()}))
	}
	if err := s.write(response{Ready: true}); err != nil {
		return err
	}
	defer s.shutdown(ctx)
	decoder := json.NewDecoder(input)
	for {
		var request command
		if err := decoder.Decode(&request); err != nil {
			if !errors.Is(err, io.EOF) {
				return fmt.Errorf("read supervisor command: %w", err)
			}
			return nil
		}
		if err := s.handle(ctx, &request); err != nil {
			return err
		}
	}
}

func (s *supervisor) handle(ctx context.Context, cmd *command) error {
	reply := response{Seq: cmd.Seq}
	var err error
	if cmd.Spec == nil {
		err = s.signal(cmd.ID, cmd.Signal)
	} else {
		err = s.start(ctx, cmd)
	}
	if err != nil {
		reply.Error = err.Error()
	}
	return s.write(reply)
}

func (s *supervisor) write(reply response) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if err := s.out.Encode(reply); err != nil {
		return fmt.Errorf("write supervisor response: %w", err)
	}
	return nil
}

func (s *supervisor) signal(id string, signal process.Signal) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	group, ok := s.groups[id]
	if !ok {
		return errors.New("unknown process execution")
	}
	if err := proc.SignalGroup(group.Group, signal); err != nil {
		return fmt.Errorf("signal execution: %w", err)
	}
	return nil
}

func (s *supervisor) start(ctx context.Context, cmd *command) error {
	env := cmd.Spec.Env
	if env == nil {
		env = os.Environ()
	}
	child, err := proc.Start(cmd.Spec.Path, cmd.Spec.Args, proc.ChildEnv(env, cmd.Parent), cmd.Spec.Dir, nil)
	if err != nil {
		return fmt.Errorf("start guarded execution: %w", err)
	}
	identity, err := proc.Inspect(child.Pid)
	if err != nil {
		return reapFailedStart(child, err)
	}
	if err := s.save(cmd.ID, identity); err != nil {
		return reapFailedStart(child, err)
	}
	s.mu.Lock()
	s.groups[cmd.ID] = identity
	s.mu.Unlock()
	s.children.Add(1)
	safego.Go(func() {
		defer s.children.Done()
		s.waitChild(ctx, cmd.ID, child, identity)
	}, func(recovered any) {
		s.logger.ErrorContext(ctx, "watch child panicked", "run_id", cmd.ID, "error", safego.Recovered(recovered))
	})
	return nil
}

func reapFailedStart(child *os.Process, cause error) error {
	signalErr := proc.SignalGroup(child.Pid, syscall.SIGKILL)
	_, waitErr := child.Wait()
	return errors.Join(cause, signalErr, waitErr)
}

func (s *supervisor) waitChild(ctx context.Context, id string, child *os.Process, group proc.Identity) {
	state, err := child.Wait()
	if err != nil {
		s.logger.WarnContext(ctx, "wait for child failed", "run_id", id, "error", err)
	}
	s.cleanGroup(ctx, id, group)
	status := process.ExitStatus{Code: -1}
	if state != nil {
		status.Code = state.ExitCode()
		if wait, ok := state.Sys().(syscall.WaitStatus); ok && wait.Signaled() {
			status.Signal = wait.Signal()
		}
	}
	if err := s.write(response{ID: id, Exit: &status}); err != nil {
		s.logger.DebugContext(ctx, "daemon stopped receiving exits", "run_id", id, "error", err)
	}
}

func (s *supervisor) cleanGroup(ctx context.Context, id string, group proc.Identity) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if err := proc.SignalGroup(group.Group, syscall.SIGKILL); err != nil {
		s.logger.WarnContext(ctx, "kill remaining child group failed", "run_id", id, "error", err)
		return
	}
	delete(s.groups, id)
	s.remove(ctx, id)
}

func (s *supervisor) shutdown(ctx context.Context) {
	if s.signalAll(ctx, syscall.SIGTERM) != 0 {
		<-s.clock.NewTimer(grace).C()
		s.signalAll(ctx, syscall.SIGKILL)
	}
	s.children.Wait()
}

func (s *supervisor) signalAll(ctx context.Context, signal syscall.Signal) int {
	s.mu.Lock()
	defer s.mu.Unlock()
	for id, group := range s.groups {
		if err := proc.SignalGroup(group.Group, signal); err != nil {
			s.logger.WarnContext(ctx, "terminate process group failed", "run_id", id, "error", err)
		}
	}
	return len(s.groups)
}
