package queue

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"slices"
	"strconv"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/session"
	"github.com/chovy-ai/batonai/shared/errs"
)

type event struct {
	typ     string
	payload any
}

// memory is an in-memory Store and Host for one session.
type memory struct {
	rows      []Row
	state     State
	events    []event
	running   string
	archived  bool
	slots     bool
	hold      bool
	turns     int
	opened    []contract.TurnTrigger
	resumed   [][]string
	interrupt []string
	missing   map[string]bool
}

func newMemory() *memory { return &memory{slots: true, missing: map[string]bool{}} }

type ids struct{ n int }

func (g *ids) New() (uuid.UUID, error) {
	g.n++
	return uuid.MustParse(fmt.Sprintf("00000000-0000-7000-8000-%012d", g.n)), nil
}

func (m *memory) Queued(context.Context) ([]Row, error) {
	var out []Row
	for i := range m.rows {
		if m.rows[i].Status == contract.SubmissionQueued {
			out = append(out, m.rows[i])
		}
	}
	slices.SortStableFunc(out, func(a, b Row) int {
		if a.Position != b.Position {
			return int(a.Position - b.Position)
		}
		if a.ID < b.ID {
			return -1
		}
		return 1
	})
	return out, nil
}

func (m *memory) Submission(_ context.Context, id string) (Row, bool, error) {
	if i := m.find(id); i >= 0 {
		return m.rows[i], true, nil
	}
	return Row{}, false, nil
}

func (m *memory) SubmissionForRequest(_ context.Context, requestID string) (Row, bool, error) {
	for i := range m.rows {
		if m.rows[i].RequestID == requestID {
			return m.rows[i], true, nil
		}
	}
	return Row{}, false, nil
}

func (m *memory) InsertSubmission(_ context.Context, row *Row) error {
	m.rows = append(m.rows, *row)
	return nil
}

func (m *memory) SetStatus(_ context.Context, id, status string) error {
	m.rows[m.find(id)].Status = status
	return nil
}

func (m *memory) SetItem(_ context.Context, id, item, privateContext string) (bool, error) {
	i := m.find(id)
	if i < 0 || m.rows[i].Status != contract.SubmissionQueued {
		return false, nil
	}
	m.rows[i].Item, m.rows[i].Context = item, privateContext
	return true, nil
}

func (m *memory) SetPosition(_ context.Context, id string, position int64) error {
	m.rows[m.find(id)].Position = position
	return nil
}

func (m *memory) SaveState(_ context.Context, state *State) error {
	m.state = *state
	return nil
}

func (m *memory) RetainFiles(_ context.Context, files []contract.FileRef) ([]contract.FileRef, error) {
	out := slices.Clone(files)
	for i := range out {
		if m.missing[out[i].ID] {
			return nil, errors.New("file not found")
		}
		out[i].MimeType, out[i].Size = "text/plain", 1
	}
	return out, nil
}

func (m *memory) Emit(_ context.Context, typ string, payload any) error {
	m.events = append(m.events, event{typ, payload})
	return nil
}

func (m *memory) RunningTurnID() string { return m.running }

func (m *memory) Archived() bool { return m.archived }

func (m *memory) SlotAvailable(context.Context) (bool, error) { return m.slots, nil }

func (m *memory) Open(_ context.Context, _ *Row, trigger contract.TurnTrigger, resumes []string) (contract.Turn, bool, error) {
	if m.hold && trigger != contract.TriggerResume {
		return contract.Turn{}, false, nil
	}
	m.turns++
	m.running = fmt.Sprintf("t%d", m.turns)
	m.opened = append(m.opened, trigger)
	m.resumed = append(m.resumed, resumes)
	return contract.Turn{ID: m.running, Index: int64(m.turns), Status: contract.TurnRunning}, true, nil
}

func (m *memory) Interrupt(_ context.Context, turnID, target string) error {
	m.interrupt = append(m.interrupt, turnID+"/"+target)
	return nil
}

func userItem(t *testing.T, text string) json.RawMessage {
	t.Helper()
	item, err := DecodeUserItem(`{"text":` + fmt.Sprintf("%q", text) + `}`)
	if err != nil {
		t.Fatal(err)
	}
	raw, err := EncodeItem(&item)
	if err != nil {
		t.Fatal(err)
	}
	return raw
}

