package sessions

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/infra/store"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/queue"
	db "github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/data/persistence"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/data/runtime"
	"github.com/chovy-ai/batonai/daemon/internal/shared/trace"
)

// unit is one write transaction on one session. Events allocate the session's last_seq; the row
// is saved when it changed. After commit the events and (for main sessions, when a
// summary-affecting event was written) the summary are pushed, observers are notified, direct
// provider deliveries run, TurnPart.AfterCommit callbacks run, session jobs are queued and a
// freed slot is refilled.
type unit struct {
	e      *Engine
	ctx    context.Context
	q      *db.Queries
	row    db.Session
	saved  db.Session
	now    time.Time
	events []contract.Event

	summary   bool
	refill    bool
	opened    bool
	titleTurn string
	direct    []func(context.Context) error
	jobs      []job
	after     []func()
	report    *error
	queue     *queue.Queue
	host      *host
}

type job struct {
	what string
	fn   func(context.Context) error
}

// change runs fn in one write transaction for the session (joining the caller's transaction);
// a missing session is contract.ErrNotFound.
func (e *Engine) change(ctx context.Context, id string, fn func(*unit) error) error {
	err := e.store.InTx(ctx, func(ctx context.Context) error {
		q := db.New(e.store.DB(ctx))
		row, err := readSession(ctx, q, id)
		if err != nil {
			return err
		}
		u := &unit{e: e, ctx: ctx, q: q, row: row, saved: row, now: e.clock.Now()}
		if err := fn(u); err != nil {
			return err
		}
		return u.finish(ctx)
	})
	if err != nil {
		return fmt.Errorf("change session %s: %w", id, err)
	}
	return nil
}

func (u *unit) id() string { return u.row.ID }

func (u *unit) main() bool { return !u.row.ParentSessionID.Valid }

func (u *unit) ms() int64 { return u.now.UnixMilli() }

// nextSeq is the seq the next emitted event receives.
func (u *unit) nextSeq() int64 { return u.row.LastSeq + 1 }

// emit appends one event; firstSeq is the item's seq for item events.
func (u *unit) emit(turnID, itemID, typ string, firstSeq int64, payload any) (contract.Event, error) {
	text, err := encode(payload)
	if err != nil {
		return contract.Event{}, err
	}
	u.row.LastSeq++
	row := db.InsertEventParams{
		SessionID: u.row.ID, Seq: u.row.LastSeq, TurnID: null(turnID), ItemID: null(itemID),
		Type: typ, Payload: text, CreatedAt: u.ms(),
	}
	if err := u.q.InsertEvent(u.ctx, row); err != nil {
		return contract.Event{}, fmt.Errorf("append session event: %w", err)
	}
	event := contract.Event{
		Seq: row.Seq, TurnID: turnID, ItemID: itemID, Type: typ, CreatedAt: u.now,
		FirstSeq: firstSeq, Payload: json.RawMessage(text),
	}
	u.events = append(u.events, event)
	if affectsSummary(typ, payload) {
		u.summary = true
	}
	return event, nil
}

// affectsSummary lists the events that change a list summary: turn open and end, interactions,
// title, pin, archive and read marks, the queue count, and background task or delegation entry
// items. A plain message does not.
func affectsSummary(typ string, payload any) bool {
	switch typ {
	case contract.EventTurnStarted, contract.EventTurnCompleted, contract.EventInteractionRequested,
		contract.EventInteractionResolved, contract.EventConversationUpdated, contract.EventSessionUpdated,
		contract.EventQueueUpdated:
		return true
	case contract.EventItemStarted, contract.EventItemCompleted:
		switch item := payload.(type) {
		case *contract.Item:
			return item.Kind == contract.ItemBackgroundTask
		case *contract.DelegationEntry:
			return true
		}
	}
	return false
}

// deliver runs fn directly after commit; its error is logged and, for the transaction owner,
// returned through report.
func (u *unit) deliver(fn func(context.Context) error) { u.direct = append(u.direct, fn) }

// later queues fn on the session's job key after commit.
func (u *unit) later(what string, fn func(context.Context) error) {
	u.jobs = append(u.jobs, job{what: what, fn: fn})
}

func (u *unit) finish(ctx context.Context) error {
	if u.row != u.saved {
		if err := saveSession(ctx, u.q, &u.row); err != nil {
			return err
		}
	}
	var summary *contract.Conversation
	if u.summary && u.main() {
		s, err := SummaryOf(ctx, u.q, &u.row)
		if err != nil {
			return err
		}
		summary = &s
	}
	if u.titleTurn != "" && !u.opened {
		if schedule := u.e.titleScheduler(); schedule != nil {
			id := u.id()
			u.after = append(u.after, func() { schedule(context.WithoutCancel(store.WithoutTx(ctx)), id) })
		}
	}
	u.e.store.AfterCommit(ctx, u.committed(ctx, summary))
	return nil
}

func (u *unit) committed(ctx context.Context, summary *contract.Conversation) func() {
	id, events := u.id(), u.events
	direct, jobs, after, refill, report := u.direct, u.jobs, u.after, u.refill, u.report
	e := u.e
	return func() {
		post := context.WithoutCancel(store.WithoutTx(ctx))
		if len(events) > 0 {
			e.deltas.committed(id, events[len(events)-1].Seq)
			e.publisher.Events(post, id, events)
			for _, observe := range e.eventObservers() {
				observe(post, id, append([]contract.Event(nil), events...))
			}
		}
		if summary != nil {
			e.publisher.Summaries(post, []contract.Conversation{*summary})
		}
		var delivered error
		for _, fn := range direct {
			if err := e.runDirect(post, fn); err != nil {
				e.logger.ErrorContext(post, "deliver session command", "session_id", id, "error", err)
				delivered = errors.Join(delivered, err)
			}
		}
		if report != nil {
			*report = delivered
		}
		for _, fn := range after {
			fn()
		}
		for _, j := range jobs {
			e.enqueue(post, id, j.what, j.fn)
		}
		if refill {
			e.scheduleRefill(post)
		}
	}
}

func (e *Engine) runDirect(ctx context.Context, fn func(context.Context) error) error {
	ctx, cancel := context.WithTimeout(ctx, runtime.CommandTimeout)
	defer cancel()
	return fn(ctx)
}

func (e *Engine) scheduleRefill(ctx context.Context) {
	parent := trace.Parent(ctx)
	e.jobs.Enqueue(jobCapacity, func(ctx context.Context) error {
		return e.refillQueues(trace.WithParent(ctx, parent))
	})
}

// runningTurn reads the running turn; ok is false when none runs.
func (u *unit) runningTurn() (db.Turn, bool, error) {
	turn, err := u.q.RunningTurn(u.ctx, u.id())
	if missing(err) {
		return turn, false, nil
	}
	if err != nil {
		return turn, false, fmt.Errorf("read running turn: %w", err)
	}
	return turn, true, nil
}

// turnByID reads one turn of the session.
func (u *unit) turnByID(id string) (db.Turn, error) {
	turn, err := u.q.GetTurn(u.ctx, db.GetTurnParams{SessionID: u.id(), ID: id})
	if err != nil {
		return turn, fmt.Errorf("read turn %s: %w", id, err)
	}
	return turn, nil
}
