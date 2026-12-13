package conversation

import (
	"bytes"
	"context"
	"errors"
	"fmt"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/interaction"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/turn"
	"github.com/chovy-ai/batonai/daemon/internal/shared/safego"
)

// MaxImageBytes bounds one provider image stored as a session file.
const MaxImageBytes = 25 * 1024 * 1024

// OnEvent records one provider event of a native session in one transaction. Events of a native
// session that is no longer the active one are dropped; so are events of a deleted session.
// Streamed text is buffered (see FlushDelay). Images are stored before the transaction. A failure
// or panic runs recoverCallback and is returned, so the provider session is closed.
func (e *Engine) OnEvent(ctx context.Context, sessionID, nativeID string, ev *contract.ProviderEvent) (err error) {
	unlock := e.deltas.lock(sessionID)
	defer unlock()
	defer func() {
		if recovered := recover(); recovered != nil {
			err = safego.Recovered(recovered)
		}
		if err != nil {
			err = errors.Join(err, e.recoverCallback(ctx, sessionID, nativeID, err))
		}
	}()
	if ev.Type == contract.ProviderItemDelta {
		return e.delta(ctx, sessionID, nativeID, ev.Delta)
	}
	item, err := e.storeImage(ctx, ev.Item)
	if err != nil {
		return err
	}
	err = e.change(ctx, sessionID, func(u *unit) error {
		if u.row.ActiveNativeSessionID != nativeID {
			e.logger.WarnContext(ctx, "drop event of an inactive native session", "session_id", sessionID, "native_session_id", nativeID, "type", ev.Type)
			return nil
		}
		if err := u.flushDeltas(); err != nil {
			return err
		}
		return u.record(nativeID, ev, item)
	})
	if errors.Is(err, contract.ErrNotFound) {
		e.logger.WarnContext(ctx, "drop event of a deleted session", "session_id", sessionID, "type", ev.Type)
		return nil
	}
	return err
}

// storeImage stores in-memory image bytes as a file named after the item, outside any
// transaction, and returns the item with its file ID.
func (e *Engine) storeImage(ctx context.Context, item *contract.Item) (*contract.Item, error) {
	if item == nil || len(item.ImageData) == 0 {
		return item, nil
	}
	file, err := e.files.Put(ctx, PutFile{
		Body: bytes.NewReader(item.ImageData), Name: item.ID, MimeType: item.MimeType, MaxBytes: MaxImageBytes,
	})
	if err != nil {
		return nil, fmt.Errorf("store provider image: %w", err)
	}
	stored := *item
	stored.FileID, stored.ImageData = file.ID, nil
	return &stored, nil
}

func (u *unit) record(nativeID string, ev *contract.ProviderEvent, item *contract.Item) error {
	switch ev.Type {
	case contract.ProviderSessionUpdated:
		return u.nativeRef(nativeID, ev.NativeRef)
	case contract.ProviderBackgroundTask:
		return u.recordBackgroundTask(ev.Task)
	case contract.ProviderSessionFailed:
		return u.sessionFailed(nativeID, ev.Failure)
	case contract.ProviderTurnStarted:
		return nil
	case contract.ProviderItemDelta:
		return errors.New("item delta reached the write path")
	case contract.ProviderItemStarted, contract.ProviderItemUpdated, contract.ProviderItemCompleted:
		return u.inTurn(ev.Type, func(t *TurnRow) error { return u.recordItem(t, string(ev.Type), item) })
	case contract.ProviderInteractionRequested:
		return u.inTurn(ev.Type, func(t *TurnRow) error { return u.requestInteraction(t, ev.Interaction) })
	case contract.ProviderInteractionResolved:
		return u.inTurn(ev.Type, func(*TurnRow) error { return u.providerResolved(ev.Interaction) })
	case contract.ProviderTurnCompleted:
		return u.inTurn(ev.Type, func(t *TurnRow) error { return u.recordCompletion(t, ev) })
	default:
		return fmt.Errorf("unsupported agent event %q", ev.Type)
	}
}

// inTurn runs fn with the running turn; an event without one is logged and dropped.
func (u *unit) inTurn(typ contract.ProviderEventType, fn func(*TurnRow) error) error {
	t, ok, err := u.runningTurn()
	if err != nil {
		return err
	}
	if !ok {
		u.e.logger.WarnContext(u.ctx, "drop event without a running turn", "session_id", u.id(), "type", typ)
		return nil
	}
	return fn(&t)
}