func systemItem(t *testing.T, text string) json.RawMessage {
	t.Helper()
	raw, err := SystemItem(&contract.SendInput{Text: text, Kind: contract.MessageKindDelegation})
	if err != nil {
		t.Fatal(err)
	}
	return raw
}

func submit(t *testing.T, m *memory, in *Submit) contract.SubmitResult {
	t.Helper()
	out, err := m.queue().Submit(t.Context(), in)
	if err != nil {
		t.Fatal(err)
	}
	return out
}

func TestSubmitDispatchesOnlyItemOfIdleQueue(t *testing.T) {
	t.Parallel()
	m := newMemory()
	first := submit(t, m, &Submit{Item: userItem(t, "one"), CheckArchived: true})
	if first.Turn == nil || first.Submission.Status != contract.SubmissionAttached {
		t.Fatalf("first submit = %+v", first)
	}
	if got := m.types(); !slices.Equal(got, []string{"submission.updated", "queue.updated", "submission.updated", "queue.updated"}) {
		t.Fatalf("events = %v", got)
	}
	second := submit(t, m, &Submit{Item: userItem(t, "two")})
	if second.Turn != nil || second.Submission.Status != contract.SubmissionQueued || len(second.Queue.SubmissionIDs) != 1 {
		t.Fatalf("second submit while running = %+v", second)
	}
	if second.Queue.Revision != m.state.Revision || m.rows[1].Position != 3 {
		t.Fatalf("revision %d, position %d", second.Queue.Revision, m.rows[1].Position)
	}
}

func TestSubmitReceiptPrecedesArchive(t *testing.T) {
	t.Parallel()
	m := newMemory()
	m.running = "t0"
	item := userItem(t, "one")
	first := submit(t, m, &Submit{Item: item, RequestID: "r1", CheckArchived: true})
	m.archived = true
	again := submit(t, m, &Submit{Item: item, RequestID: "r1", CheckArchived: true})
	if again.Submission.ID != first.Submission.ID || len(m.rows) != 1 {
		t.Fatalf("retry = %+v", again)
	}
	if _, err := m.queue().Submit(t.Context(), &Submit{Item: userItem(t, "other"), RequestID: "r1", CheckArchived: true}); !errors.Is(err, errs.ErrInvalidArgument) {
		t.Fatalf("different content error = %v", err)
	}
	if _, err := m.queue().Submit(t.Context(), &Submit{Item: item, RequestID: "r2", CheckArchived: true}); !errors.Is(err, contract.ErrArchived) {
		t.Fatalf("archived error = %v", err)
	}
	if m.rows[0].Fingerprint != session.Fingerprint(item) {
		t.Fatal("fingerprint is the SHA-256 of the item")
	}
}

func TestSubmitAdmission(t *testing.T) {
	t.Parallel()
	m := newMemory()
	m.running = "t0"
	for i := range contract.MaxQueued {
		submit(t, m, &Submit{Item: userItem(t, strconv.Itoa(i))})
	}
	if _, err := m.queue().Submit(t.Context(), &Submit{Item: userItem(t, "full")}); !errors.Is(err, contract.ErrQueueFull) {
		t.Fatalf("full error = %v", err)
	}
	hidden := submit(t, m, &Submit{Item: systemItem(t, "wake")})
	if hidden.Queue.HiddenCount != 1 || !m.rows[len(m.rows)-1].System {
		t.Fatalf("system submission = %+v", hidden.Queue)
	}
	if _, err := m.queue().Submit(t.Context(), &Submit{Item: userItem(t, "resume"), Resumes: []string{"i1"}}); !errors.Is(err, contract.ErrBusy) {
		t.Fatalf("resume while running error = %v", err)
	}
	m.running = ""
	m.state.PriorityTarget = "x"
	if _, err := m.queue().Submit(t.Context(), &Submit{Item: userItem(t, "resume"), Resumes: []string{"i1"}}); !errors.Is(err, contract.ErrQueueTransition) {
		t.Fatalf("resume during send-now error = %v", err)
	}
	files := newMemory()
	files.missing["gone"] = true
	if _, err := files.queue().Submit(t.Context(), &Submit{Item: json.RawMessage(`{"files":[{"file_id":"gone"}],"paths":[]}`)}); !errors.Is(err, contract.ErrInvalidItem) {
		t.Fatalf("missing file error = %v", err)
	}
}

