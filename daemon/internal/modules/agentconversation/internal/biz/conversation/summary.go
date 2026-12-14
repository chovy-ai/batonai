package conversation

import (
	"context"
	"fmt"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/session"
	"github.com/chovy-ai/batonai/daemon/internal/shared/trace"
	"github.com/chovy-ai/batonai/shared/errs"
)

// readMark is the session.updated payload of a read mark.
type readMark struct {
	ReadCompletionSeq int64 `json:"read_completion_seq"`
}

// UpdateConversation renames, pins or archives a main session (a child fails with
// contract.ErrDelegationDeleteNotAllowed). A title becomes manual even when unchanged; archiving
// clears pinned and pinning an archived session fails with errs.ErrInvalidArgument. Each real
// change emits conversation.updated and pushes the summary. Unarchiving retries the held queues
// of the root and its descendants after commit.
func (e *Engine) UpdateConversation(ctx context.Context, id string, patch contract.ConversationPatch) error {
	err := e.change(ctx, id, func(u *unit) error {
		s := session.Summary{
			Main: u.main(), Title: u.row.Title, TitleState: u.row.TitleState, Pinned: u.row.Pinned, Archived: u.row.Archived,
		}
		result, err := session.ApplyPatch(&s, patch)
		if err != nil {
			return fmt.Errorf("apply conversation patch: %w", err)
		}
		u.row.Title, u.row.TitleState, u.row.Pinned, u.row.Archived = s.Title, s.TitleState, s.Pinned, s.Archived
		if result.Event != nil {
			if _, err := u.emit("", "", contract.EventConversationUpdated, 0, result.Event); err != nil {
				return err
			}
		}
		if !result.Unarchived {
			return nil
		}
		descendants, err := u.repo.DescendantSessionIDs(u.ctx, u.id())
		if err != nil {
			return fmt.Errorf("read descendant sessions: %w", err)
		}
		u.dispatchAfter(u.ctx, append([]string{u.id()}, descendants...))
		return nil
	})
	return wrapNonNil("update conversation", err)
}

// dispatchAfter retries the queues of ids after commit, in order, on the capacity job key.
func (u *unit) dispatchAfter(ctx context.Context, ids []string) {
	e, post := u.e, u.e.detached(ctx)
	u.after = append(u.after, func() { e.scheduleDispatch(post, ids) })
}

// scheduleDispatch queues one job that dispatches the head of each idle, unpaused queue among
// ids; a failing session is logged and does not stop the others.
func (e *Engine) scheduleDispatch(ctx context.Context, ids []string) {
	if len(ids) == 0 {
		return
	}
	parent := trace.Parent(ctx)
	e.jobs.Enqueue(jobCapacity, func(ctx context.Context) error {
		ctx = trace.WithParent(ctx, parent)
		for _, id := range ids {
			if err := e.DispatchNext(ctx, id); err != nil {
				e.logger.ErrorContext(ctx, "dispatch held queue", "session_id", id, "error", err)
			}
		}
		return nil
	})
}

// MarkCompletionRead advances a main session's read mark to a shown completion: shown must be a
// completed turn.completed event of its turn at or before completion_seq (errs.ErrInvalidArgument
// otherwise). A mark that moves emits session.updated and pushes the summary.
func (e *Engine) MarkCompletionRead(ctx context.Context, id string, shown contract.CompletionPosition) error {
	err := e.change(ctx, id, func(u *unit) error {
		s := session.Summary{Main: u.main(), CompletedTurnID: u.row.CompletedTurnID, CompletionSeq: u.row.CompletionSeq, ReadCompletionSeq: u.row.ReadCompletionSeq}
		var event *session.CompletionEvent
		if u.main() && shown.Seq > 0 && shown.Seq < u.row.CompletionSeq {
			stored, ok, err := u.repo.Event(u.ctx, u.id(), shown.Seq)
			if err != nil {
				return fmt.Errorf("read completion event: %w", err)
			}
			if ok {
				event = &session.CompletionEvent{Seq: stored.Seq, TurnID: stored.TurnID, Type: stored.Type, Payload: stored.Payload}
			}
		}
		moved, err := session.MarkRead(&s, shown, event)
		if err != nil || !moved {
			return wrapNonNil("advance read mark", err)
		}
		u.row.ReadCompletionSeq = s.ReadCompletionSeq
		_, err = u.emit("", "", contract.EventSessionUpdated, 0, readMark{ReadCompletionSeq: s.ReadCompletionSeq})
		return err
	})
	return wrapNonNil("mark completion read", err)
}

