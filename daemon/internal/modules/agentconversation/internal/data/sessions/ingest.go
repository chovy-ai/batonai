package sessions

import (
	"bytes"
	"context"
	"errors"
	"fmt"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/infra/filestore"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/interaction"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/turn"
	db "github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/data/persistence"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/data/runtime"
	"github.com/chovy-ai/batonai/daemon/internal/shared/safego"
)

// MaxImageBytes bounds one provider image stored as a session file.
const MaxImageBytes = 25 * 1024 * 1024

// OnEvent records one provider event of a native session in one transaction. Events of a native
// session that is no longer the active one are dropped; so are events of a deleted session.
// Streamed text is buffered (see FlushDelay). Images are stored before the transaction. A failure
// or panic runs recoverCallback and is returned, so agentrun closes the provider session.
func (e *Engine) OnEvent(ctx context.Context, sessionID, nativeID string, ev *agentrun.Event) (err error) {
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
	if ev.Type == agentrun.EventItemDelta {
		return e.delta(ctx, sessionID, nativeID, ev.Delta)
	}
	item, err := e.storeImage(ctx, ev.Item)
	if err != nil {
		return err
	}
	err = e.change(ctx, sessionID, func(u *unit) error {
		if u.row.ActiveNativeSessionID.String != nativeID {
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
func (e *Engine) storeImage(ctx context.Context, item *agentrun.Item) (*agentrun.Item, error) {
	if item == nil || len(item.ImageData) == 0 {
		return item, nil
	}
	file, err := e.files.Put(ctx, filestore.PutInput{
		Body: bytes.NewReader(item.ImageData), Name: item.ID, MimeType: item.MimeType, MaxBytes: MaxImageBytes,
	})
	if err != nil {
		return nil, fmt.Errorf("store provider image: %w", err)
	}
	stored := *item
	stored.FileID, stored.ImageData = file.ID, nil
	return &stored, nil
}

func (u *unit) record(nativeID string, ev *agentrun.Event, item *agentrun.Item) error {
	switch ev.Type {
	case agentrun.EventSessionUpdated:
		return u.nativeRef(nativeID, ev.NativeRef)
	case agentrun.EventBackgroundTask:
		return u.recordBackgroundTask(ev.Task)
	case agentrun.EventSessionFailed:
		return u.sessionFailed(nativeID, ev.Failure)
	case agentrun.EventTurnStarted:
		return nil
	case agentrun.EventItemDelta:
		return errors.New("item delta reached the write path")
	case agentrun.EventItemStarted, agentrun.EventItemUpdated, agentrun.EventItemCompleted:
		return u.inTurn(ev.Type, func(t *db.Turn) error { return u.recordItem(t, string(ev.Type), item) })
	case agentrun.EventInteractionRequested:
		return u.inTurn(ev.Type, func(t *db.Turn) error { return u.requestInteraction(t, ev.Interaction) })
	case agentrun.EventInteractionResolved:
		return u.inTurn(ev.Type, func(*db.Turn) error { return u.providerResolved(ev.Interaction) })
	case agentrun.EventTurnCompleted:
		return u.inTurn(ev.Type, func(t *db.Turn) error { return u.recordCompletion(t, ev) })
	default:
		return fmt.Errorf("unsupported agent event %q", ev.Type)
	}
}

// inTurn runs fn with the running turn; an event without one is logged and dropped.
func (u *unit) inTurn(typ agentrun.EventType, fn func(*db.Turn) error) error {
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
	row, err := u.q.GetNativeSession(u.ctx, nativeID)
	if err != nil {
		return fmt.Errorf("read native session: %w", err)
	}
	status := row.Status
	if status == contract.NativePending {
		status = contract.NativeActive
	}
	if err := u.q.SaveNativeSession(u.ctx, db.SaveNativeSessionParams{NativeRef: null(ref), Status: status, ID: nativeID}); err != nil {
		return fmt.Errorf("save native reference: %w", err)
	}
	return nil
}

// recordItem upserts the item and emits its event with the full snapshot. An item.started or
// item.updated without text or output keeps what was already streamed.
func (u *unit) recordItem(t *db.Turn, typ string, item *agentrun.Item) error {
	if item == nil {
		return errors.New("missing agent item")
	}
	if item.FileID != "" {
		if err := u.e.files.Retain(u.ctx, item.FileID, FileOwner(u.id())); err != nil {
			return fmt.Errorf("retain provider image: %w", err)
		}
	}
	seq := u.nextSeq()
	existing, err := u.q.GetItem(u.ctx, db.GetItemParams{SessionID: u.id(), ItemID: item.ID})
	switch {
	case err == nil:
		seq = existing.Seq
		if typ != contract.EventItemCompleted {
			item, err = keepStreamed(item, existing.Payload)
			if err != nil {
				return err
			}
		}
	case !missing(err):
		return fmt.Errorf("read item: %w", err)
	}
	return u.writeItem(t.ID, typ, seq, item)
}

// writeItem stores an item snapshot at its first seq and emits typ with the snapshot.
func (u *unit) writeItem(turnID, typ string, seq int64, item *agentrun.Item) error {
	payload, err := encode(item)
	if err != nil {
		return err
	}
	if err := u.q.UpsertItem(u.ctx, db.UpsertItemParams{
		SessionID: u.id(), ItemID: item.ID, TurnID: turnID, Seq: seq, Kind: string(item.Kind),
		Status: string(item.Status), Payload: payload, UpdatedAt: u.ms(),
	}); err != nil {
		return fmt.Errorf("save item: %w", err)
	}
	_, err = u.emit(turnID, item.ID, typ, seq, item)
	return err
}

func (u *unit) requestInteraction(t *db.Turn, request *agentrun.Interaction) error {
	record, err := interaction.Request(request, t.ID, u.now)
	if err != nil {
		return fmt.Errorf("record agent interaction: %w", err)
	}
	if err := u.q.InsertInteraction(u.ctx, db.InsertInteractionParams{
		ID: record.ID, SessionID: u.id(), TurnID: t.ID, ItemID: null(record.ItemID), Kind: string(record.Kind),
		Payload: record.Payload, CreatedAt: u.ms(),
	}); err != nil {
		return fmt.Errorf("insert interaction: %w", err)
	}
	resource := record.Resource()
	_, err = u.emit(t.ID, "", contract.EventInteractionRequested, 0, &resource)
	return err
}

// providerResolved resolves an interaction the provider withdrew, if it is still pending.
func (u *unit) providerResolved(request *agentrun.Interaction) error {
	if request == nil || request.ID == "" {
		return errors.New("missing agent interaction resolution")
	}
	row, err := u.q.GetInteraction(u.ctx, db.GetInteractionParams{SessionID: u.id(), ID: request.ID})
	if missing(err) {
		return nil
	}
	if err != nil {
		return fmt.Errorf("read withdrawn interaction: %w", err)
	}
	record := RecordOf(&row)
	if !record.Pending() {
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
	ctx, cancel := context.WithTimeout(context.WithoutCancel(ctx), runtime.CommandTimeout)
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