func TestResumeDispatchesWhilePausedAndHeld(t *testing.T) {
	t.Parallel()
	m := newMemory()
	m.state.Paused = true
	m.hold = true
	m.slots = false
	out := submit(t, m, &Submit{Item: userItem(t, "answer"), Resumes: []string{"i1", "i2"}})
	if out.Turn == nil || m.opened[0] != contract.TriggerResume || !slices.Equal(m.resumed[0], []string{"i1", "i2"}) {
		t.Fatalf("resume = %+v, opened %v", out, m.opened)
	}
}

func TestHoldReasonPausesWithoutDispatch(t *testing.T) {
	t.Parallel()
	m := newMemory()
	out := submit(t, m, &Submit{Item: systemItem(t, "wake"), HoldReason: contract.ErrDaemonRestarted})
	if out.Turn != nil || !out.Queue.Paused || out.Queue.Reason.Code != contract.ErrDaemonRestarted.Code() {
		t.Fatalf("held submit = %+v", out)
	}
	deferred := newMemory()
	if out := submit(t, deferred, &Submit{Item: userItem(t, "later"), Deferred: true}); out.Turn != nil {
		t.Fatal("a deferred submission must not dispatch")
	}
}

func TestCapacityAndHeldPreparationKeepQueued(t *testing.T) {
	t.Parallel()
	m := newMemory()
	m.slots = false
	if out := submit(t, m, &Submit{Item: userItem(t, "one")}); out.Turn != nil || out.Submission.Status != contract.SubmissionQueued {
		t.Fatalf("no slot = %+v", out)
	}
	m.slots = true
	m.hold = true
	if err := m.queue().Refill(t.Context()); err != nil || m.turns != 0 {
		t.Fatalf("held refill = %v, turns %d", err, m.turns)
	}
	m.hold = false
	if err := m.queue().Refill(t.Context()); err != nil || m.turns != 1 || m.opened[0] != contract.TriggerNext {
		t.Fatalf("refill = %v, opened %v", err, m.opened)
	}
}

func TestAfterTurn(t *testing.T) {
	t.Parallel()
	m := newMemory()
	m.running = "t0"
	submit(t, m, &Submit{Item: userItem(t, "next")})
	m.running = ""
	if err := m.queue().AfterTurn(t.Context(), "t0", contract.TurnFailed); err != nil {
		t.Fatal(err)
	}
	if !m.state.Paused || m.state.Reason.Code != contract.ErrQueuePaused.Code() || m.turns != 0 {
		t.Fatalf("failed turn state = %+v", m.state)
	}
	m.state.Paused, m.state.Reason = false, nil
	if err := m.queue().AfterTurn(t.Context(), "t0", contract.TurnCompleted); err != nil || m.turns != 1 {
		t.Fatalf("completed turn = %v, turns %d", err, m.turns)
	}
	empty := newMemory()
	if err := empty.queue().AfterTurn(t.Context(), "t0", contract.TurnInterrupted); err != nil || empty.state.Paused {
		t.Fatalf("empty queue must not pause with a reason: %v %+v", err, empty.state)
	}
}

