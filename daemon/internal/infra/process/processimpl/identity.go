package processimpl

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"strings"
	"syscall"

	"github.com/google/uuid"

	"github.com/chovy-ai/batonai/daemon/internal/shared/proc"
)

func identityPath(id string) string { return filepath.Join("children", id+".json") }

func (s *supervisor) save(id string, identity proc.Identity) error {
	if err := uuid.Validate(id); err != nil {
		return fmt.Errorf("validate execution ID: %w", err)
	}
	data, err := json.Marshal(identity)
	if err != nil {
		return fmt.Errorf("encode child identity: %w", err)
	}
	path := identityPath(id)
	if err := s.dir.WriteFile(path+".tmp", data, 0o600); err != nil {
		return fmt.Errorf("write child identity: %w", err)
	}
	if err := s.dir.Rename(path+".tmp", path); err != nil {
		return fmt.Errorf("publish child identity: %w", err)
	}
	return nil
}

func (s *supervisor) remove(ctx context.Context, id string) {
	if err := s.dir.Remove(identityPath(id)); err != nil && !errors.Is(err, fs.ErrNotExist) {
		s.logger.WarnContext(ctx, "remove child identity failed", "execution_id", id, "error", err)
	}
}

func (s *supervisor) recoverGroups(ctx context.Context) error {
	if err := s.dir.MkdirAll("children", 0o700); err != nil {
		return fmt.Errorf("create child identity directory: %w", err)
	}
	entries, err := fs.ReadDir(s.dir.FS(), "children")
	if err != nil {
		return fmt.Errorf("list previous child identities: %w", err)
	}
	residual := make(map[string]proc.Identity)
	for _, entry := range entries {
		id, ok := strings.CutSuffix(entry.Name(), ".json")
		if entry.IsDir() || !ok || uuid.Validate(id) != nil {
			continue
		}
		if identity, ok := s.verify(ctx, id); ok {
			if err := proc.SignalGroup(identity.Group, syscall.SIGTERM); err != nil {
				s.logger.WarnContext(ctx, "stop previous process group failed", "execution_id", id, "error", err)
			}
			residual[id] = identity
		}
	}
	if len(residual) == 0 {
		return nil
	}
	<-s.clock.NewTimer(grace).C()
	for id, previous := range residual {
		if current, err := proc.Inspect(previous.PID); err == nil && current == previous {
			if err := proc.SignalGroup(current.Group, syscall.SIGKILL); err != nil {
				s.logger.WarnContext(ctx, "kill previous process group failed", "execution_id", id, "error", err)
				continue
			}
		}
		s.remove(ctx, id)
	}
	return nil
}

func (s *supervisor) verify(ctx context.Context, id string) (proc.Identity, bool) {
	var saved proc.Identity
	data, err := s.dir.ReadFile(identityPath(id))
	if err == nil {
		err = json.Unmarshal(data, &saved)
	}
	if err != nil {
		s.logger.WarnContext(ctx, "read previous child identity failed", "execution_id", id, "error", err)
		return saved, false
	}
	if saved.StartedAt.IsZero() {
		s.logger.WarnContext(ctx, "skip previous child identity without a start time", "execution_id", id)
		s.remove(ctx, id)
		return saved, false
	}
	current, err := proc.Inspect(saved.PID)
	if err != nil || current != saved || saved.PID != saved.Group || saved.PID <= 1 {
		s.logger.WarnContext(ctx, "skip unmatched previous child identity", "execution_id", id, "error", err)
		if err == nil || errors.Is(err, syscall.ESRCH) || errors.Is(err, os.ErrNotExist) {
			s.remove(ctx, id)
		}
		return saved, false
	}
	return saved, true
}
