package conversation

import (
	"context"
	"errors"
	"fmt"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
)

// removal is what a deleted session leaves for after commit.
type removal struct {
	id      string
	main    bool
	running bool
	natives []string
}

// DeleteConversation deletes a main session and its descendants (§4.13); a child fails with
// contract.ErrDelegationDeleteNotAllowed. When the caller owns the transaction, failures to close
// the deleted provider sessions are returned after commit.
func (e *Engine) DeleteConversation(ctx context.Context, id string) error {
	return e.remove(ctx, id, false)
}

// DeleteChild deletes a child session and its descendants; a main session or a missing one fails
// with contract.ErrDelegationNotFound.
func (e *Engine) DeleteChild(ctx context.Context, childID string) error {
	err := e.remove(ctx, childID, true)
	if errors.Is(err, contract.ErrNotFound) {
		return fmt.Errorf("delete child session: %w", contract.ErrDelegationNotFound)
	}
	return err
}

func (e *Engine) remove(ctx context.Context, id string, child bool) error {
	owner := e.tx.RequireNoWriteTx(ctx) == nil
	var closed error
	err := e.tx.InTx(ctx, func(ctx context.Context) error {
		var removed []removal
		if err := e.deleteTree(ctx, id, child, &removed); err != nil {
			return err
		}
		e.tx.AfterCommit(ctx, func() { closed = e.removed(e.detached(ctx), removed) })
		return nil
	})
	if err != nil {
		return fmt.Errorf("delete session %s: %w", id, err)
	}
	if owner && closed != nil {
		return fmt.Errorf("close deleted provider sessions: %w", closed)
	}
	return nil
}

// deleteTree runs the BeforeDelete hooks with the session read before the delete, recurses into
// the children the hooks left, releases the session's files and deletes its row. Every deleted
// session is appended to removed, children first.
func (e *Engine) deleteTree(ctx context.Context, id string, child bool, removed *[]removal) error {
	row, err := e.readSession(ctx, id)
	if err != nil {
		return err
	}
	switch {
	case !child && !row.Main():
		return contract.ErrDelegationDeleteNotAllowed
	case child && row.Main():
		return contract.ErrDelegationNotFound
	}
	current, err := e.sessionOf(ctx, &row)
	if err != nil {
		return err
	}
	for _, hook := range e.BeforeDeleteHooks() {
		if err := hook(ctx, current); err != nil {
			return fmt.Errorf("run before-delete hook: %w", err)
		}
	}
	children, err := e.repo.ChildSessions(ctx, id)
	if err != nil {
		return fmt.Errorf("read remaining child sessions: %w", err)
	}
	for i := range children {
		if err := e.deleteTree(ctx, children[i].ID, true, removed); err != nil {
			return err
		}
	}
	natives, err := e.repo.NativeSessions(ctx, id)
	if err != nil {
		return fmt.Errorf("read native sessions: %w", err)
	}
	gone := removal{id: id, main: row.Main(), running: current.RunningTurnID != ""}
	for i := range natives {
		gone.natives = append(gone.natives, natives[i].ID)
	}
	if err := e.files.Release(ctx, id); err != nil {
		return fmt.Errorf("release session files: %w", err)
	}
	if err := e.repo.DeleteSession(ctx, id); err != nil {
		return fmt.Errorf("delete session row: %w", err)
	}
	*removed = append(*removed, gone)
	return nil
}

// removed runs after the delete commits: it pushes the removal of main sessions, closes every
// handle of the deleted native sessions (each bounded by CommandTimeout), forgets buffered deltas
// and refills capacity freed by a running turn. Close failures are logged and returned.
func (e *Engine) removed(ctx context.Context, removed []removal) error {
	var closed error
	refill := false
	for _, gone := range removed {
		if gone.main {
			e.publisher.Deleted(ctx, gone.id)
		}
		for _, native := range gone.natives {
			if err := e.runDirect(ctx, func(ctx context.Context) error { return e.runtime.Close(ctx, native) }); err != nil {
				e.logger.ErrorContext(ctx, "close deleted provider session", "session_id", gone.id, "native_session_id", native, "error", err)
				closed = errors.Join(closed, fmt.Errorf("close native session %s: %w: %w", native, contract.FailureCode(err), err))
			}
		}
		e.Forget(gone.id)
		refill = refill || gone.running
	}
	if refill {
		e.scheduleRefill(ctx)
	}
	return closed
}