// nativeRef stores the adapter's reference and activates a pending native session; it writes no
// business event.
func (u *unit) nativeRef(nativeID, ref string) error {
	row, err := u.repo.Native(u.ctx, nativeID)
	if err != nil {
		return fmt.Errorf("read native session: %w", err)
	}
	status := row.Status
	if status == contract.NativePending {
		status = contract.NativeActive
	}
	if err := u.repo.SaveNative(u.ctx, nativeID, ref, status); err != nil {
		return fmt.Errorf("save native reference: %w", err)
	}
	return nil
}

// recordItem upserts the item and emits its event with the full snapshot. An item.started or
// item.updated without text or output keeps what was already streamed.
func (u *unit) recordItem(t *TurnRow, typ string, item *contract.Item) error {
	if item == nil {
		return errors.New("missing agent item")
	}
	if item.FileID != "" {
		if err := u.e.files.Retain(u.ctx, item.FileID, u.id()); err != nil {
			return fmt.Errorf("retain provider image: %w", err)
		}
	}
	seq := u.nextSeq()
	existing, ok, err := u.repo.Item(u.ctx, u.id(), item.ID)
	if err != nil {
		return fmt.Errorf("read item: %w", err)
	}
	if ok {
		seq = existing.Seq
		if typ != contract.EventItemCompleted {
			item, err = keepStreamed(item, existing.Payload)
			if err != nil {
				return err
			}
		}
	}
	return u.writeItem(t.ID, typ, seq, item)
}

// writeItem stores an item snapshot at its first seq and emits typ with the snapshot.
func (u *unit) writeItem(turnID, typ string, seq int64, item *contract.Item) error {
	payload, err := encode(item)
	if err != nil {
		return err
	}
	if err := u.repo.UpsertItem(u.ctx, u.id(), &ItemRow{
		ItemID: item.ID, TurnID: turnID, Seq: seq, Kind: item.Kind, Status: item.Status, Payload: payload, UpdatedAt: u.ms(),
	}); err != nil {
		return fmt.Errorf("save item: %w", err)
	}
	_, err = u.emit(turnID, item.ID, typ, seq, item)
	return err
}

func (u *unit) requestInteraction(t *TurnRow, request *contract.InteractionRequest) error {
	record, err := interaction.Request(request, t.ID, u.now)
	if err != nil {
		return fmt.Errorf("record agent interaction: %w", err)
	}
	if err := u.repo.InsertInteraction(u.ctx, u.id(), &record); err != nil {
		return fmt.Errorf("insert interaction: %w", err)
	}
	resource := record.Resource()
	_, err = u.emit(t.ID, "", contract.EventInteractionRequested, 0, &resource)
	return err
}

// providerResolved resolves an interaction the provider withdrew, if it is still pending.
func (u *unit) providerResolved(request *contract.InteractionRequest) error {
	if request == nil || request.ID == "" {
		return errors.New("missing agent interaction resolution")
	}
	record, ok, err := u.repo.Interaction(u.ctx, u.id(), request.ID)
	if err != nil {
		return fmt.Errorf("read withdrawn interaction: %w", err)
	}
	if !ok || !record.Pending() {
		return nil
	}
	status := request.Status
	if !record.Kind.Accepts(status) {
		status = contract.InteractionCancelled
	}
	record.Resolve(status, "", u.now)
	return u.resolved(&record)
}

// recoverCallback runs after an ingestion failure: it forgets the handle, releases a send-now
// reservation (pausing with 202021) and fails the running turn with 100001.
func (e *Engine) recoverCallback(ctx context.Context, sessionID, nativeID string, cause error) error {
	ctx, cancel := context.WithTimeout(context.WithoutCancel(ctx), CommandTimeout)
	defer cancel()
	e.logger.ErrorContext(ctx, "record provider event", "session_id", sessionID, "native_session_id", nativeID, "error", cause)
	if nativeID != "" {
		e.runtime.Forget(nativeID)
	}
	err := e.change(ctx, sessionID, func(u *unit) error {
		q, err := u.queueOf()
		if err != nil {
			return err
		}
		if err := q.RecoverCallback(u.ctx); err != nil {
			return fmt.Errorf("release queue reservation: %w", err)
		}
		t, ok, err := u.runningTurn()
		if err != nil || !ok {
			return err
		}
		return u.completeTurn(&t, turn.CallbackFailed(), false)
	})
	if errors.Is(err, contract.ErrNotFound) {
		return nil
	}
	if err != nil {
		return fmt.Errorf("recover failed provider callback: %w", err)
	}
	return nil
}