func TestUpdateQueueActions(t *testing.T) {
	t.Parallel()
	m := newMemory()
	m.running = "t0"
	a := submit(t, m, &Submit{Item: userItem(t, "a")}).Submission.ID
	b := submit(t, m, &Submit{Item: userItem(t, "b")}).Submission.ID
	rev := m.state.Revision
	q := m.queue()
	if err := q.Update(t.Context(), &contract.QueueAction{Type: contract.QueuePause, Revision: rev - 1}); !errors.Is(err, contract.ErrQueueRevisionMismatch) {
		t.Fatalf("stale revision error = %v", err)
	}
	if err := q.Update(t.Context(), &contract.QueueAction{Type: contract.QueueReorder, Revision: rev, SubmissionIDs: []string{a}}); !errors.Is(err, contract.ErrQueueRevisionMismatch) {
		t.Fatalf("partial reorder error = %v", err)
	}
	if err := q.Update(t.Context(), &contract.QueueAction{Type: contract.QueueReorder, Revision: rev, SubmissionIDs: []string{a, b}}); err != nil || m.state.Revision != rev {
		t.Fatalf("same order = %v, revision %d", err, m.state.Revision)
	}
	if err := q.Update(t.Context(), &contract.QueueAction{Type: contract.QueueReorder, Revision: rev, SubmissionIDs: []string{b, a}}); err != nil {
		t.Fatal(err)
	}
	c := queueContent(t, q)
	if !slices.Equal(c.Queue.SubmissionIDs, []string{b, a}) {
		t.Fatalf("order = %v", c.Queue.SubmissionIDs)
	}
	if err := q.Update(t.Context(), &contract.QueueAction{Type: contract.QueueReplace, Revision: m.state.Revision, SubmissionID: a, Item: `{"text":"A2"}`}); err != nil {
		t.Fatal(err)
	}
	if m.rows[m.find(a)].Item != `{"text":"A2","files":[],"paths":[]}` {
		t.Fatalf("replaced item = %s", m.rows[m.find(a)].Item)
	}
	if err := q.Update(t.Context(), &contract.QueueAction{Type: contract.QueueReplace, Revision: m.state.Revision, SubmissionID: a, Item: `{"text":"x","kind":"delegation"}`}); !errors.Is(err, contract.ErrInvalidItem) {
		t.Fatalf("replace with system error = %v", err)
	}
	if err := q.Update(t.Context(), &contract.QueueAction{Type: contract.QueueRemove, Revision: m.state.Revision, SubmissionID: a}); err != nil {
		t.Fatal(err)
	}
	if err := q.Update(t.Context(), &contract.QueueAction{Type: contract.QueueRemove, Revision: m.state.Revision, SubmissionID: a}); !errors.Is(err, contract.ErrSubmissionNotQueued) {
		t.Fatalf("second remove error = %v", err)
	}
	if err := q.Update(t.Context(), &contract.QueueAction{Type: "jump", Revision: m.state.Revision}); !errors.Is(err, contract.ErrInvalidItem) {
		t.Fatalf("unknown action error = %v", err)
	}
	if err := q.Update(t.Context(), &contract.QueueAction{Type: contract.QueuePause, Revision: m.state.Revision}); err != nil || !m.state.Paused || m.state.Reason != nil {
		t.Fatalf("pause = %v, %+v", err, m.state)
	}
	m.running = ""
	if err := q.Update(t.Context(), &contract.QueueAction{Type: contract.QueueResume, Revision: m.state.Revision}); err != nil || m.state.Paused || m.turns != 1 {
		t.Fatalf("resume = %v, %+v, turns %d", err, m.state, m.turns)
	}
}

func TestArchivedQueueRefusesReplaceAndSendNow(t *testing.T) {
	t.Parallel()
	m := newMemory()
	m.running = "t0"
	a := submit(t, m, &Submit{Item: userItem(t, "a")}).Submission.ID
	m.archived = true
	for _, typ := range []string{contract.QueueReplace, contract.QueueSendNow} {
		err := m.queue().Update(t.Context(), &contract.QueueAction{Type: typ, Revision: m.state.Revision, SubmissionID: a, Item: `{"text":"b"}`})
		if !errors.Is(err, contract.ErrArchived) {
			t.Errorf("%s error = %v", typ, err)
		}
	}
	if err := m.queue().Update(t.Context(), &contract.QueueAction{Type: contract.QueueRemove, Revision: m.state.Revision, SubmissionID: a}); err != nil {
		t.Fatalf("remove from an archived queue: %v", err)
	}
}

func TestRemovingLastItemClearsReasonedPause(t *testing.T) {
	t.Parallel()
	m := newMemory()
	m.running = "t0"
	a := submit(t, m, &Submit{Item: userItem(t, "a")}).Submission.ID
	q := m.queue()
	if err := q.Hold(t.Context(), contract.ErrQueuePaused); err != nil {
		t.Fatal(err)
	}
	if err := q.Update(t.Context(), &contract.QueueAction{Type: contract.QueueRemove, Revision: m.state.Revision, SubmissionID: a}); err != nil {
		t.Fatal(err)
	}
	if m.state.Paused || m.state.Reason != nil {
		t.Fatalf("state = %+v", m.state)
	}
	// A pause without a reason (user pause) survives removing the last item.
	b := submit(t, m, &Submit{Item: userItem(t, "b")}).Submission.ID
	q = m.queue()
	must(t, q.Hold(t.Context(), nil))
	must(t, q.Update(t.Context(), &contract.QueueAction{Type: contract.QueueRemove, Revision: m.state.Revision, SubmissionID: b}))
	if !m.state.Paused {
		t.Fatal("user pause must survive")
	}
}