// UpdateSettings changes a session's settings. A permission change reaches the open provider
// session before it is stored; the change emits conversation.updated.
func (e *Engine) UpdateSettings(ctx context.Context, id string, patch contract.SettingsPatch) error {
	if patch.PermissionMode != nil {
		if err := e.applyPermission(ctx, id, patch); err != nil {
			return fmt.Errorf("update conversation settings: %w", err)
		}
	}
	err := e.change(ctx, id, func(u *unit) error { return u.updateSettings(patch) })
	return wrapNonNil("update conversation settings", err)
}

func (u *unit) updateSettings(patch contract.SettingsPatch) error {
	next, event, err := session.SettingsUpdate(u.row.Settings, patch)
	if err != nil {
		return fmt.Errorf("merge session settings: %w", err)
	}
	u.row.Settings = next
	if event == nil {
		return nil
	}
	_, err = u.emit("", "", contract.EventConversationUpdated, 0, event)
	return err
}

// applyPermission validates the patched permission and sets it on the open provider session; a
// session without an open handle takes it when the next turn opens one.
func (e *Engine) applyPermission(ctx context.Context, id string, patch contract.SettingsPatch) error {
	if err := e.tx.RequireNoWriteTx(ctx); err != nil {
		return fmt.Errorf("apply permission mode: %w", err)
	}
	var row SessionRow
	err := e.tx.InReadTx(ctx, func(ctx context.Context) error {
		var err error
		row, err = e.readSession(ctx, id)
		return err
	})
	if err != nil {
		return fmt.Errorf("read session: %w", err)
	}
	next, err := session.MergeSettings(row.Settings, patch)
	if err != nil {
		return fmt.Errorf("merge session settings: %w", err)
	}
	if _, ok := e.runtime.Handle(row.ActiveNativeSessionID); !ok || row.ActiveNativeSessionID == "" {
		return nil
	}
	err = e.runtime.SetPermissionMode(ctx, row.ActiveNativeSessionID, next.PermissionMode)
	if err != nil && !noRunning(err) {
		return fmt.Errorf("apply permission mode: %w: %w", contract.FailureCode(err), err)
	}
	return nil
}

// SaveProviderPermission stores a provider's default permission and, with a conversation ID,
// applies it to that session in the same transaction. The session must use that provider, be
// idle and have no send-now target (errs.ErrInvalidArgument otherwise) and its root must not be
// archived (contract.ErrArchived).
func (e *Engine) SaveProviderPermission(ctx context.Context, conversationID string, permission contract.ProviderPermission) error {
	if !session.ValidProvider(permission.Provider, e.providers) || !contract.ValidPermissionMode(permission.Mode) {
		return fmt.Errorf("save provider permission: %w", errs.ErrInvalidArgument)
	}
	err := e.tx.InTx(ctx, func(ctx context.Context) error {
		if conversationID != "" {
			if err := e.change(ctx, conversationID, func(u *unit) error { return u.applyStoredPermission(permission) }); err != nil {
				return err
			}
		}
		return e.repo.SaveProviderPermission(ctx, permission)
	})
	return wrapNonNil("save provider permission", err)
}

func (u *unit) applyStoredPermission(permission contract.ProviderPermission) error {
	q, err := u.queueOf()
	if err != nil {
		return err
	}
	if u.host.archived {
		return contract.ErrArchived
	}
	if u.row.Provider != permission.Provider || u.host.running != "" || q.State().PriorityTarget != "" {
		return fmt.Errorf("apply a provider permission to a busy or different session: %w", errs.ErrInvalidArgument)
	}
	mode := string(permission.Mode)
	return u.updateSettings(contract.SettingsPatch{PermissionMode: &mode})
}
