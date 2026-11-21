package errmap

import (
	"context"
	"errors"
	"fmt"
	"testing"

	"github.com/chovy-ai/batonai/daemon/internal/biz/agent"
	"github.com/chovy-ai/batonai/daemon/internal/biz/example"
	"github.com/chovy-ai/batonai/daemon/internal/infra/store/sqlite"
	"github.com/chovy-ai/batonai/shared/errs"
)

func TestClassify(t *testing.T) {
	t.Parallel()
	outer := example.ErrNotFound.With("id", "example")
	for _, tc := range []struct {
		err  error
		want *errs.Error
	}{
		{fmt.Errorf("read record: %w: %w", outer, context.Canceled), outer},
		{fmt.Errorf("save record: %w", sqlite.ErrBusy), sqlite.ErrBusy},
		{fmt.Errorf("call: %w", context.DeadlineExceeded), errs.ErrTimeout},
		{fmt.Errorf("call: %w", context.Canceled), errs.ErrCancelled},
		{errors.New("unexpected"), errs.ErrInternal},
	} {
		if got := Classify(tc.err); got != tc.want {
			t.Errorf("classify(%v) = %d; want %d", tc.err, got.Code(), tc.want.Code())
		}
	}
}

func TestClassifyAgentCodes(t *testing.T) {
	t.Parallel()
	for _, want := range []*errs.Error{
		agent.ErrAgentNotFound, agent.ErrAgentArchived, agent.ErrAgentNameUsed, agent.ErrSkillNotFound,
		agent.ErrSkillNameUsed, agent.ErrInvalidSkillName, agent.ErrInvalidSkillPath, agent.ErrInvalidAgentLaunch,
		agent.ErrInvalidAgentName, agent.ErrInvalidAgentAvatar, agent.ErrAgentSkillNotFound,
		agent.ErrMemoryNotFound, agent.ErrMemoryExists, agent.ErrMemoryConflict, agent.ErrMemoryTooLarge,
		agent.ErrInvalidMemoryPath, agent.ErrInvalidMemory, agent.ErrInvalidMemoryToken,
		agent.ErrSessionNotFound, agent.ErrDirectoryLocked, agent.ErrInteractionNotPending, agent.ErrInvalidAnswer,
	} {
		err := fmt.Errorf("save definition: %w: %w", want, context.Canceled)
		if got := Classify(err); got != want {
			t.Errorf("classify(%v) = %d; want %d", err, got.Code(), want.Code())
		}
	}
}