func TestSendNowReservesAndDispatchesAfterInterrupt(t *testing.T) {
	t.Parallel()
	m := newMemory()
	m.running = "t0"
	a := submit(t, m, &Submit{Item: userItem(t, "a")}).Submission.ID
	b := submit(t, m, &Submit{Item: userItem(t, "b")}).Submission.ID
	q := m.queue()
	if err := q.Update(t.Context(), &contract.QueueAction{Type: contract.QueueSendNow, Revision: m.state.Revision, SubmissionID: b, ExpectedTurnID: "t9"}); !errors.Is(err, contract.ErrNoRunningTurn) {
		t.Fatalf("wrong turn error = %v", err)
	}
	if err := q.Update(t.Context(), &contract.QueueAction{Type: contract.QueueSendNow, Revision: m.state.Revision, SubmissionID: b, ExpectedTurnID: "t0"}); err != nil {
		t.Fatal(err)
	}
	if !m.state.Paused || !m.state.PriorityResume || m.state.PriorityTarget != b || m.interrupt[0] != "t0/"+b {
		t.Fatalf("reserved state = %+v, interrupt %v", m.state, m.interrupt)
	}
	if err := q.Update(t.Context(), &contract.QueueAction{Type: contract.QueuePause, Revision: m.state.Revision}); !errors.Is(err, contract.ErrQueueTransition) {
		t.Fatalf("mutation during send-now error = %v", err)
	}
	if err := q.Interrupt(t.Context(), "t0"); !errors.Is(err, contract.ErrQueueTransition) {
		t.Fatalf("interrupt during send-now error = %v", err)
	}
	// Delivered while the turn still runs: wait for its end.
	if err := q.AcknowledgePriority(t.Context(), b, "t0", nil); err != nil || !m.state.PriorityReady || m.turns != 0 {
		t.Fatalf("acknowledge = %v, %+v", err, m.state)
	}
	if err := q.AfterTurn(t.Context(), "other", contract.TurnInterrupted); err != nil || m.turns != 0 {
		t.Fatalf("another turn's end = %v", err)
	}
	m.running = ""
	if err := q.AfterTurn(t.Context(), "t0", contract.TurnInterrupted); err != nil {
		t.Fatal(err)
	}
	if m.turns != 1 || m.opened[0] != contract.TriggerPriority || m.state.Paused || m.state.PriorityTarget != "" {
		t.Fatalf("after priority dispatch: %+v, opened %v", m.state, m.opened)
	}
	if m.rows[m.find(b)].Status != contract.SubmissionAttached || m.rows[m.find(a)].Status != contract.SubmissionQueued {
		t.Fatal("the target, not the head, must dispatch")
	}
}

func TestSendNowWhilePausedKeepsPause(t *testing.T) {
	t.Parallel()
	m := newMemory()
	m.running = "t0"
	a := submit(t, m, &Submit{Item: userItem(t, "a")}).Submission.ID
	q := m.queue()
	must(t, q.Hold(t.Context(), nil))
	if err := q.Update(t.Context(), &contract.QueueAction{Type: contract.QueueSendNow, Revision: m.state.Revision, SubmissionID: a, ExpectedTurnID: "t0"}); err != nil {
		t.Fatal(err)
	}
	m.running = ""
	// The turn already ended: dispatch at once.
	if err := q.AcknowledgePriority(t.Context(), a, "t0", nil); err != nil || m.turns != 1 {
		t.Fatalf("acknowledge = %v, turns %d", err, m.turns)
	}
	if !m.state.Paused {
		t.Fatal("a queue paused before send-now stays paused")
	}
}

