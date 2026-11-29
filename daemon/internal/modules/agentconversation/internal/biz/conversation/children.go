package conversation

import (
	"context"
	"fmt"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	"github.com/chovy-ai/batonai/shared/errs"
)

// ObserveEvents registers a committed-event observer during module assembly.
func (m *Manager) ObserveEvents(observe contract.SessionEventObserver) {
	m.observers = append(m.observers, observe)
}

// BeforeDelete registers child cleanup that joins the parent's delete transaction.
func (m *Manager) BeforeDelete(hook func(context.Context, string) error) {
	m.beforeDelete = append(m.beforeDelete, hook)
}

// CreateChild creates the owner row and runtime session under an arbitrary main session.
func (m *Manager) CreateChild(ctx context.Context, in *contract.ChildInput) (contract.Child, error) {
	if in == nil || in.ParentSessionID == "" || !ValidProvider(in.Provider) {
		return contract.Child{}, errs.ErrInvalidArgument
	}
	id, err := m.NewID()
	if err != nil {
		return contract.Child{}, err
	}
	var out contract.Child
	err = m.tx.InTx(ctx, func(ctx context.Context) error {
		rt, err := m.runtime.CreateChild(ctx, &RuntimeCreateInput{ConversationID: id, ParentSessionID: in.ParentSessionID, Provider: in.Provider, Cwd: in.Cwd, Title: in.Title, Settings: contract.Settings{Model: in.Model, ReasoningEffort: in.ReasoningEffort, PermissionMode: in.PermissionMode}})
		if err != nil {
			return fmt.Errorf("create child conversation: %w", err)
		}
		if err := m.repo.InsertChildConversation(ctx, id, rt.ID, in.Title, TitleManual, m.clock.Now().UnixMilli()); err != nil {
			return fmt.Errorf("insert child conversation owner: %w", err)
		}
		if err := m.Change(ctx, id, func(u *ChangeUnit) error { u.Summary = true; return nil }); err != nil {
			return err
		}
		out = contract.Child{ConversationID: id, SessionID: rt.ID}
		return nil
	})
	if err != nil {
		return out, fmt.Errorf("create child conversation: %w", err)
	}
	return out, nil
}

// CancelChild stops precisely the delegated turn without pausing the child's queue.
func (m *Manager) CancelChild(ctx context.Context, id, turnID string) error {
	err := m.tx.InTx(ctx, func(ctx context.Context) error {
		rt, err := m.runtime.Get(ctx, id)
		if err != nil {
			return fmt.Errorf("read child conversation session: %w", err)
		}
		follow, err := m.runtime.CancelChild(ctx, rt.ParentSessionID, id, turnID)
		if err != nil {
			return fmt.Errorf("cancel child conversation turn: %w", err)
		}
		m.tx.AfterCommit(ctx, func(post context.Context) {
			if follow != nil {
				if err := follow(post); err != nil {
					m.logger.ErrorContext(post, "deliver child cancellation", "error", err)
				}
			}
		})
		return nil
	})
	if err != nil {
		return fmt.Errorf("cancel child conversation: %w", err)
	}
	return nil
}

// DeleteChild is the parent-owned deletion path used before deleting a main session.
func (m *Manager) DeleteChild(ctx context.Context, id string) error {
	rt, err := m.runtime.Get(ctx, id)
	if err != nil {
		return fmt.Errorf("read child conversation owner: %w", err)
	}
	if rt.ParentSessionID == "" {
		return errs.ErrInvalidArgument
	}
	return m.deleteConversation(ctx, rt.OwnerID, true)
}
