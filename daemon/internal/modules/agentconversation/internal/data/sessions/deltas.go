package sessions

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"sync"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	db "github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/data/persistence"
)

// FlushDelay is how long streamed text is coalesced in memory before its item snapshot is
// written (B21). Every other provider event of the session flushes first.
const FlushDelay = 250 * time.Millisecond

// deltas holds each session's ingestion lock, its unwritten streamed text and its last committed
// seq. The ingestion lock serializes provider events and timed flushes of one session; the
// other fields are guarded by mu, which is never held across IO.
type deltas struct {
	mu       sync.Mutex
	sessions map[string]*deltaState
}

type deltaState struct {
	ingest    sync.Mutex
	pending   []*pendingDelta
	scheduled bool
	lastSeq   int64
}

type pendingDelta struct {
	nativeID string
	itemID   string
	field    agentrun.DeltaField
	text     strings.Builder
}

func newDeltas() *deltas { return &deltas{sessions: map[string]*deltaState{}} }

func (d *deltas) state(sessionID string) *deltaState {
	d.mu.Lock()
	defer d.mu.Unlock()
	state := d.sessions[sessionID]
	if state == nil {
		state = &deltaState{}
		d.sessions[sessionID] = state
	}
	return state
}

// lock takes the session's ingestion lock and returns its release.
func (d *deltas) lock(sessionID string) func() {
	state := d.state(sessionID)
	state.ingest.Lock()
	return state.ingest.Unlock
}

// add appends streamed text; it returns the last committed seq and whether a flush must be
// scheduled.
func (d *deltas) add(sessionID, nativeID string, delta *agentrun.Delta) (int64, bool) {
	state := d.state(sessionID)
	d.mu.Lock()
	defer d.mu.Unlock()
	last := len(state.pending) - 1
	if last < 0 || state.pending[last].itemID != delta.ID || state.pending[last].field != delta.Field || state.pending[last].nativeID != nativeID {
		state.pending = append(state.pending, &pendingDelta{nativeID: nativeID, itemID: delta.ID, field: delta.Field})
		last++
	}
	state.pending[last].text.WriteString(delta.Text)
	schedule := !state.scheduled
	state.scheduled = true
	return state.lastSeq, schedule
}

// take removes the session's unwritten text in arrival order.
func (d *deltas) take(sessionID string) []*pendingDelta {
	state := d.state(sessionID)
	d.mu.Lock()
	defer d.mu.Unlock()
	out := state.pending
	state.pending, state.scheduled = nil, false
	return out
}

// committed records the session's last committed seq for live delta pushes.
func (d *deltas) committed(sessionID string, seq int64) {
	state := d.state(sessionID)
	d.mu.Lock()
	defer d.mu.Unlock()
	state.lastSeq = max(state.lastSeq, seq)
}

// Forget drops the in-memory state of a deleted session.
func (e *Engine) Forget(sessionID string) {
	e.deltas.mu.Lock()
	delete(e.deltas.sessions, sessionID)
	e.deltas.mu.Unlock()
}

// delta buffers streamed text, pushes it live without a seq and schedules the flush.
func (e *Engine) delta(ctx context.Context, sessionID, nativeID string, delta *agentrun.Delta) error {
	if delta == nil || delta.ID == "" {
		return errors.New("missing agent item delta")
	}
	if delta.Field != agentrun.DeltaText && delta.Field != agentrun.DeltaOutput {
		return fmt.Errorf("unsupported agent delta field %q", delta.Field)
	}
	afterSeq, schedule := e.deltas.add(sessionID, nativeID, delta)
	e.publisher.Delta(ctx, sessionID, afterSeq, delta)
	if schedule {
		e.clock.AfterFunc(FlushDelay, func() {
			e.enqueue(ctx, sessionID, "flush item deltas", func(ctx context.Context) error {
				return e.flushDeltas(ctx, sessionID)
			})
		})
	}
	return nil
}

// flushDeltas writes the coalesced text of a session under its ingestion lock.
func (e *Engine) flushDeltas(ctx context.Context, sessionID string) error {
	unlock := e.deltas.lock(sessionID)
	defer unlock()
	err := e.change(ctx, sessionID, func(u *unit) error { return u.flushDeltas() })
	if errors.Is(err, contract.ErrNotFound) {
		return nil
	}
	return err
}

// flushDeltas applies the session's unwritten text to the stored item snapshots and emits one
// item.updated per item. Text of a native session that is no longer active, or for an item that
// was never started, is dropped.
func (u *unit) flushDeltas() error {
	for _, p := range u.e.deltas.take(u.id()) {
		if p.nativeID != u.row.ActiveNativeSessionID.String {
			continue
		}
		row, err := u.q.GetItem(u.ctx, db.GetItemParams{SessionID: u.id(), ItemID: p.itemID})
		if missing(err) {
			u.e.logger.WarnContext(u.ctx, "drop delta of an unknown item", "session_id", u.id(), "item_id", p.itemID)
			continue
		}
		if err != nil {
			return fmt.Errorf("read streamed item: %w", err)
		}
		var item contract.Item
		if err := json.Unmarshal([]byte(row.Payload), &item); err != nil {
			return fmt.Errorf("decode streamed item: %w", err)
		}
		if p.field == agentrun.DeltaText {
			text := ""
			if item.Text != nil {
				text = *item.Text
			}
			item.Text = new(text + p.text.String())
		} else {
			item.Output += p.text.String()
		}
		if err := u.writeItem(row.TurnID, contract.EventItemUpdated, row.Seq, &item); err != nil {
			return err
		}
	}
	return nil
}