func TestSendNowFailuresReleaseReservation(t *testing.T) {
	t.Parallel()
	m := newMemory()
	m.running = "t0"
	a := submit(t, m, &Submit{Item: userItem(t, "a")}).Submission.ID
	q := m.queue()
	must(t, q.Update(t.Context(), &contract.QueueAction{Type: contract.QueueSendNow, Revision: m.state.Revision, SubmissionID: a, ExpectedTurnID: "t0"}))
	if err := q.AcknowledgePriority(t.Context(), "stale", "t0", nil); err != nil || m.state.PriorityTarget != a {
		t.Fatal("a stale acknowledgement is ignored")
	}
	if err := q.AcknowledgePriority(t.Context(), a, "t0", contract.ErrTurnInterrupted); err != nil {
		t.Fatal(err)
	}
	if m.state.PriorityTarget != "" || !m.state.Paused || m.state.Reason.Code != contract.ErrTurnInterrupted.Code() {
		t.Fatalf("failed delivery state = %+v", m.state)
	}
}

func TestSendNowIdleAndDeferredForCapacity(t *testing.T) {
	t.Parallel()
	m := newMemory()
	m.running = "t0"
	a := submit(t, m, &Submit{Item: userItem(t, "a")}).Submission.ID
	b := submit(t, m, &Submit{Item: userItem(t, "b")}).Submission.ID
	m.running = ""
	q := m.queue()
	must(t, q.Hold(t.Context(), nil))
	m.slots = false
	if err := q.Update(t.Context(), &contract.QueueAction{Type: contract.QueueSendNow, Revision: m.state.Revision, SubmissionID: b}); err != nil {
		t.Fatal(err)
	}
	c := queueContent(t, q)
	if m.turns != 0 || !slices.Equal(c.Queue.SubmissionIDs, []string{b, a}) {
		t.Fatalf("deferred send-now order = %v", c.Queue.SubmissionIDs)
	}
	m.slots = true
	if err := q.Update(t.Context(), &contract.QueueAction{Type: contract.QueueSendNow, Revision: m.state.Revision, SubmissionID: b}); err != nil || m.turns != 1 {
		t.Fatalf("idle send-now = %v, turns %d", err, m.turns)
	}
}

func TestHeldPriorityReleasesReservation(t *testing.T) {
	t.Parallel()
	m := newMemory()
	m.running = "t0"
	a := submit(t, m, &Submit{Item: userItem(t, "a")}).Submission.ID
	q := m.queue()
	must(t, q.Update(t.Context(), &contract.QueueAction{Type: contract.QueueSendNow, Revision: m.state.Revision, SubmissionID: a, ExpectedTurnID: "t0"}))
	must(t, q.AcknowledgePriority(t.Context(), a, "t0", nil))
	m.running, m.hold = "", true
	if err := q.AfterTurn(t.Context(), "t0", contract.TurnInterrupted); err != nil {
		t.Fatal(err)
	}
	if m.state.PriorityTarget != "" || m.rows[0].Status != contract.SubmissionQueued {
		t.Fatalf("held priority state = %+v", m.state)
	}
}

func TestInterruptPausesWithoutReason(t *testing.T) {
	t.Parallel()
	m := newMemory()
	q := m.queue()
	if err := q.Interrupt(t.Context(), "t0"); !errors.Is(err, contract.ErrNoRunningTurn) {
		t.Fatalf("idle interrupt error = %v", err)
	}
	m.running = "t0"
	if err := q.Interrupt(t.Context(), "t0"); err != nil {
		t.Fatal(err)
	}
	if !m.state.Paused || m.state.Reason != nil || m.interrupt[0] != "t0/" {
		t.Fatalf("state = %+v, interrupt %v", m.state, m.interrupt)
	}
}

func TestRecover(t *testing.T) {
	t.Parallel()
	m := newMemory()
	m.running = "t0"
	submit(t, m, &Submit{Item: userItem(t, "a")})
	m.state.PriorityTarget, m.state.PriorityTurn = "x", "t0"
	m.running = ""
	if err := m.queue().Recover(t.Context()); err != nil {
		t.Fatal(err)
	}
	if m.state.PriorityTarget != "" || !m.state.Paused || m.state.Reason.Code != contract.ErrDaemonRestarted.Code() {
		t.Fatalf("recovered state = %+v", m.state)
	}
	empty := newMemory()
	if err := empty.queue().Recover(t.Context()); err != nil || len(empty.events) != 0 {
		t.Fatalf("empty recover = %v, events %d", err, len(empty.events))
	}
	cb := newMemory()
	cb.state = State{PriorityTarget: "x", Paused: true, PriorityResume: true}
	cb.running = "t0"
	submit(t, cb, &Submit{Item: userItem(t, "a")})
	if err := cb.queue().RecoverCallback(t.Context()); err != nil {
		t.Fatal(err)
	}
	if cb.state.PriorityTarget != "" || cb.state.Reason.Code != contract.ErrQueuePaused.Code() {
		t.Fatalf("callback recovery = %+v", cb.state)
	}
}

