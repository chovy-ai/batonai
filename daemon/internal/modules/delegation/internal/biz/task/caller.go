package task

import (
	"context"
	"fmt"

	"github.com/chovy-ai/batonai/daemon/internal/modules/delegation/contract"
)

func (m *Manager) caller(ctx context.Context, in contract.Caller, running bool) (contract.Session, error) {
	if in.SessionID == "" || !m.tokens.Verify(contract.TokenPrefix+in.SessionID, in.Token) {
		return contract.Session{}, contract.ErrCallerInvalid
	}
	rt, err := m.runtime.Get(ctx, in.SessionID)
	if err != nil {
		return rt, fmt.Errorf("read delegation caller: %w", err)
	}
	owner, err := m.owners.State(ctx, &rt)
	if err != nil {
		return rt, operationError("read session owner", err)
	}
	if rt.Kind != "main" || !owner.CanDelegate || owner.Archived {
		return rt, contract.ErrCallerInvalid
	}
	if running && rt.ActiveTurnID == "" {
		return rt, contract.ErrNoRunningTurn
	}
	return rt, nil
}

func (m *Manager) owned(ctx context.Context, parent, id string) (Record, error) {
	r, err := m.repo.Task(ctx, id)
	if err != nil {
		return r, operationError("read delegated task", err)
	}
	if r.ParentID != parent {
		return Record{}, contract.ErrTaskNotFound
	}
	return r, nil
}
