package processimpl

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net"
	"os"
	"sync"
	"syscall"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/infra/process"
	"github.com/chovy-ai/batonai/daemon/internal/shared/clock"
	"github.com/chovy-ai/batonai/daemon/internal/shared/proc"
	"github.com/chovy-ai/batonai/daemon/internal/shared/safego"
)

const grace = 750 * time.Millisecond

type supervisor struct {
	clock    clock.Clock
	dir      *os.Root
	out      *json.Encoder
	rights   *net.UnixConn
	logger   *slog.Logger
	mu       sync.Mutex
	groups   map[string]proc.Identity
	children sync.WaitGroup
}

// Supervise owns the child process groups until the daemon command pipe closes. rights is the
// socket carrying stdio descriptors; when it is nil, starts that request stdio fail.
func Supervise(ctx context.Context, clk clock.Clock, directory string, input io.Reader, output io.Writer, rights *os.File, logger *slog.Logger) (err error) {
	encoder := json.NewEncoder(output)
	root, err := os.OpenRoot(directory)
	if err != nil {
		return errors.Join(err, encoder.Encode(response{Msg: err.Error()}))
	}
	defer func() { err = errors.Join(err, root.Close()) }()
	s := &supervisor{clock: clk, dir: root, out: encoder, logger: logger, groups: make(map[string]proc.Identity)}
	if rights != nil {
		if s.rights, err = rightsConn(rights); err != nil {
			return errors.Join(err, encoder.Encode(response{Msg: err.Error()}))
		}
		defer func() { err = errors.Join(err, s.rights.Close()) }()
	}
	if err := s.recoverGroups(ctx); err != nil {
		return errors.Join(err, encoder.Encode(response{Msg: err.Error()}))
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
		err = s.signal(cmd.ExecutionID, cmd.Signal)
	} else {
		err = s.start(ctx, cmd)
	}
	if err != nil {
		reply.Msg = err.Error()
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
	files, err := s.stdio(cmd)
	if err != nil {
		return err
	}
	child, err := proc.Start(cmd.Spec.Path, cmd.Spec.Args, proc.ChildEnv(env, cmd.TraceParent), cmd.Spec.Dir, files)
	// The child holds its own copies; the supervisor's must be closed so the daemon sees EOF.
	closeErr := closeFiles(files)
	if err != nil {
		return fmt.Errorf("start guarded execution: %w", errors.Join(err, closeErr))
	}
	if closeErr != nil {
		s.logger.WarnContext(ctx, "close supervisor stdio copies failed", "execution_id", cmd.ExecutionID, "error", closeErr)
	}
	identity, err := proc.Inspect(child.Pid)
	if err != nil {
		return reapFailedStart(child, err)
	}
	if err := s.save(cmd.ExecutionID, identity); err != nil {
		return reapFailedStart(child, err)
	}
	s.mu.Lock()
	s.groups[cmd.ExecutionID] = identity
	s.mu.Unlock()
	s.children.Add(1)
	safego.Go(func() {
		defer s.children.Done()
		s.waitChild(ctx, cmd.ExecutionID, child, identity)
	}, func(recovered any) {
		s.logger.ErrorContext(ctx, "watch child panicked", "execution_id", cmd.ExecutionID, "error", safego.Recovered(recovered))
	})
	return nil
}

// stdio returns the descriptors sent for this execution, or /dev/null for all three streams.
func (s *supervisor) stdio(cmd *command) ([]*os.File, error) {
	if cmd.Spec.Stdio {
		return receiveFiles(s.rights, cmd.ExecutionID)
	}
	null, err := os.OpenFile(os.DevNull, os.O_RDWR, 0)
	if err != nil {
		return nil, fmt.Errorf("open null device for child: %w", err)
	}
	return []*os.File{null, null, null}, nil
}

func reapFailedStart(child *os.Process, cause error) error {
	signalErr := proc.SignalGroup(child.Pid, syscall.SIGKILL)
	_, waitErr := child.Wait()
	return errors.Join(cause, signalErr, waitErr)
}

func (s *supervisor) waitChild(ctx context.Context, id string, child *os.Process, group proc.Identity) {
	state, err := child.Wait()
	if err != nil {
		s.logger.WarnContext(ctx, "wait for child failed", "execution_id", id, "error", err)
	}
	s.cleanGroup(ctx, id, group)
	status := process.ExitStatus{Code: -1}
	if state != nil {
		status.Code = state.ExitCode()
		if wait, ok := state.Sys().(syscall.WaitStatus); ok && wait.Signaled() {
			status.Signal = wait.Signal()
		}
	}
	if err := s.write(response{ExecutionID: id, Exit: &status}); err != nil {
		s.logger.DebugContext(ctx, "daemon stopped receiving exits", "execution_id", id, "error", err)
	}
}

func (s *supervisor) cleanGroup(ctx context.Context, id string, group proc.Identity) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if err := proc.SignalGroup(group.Group, syscall.SIGKILL); err != nil {
		s.logger.WarnContext(ctx, "kill remaining child group failed", "execution_id", id, "error", err)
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
			s.logger.WarnContext(ctx, "terminate process group failed", "execution_id", id, "error", err)
		}
	}
	return len(s.groups)
}