func TestResume(t *testing.T) {
	t.Parallel()
	m := newMemory()
	m.state = State{Paused: true, Reason: &contract.Reason{Code: contract.ErrDaemonRestarted.Code()}}
	submit(t, m, &Submit{Item: systemItem(t, "continue")})
	if err := m.queue().Resume(t.Context()); err != nil || m.state.Paused || m.turns != 1 {
		t.Fatalf("resume = %v, %+v, turns %d", err, m.state, m.turns)
	}
}

func TestSystemSubmissions(t *testing.T) {
	t.Parallel()
	m := newMemory()
	m.running = "t0"
	user := submit(t, m, &Submit{Item: userItem(t, "u")}).Submission.ID
	wake := submit(t, m, &Submit{Item: systemItem(t, "wake"), Context: "secret"}).Submission.ID
	q := m.queue()
	for _, action := range []contract.QueueAction{
		{Type: contract.QueueRemove, SubmissionID: wake},
		{Type: contract.QueueReplace, SubmissionID: wake, Item: `{"text":"x"}`},
		{Type: contract.QueueSendNow, SubmissionID: wake, ExpectedTurnID: "t0"},
	} {
		action.Revision = m.state.Revision
		if err := q.Update(t.Context(), &action); !errors.Is(err, contract.ErrInvalidItem) {
			t.Errorf("%s on a system submission error = %v", action.Type, err)
		}
	}
	if _, err := q.Amend(t.Context(), user, systemItem(t, "x"), ""); !errors.Is(err, contract.ErrInvalidItem) {
		t.Fatalf("amend a user submission error = %v", err)
	}
	if _, err := q.Amend(t.Context(), wake, userItem(t, "x"), ""); !errors.Is(err, contract.ErrInvalidItem) {
		t.Fatalf("amend with a user item error = %v", err)
	}
	amended, err := q.Amend(t.Context(), wake, systemItem(t, "wake 2"), "secret 2")
	if err != nil || !amended || m.rows[m.find(wake)].Context != "secret 2" {
		t.Fatalf("amend = %v, %v", amended, err)
	}
	for _, e := range m.events {
		data, err := json.Marshal(e.payload)
		if err != nil {
			t.Fatal(err)
		}
		if strings.Contains(string(data), "secret") {
			t.Fatalf("private context leaked in %s: %s", e.typ, data)
		}
	}
	withdrawn, err := q.Withdraw(t.Context(), wake)
	if err != nil || !withdrawn {
		t.Fatalf("withdraw = %v, %v", withdrawn, err)
	}
	if again, err := q.Withdraw(t.Context(), wake); err != nil || again {
		t.Fatalf("second withdraw = %v, %v", again, err)
	}
	if again, err := q.Amend(t.Context(), "missing", systemItem(t, "x"), ""); err != nil || again {
		t.Fatalf("amend missing = %v, %v", again, err)
	}
}

func (m *memory) queue() *Queue {
	return New(m, m, &ids{n: len(m.rows)}, time.UnixMilli(1000), m.state)
}

func (m *memory) find(id string) int {
	return slices.IndexFunc(m.rows, func(r Row) bool { return r.ID == id })
}

func (m *memory) types() []string {
	out := make([]string, 0, len(m.events))
	for _, e := range m.events {
		out = append(out, e.typ)
	}
	m.events = nil
	return out
}

func must(t *testing.T, err error) {
	t.Helper()
	if err != nil {
		t.Fatal(err)
	}
}

func queueContent(t *testing.T, q *Queue) contract.QueueContent {
	t.Helper()
	c, err := q.Content(t.Context())
	must(t, err)
	return c
}
