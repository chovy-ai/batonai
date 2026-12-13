package queue

import (
	"context"
	"encoding/json"
	"fmt"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/session"
	"github.com/chovy-ai/batonai/daemon/internal/shared/idgen"
	"github.com/chovy-ai/batonai/shared/errs"
)

// Row is one session_submission row.
type Row struct {
	ID          string
	Position    int64
	Item        string
	Context     string
	System      bool
	Status      string
	RequestID   string
	Fingerprint string
	CreatedAt   time.Time
}

// Resource is the submission's wire resource; the private context is never part of it.
func (r *Row) Resource() contract.Submission {
	return contract.Submission{ID: r.ID, Status: r.Status, Item: json.RawMessage(r.Item), CreatedAt: r.CreatedAt, RequestID: r.RequestID}
}

// State is the session_queue row; a session without a row has the zero State.
type State struct {
	Revision       int64
	Paused         bool
	Reason         *contract.Reason
	PriorityTarget string
	PriorityTurn   string
	PriorityReady  bool
	PriorityResume bool
}

// Store reads and writes one session's queue inside the caller's write transaction.
type Store interface {
	// Queued lists queued submissions by position, then ID.
	Queued(ctx context.Context) ([]Row, error)
	// Submission reads one submission of the session in any status.
	Submission(ctx context.Context, id string) (Row, bool, error)
	// SubmissionForRequest reads the submission created with a client request ID.
	SubmissionForRequest(ctx context.Context, requestID string) (Row, bool, error)
	InsertSubmission(ctx context.Context, row *Row) error
	SetStatus(ctx context.Context, id, status string) error
	// SetItem replaces a still-queued submission's item and context; false when not queued.
	SetItem(ctx context.Context, id, item, privateContext string) (bool, error)
	SetPosition(ctx context.Context, id string, position int64) error
	SaveState(ctx context.Context, state *State) error
	// RetainFiles verifies the files exist, retains them for the session and returns the
	// references with name (when empty), mime type and size filled in.
	RetainFiles(ctx context.Context, files []contract.FileRef) ([]contract.FileRef, error)
	// Emit writes one session event with the next seq.
	Emit(ctx context.Context, typ string, payload any) error
}

// Host is the session the queue belongs to, inside the same write transaction.
type Host interface {
	// RunningTurnID is the running turn, including a turn opened earlier in this transaction.
	RunningTurnID() string
	// Archived reports whether the session's root is archived.
	Archived() bool
	// SlotAvailable counts running turns of other sessions against the running-turn limit.
	SlotAvailable(ctx context.Context) (bool, error)
	// Open prepares and starts a turn for a queued submission; opened is false when a TurnSource
	// held it.
	Open(ctx context.Context, row *Row, trigger contract.TurnTrigger, resumes []string) (turn contract.Turn, opened bool, err error)
	// Interrupt records the interrupt intent of the running turn and delivers it after commit. A
	// non-empty priorityTarget acknowledges the send-now reservation after delivery.
	Interrupt(ctx context.Context, turnID, priorityTarget string) error
}

// Submit is one submission. Item is the decoded and re-encoded SubmitItem; its SHA-256 is the
// receipt fingerprint. CheckArchived rejects an archived root after the receipt lookup (user
// submissions). Resumes lists the detached interactions a resume continues.
type Submit struct {
	Item          json.RawMessage
	RequestID     string
	Resumes       []string
	Deferred      bool
	Context       string
	HoldReason    *errs.Error
	CheckArchived bool
}

// waits reports whether the submission stays queued instead of dispatching immediately.
func (in *Submit) waits() bool { return in.Deferred || in.HoldReason != nil }

// Queue applies the queue rules to one session within one write transaction. It is not safe for
// concurrent use; the transaction serializes it.
type Queue struct {
	store Store
	host  Host
	ids   idgen.Generator
	now   time.Time
	state State
}

// New binds the queue state read in the current transaction.
func New(store Store, host Host, ids idgen.Generator, now time.Time, state State) *Queue {
	return &Queue{store: store, host: host, ids: ids, now: now, state: state}
}

// State returns the current queue state.
func (q *Queue) State() State { return q.state }

// Content reads the queue and its queued submissions.
func (q *Queue) Content(ctx context.Context) (contract.QueueContent, error) {
	rows, err := q.store.Queued(ctx)
	if err != nil {
		return contract.QueueContent{}, fmt.Errorf("read queued submissions: %w", err)
	}
	return content(&q.state, rows), nil
}

func content(state *State, rows []Row) contract.QueueContent {
	out := contract.QueueContent{Queue: contract.Queue{
		Revision: state.Revision, Paused: state.Paused, Reason: state.Reason,
		PrioritySubmissionID: state.PriorityTarget, SubmissionIDs: []string{},
	}}
	for i := range rows {
		out.Queue.SubmissionIDs = append(out.Queue.SubmissionIDs, rows[i].ID)
		if rows[i].System {
			out.Queue.HiddenCount++
		}
		out.Submissions = append(out.Submissions, rows[i].Resource())
	}
	return out
}

func reasonOf(err *errs.Error) *contract.Reason {
	return &contract.Reason{Code: err.Code(), Msg: err.Error()}
}

// Hold pauses the queue. With a reason it only pauses a non-empty queue; an already paused queue
// keeps its reason.
func (q *Queue) Hold(ctx context.Context, reason *errs.Error) error {
	if q.state.Paused {
		return nil
	}
	if reason != nil {
		total, _, err := q.count(ctx)
		if err != nil {
			return err
		}
		if total == 0 {
			return nil
		}
		q.state.Reason = reasonOf(reason)
	}
	q.state.Paused = true
	return q.changed(ctx)
}

// Submit accepts a submission (B16 receipt first, then archive and admission), optionally pauses
// with HoldReason and dispatches it immediately when it is a resume, or the queue is unpaused,
// idle and this is its only item. Provider delivery of an opened turn happens after commit.
func (q *Queue) Submit(ctx context.Context, in *Submit) (contract.SubmitResult, error) {
	var out contract.SubmitResult
	if in == nil || len(in.RequestID) > contract.MaxRequestID {
		return out, errs.ErrInvalidArgument
	}
	fingerprint := session.Fingerprint(in.Item)
	row, found, err := q.existing(ctx, in.RequestID, fingerprint)
	if err != nil {
		return out, err
	}
	if !found {
		if in.CheckArchived && q.host.Archived() {
			return out, contract.ErrArchived
		}
		row, out.Turn, err = q.accept(ctx, in, fingerprint)
		if err != nil {
			return out, err
		}
	}
	out.Submission = row.Resource()
	c, err := q.Content(ctx)
	out.Queue = c.Queue
	return out, err
}

// DispatchNext dispatches the head of an unpaused, idle queue (trigger next).
func (q *Queue) DispatchNext(ctx context.Context) error {
	if q.state.Paused || q.host.RunningTurnID() != "" {
		return nil
	}
	rows, err := q.store.Queued(ctx)
	if err != nil {
		return fmt.Errorf("read next queued submission: %w", err)
	}
	if len(rows) == 0 {
		return nil
	}
	_, err = q.dispatch(ctx, &rows[0], contract.TriggerNext, nil)
	return err
}

// Refill dispatches the head for a freed slot unless a send-now target is pending.
func (q *Queue) Refill(ctx context.Context) error {
	if q.state.PriorityTarget != "" {
		return nil
	}
	return q.DispatchNext(ctx)
}

// AfterTurn advances the queue when turnID ended with status: a ready send-now target of that
// turn dispatches (trigger priority); otherwise a completed turn dispatches the next submission
// and any other end pauses the queue with contract.ErrQueuePaused.
func (q *Queue) AfterTurn(ctx context.Context, turnID string, status contract.TurnStatus) error {
	if q.state.PriorityTarget != "" {
		if q.state.PriorityTurn != turnID || !q.state.PriorityReady {
			return nil
		}
		row, err := q.queued(ctx, q.state.PriorityTarget)
		if err != nil {
			return err
		}
		_, err = q.dispatch(ctx, &row, contract.TriggerPriority, nil)
		return err
	}
	if status == contract.TurnCompleted {
		return q.DispatchNext(ctx)
	}
	return q.Hold(ctx, contract.ErrQueuePaused)
}

// Interrupt rejects a pending send-now target, records the interrupt of the running turn and
// pauses the queue without a reason.
func (q *Queue) Interrupt(ctx context.Context, turnID string) error {
	if q.state.PriorityTarget != "" {
		return contract.ErrQueueTransition
	}
	if turnID == "" || q.host.RunningTurnID() != turnID {
		return contract.ErrNoRunningTurn
	}
	if err := q.host.Interrupt(ctx, turnID, ""); err != nil {
		return fmt.Errorf("request turn interrupt: %w", err)
	}
	return q.Hold(ctx, nil)
}

// Update applies a user queue action at its expected revision. Replace and send-now refuse an
// archived root; replace validates the new item as user input.
func (q *Queue) Update(ctx context.Context, action *contract.QueueAction) error {
	if action == nil {
		return fmt.Errorf("update queue without an action: %w", contract.ErrInvalidItem)
	}
	replacement := ""
	if action.Type == contract.QueueReplace || action.Type == contract.QueueSendNow {
		if q.host.Archived() {
			return contract.ErrArchived
		}
	}
	if action.Type == contract.QueueReplace {
		item, err := DecodeUserItem(action.Item)
		if err != nil {
			return err
		}
		raw, err := EncodeItem(&item)
		if err != nil {
			return err
		}
		replacement = string(raw)
	}
	if err := q.check(action.Revision); err != nil {
		return err
	}
	switch action.Type {
	case contract.QueuePause:
		return q.Hold(ctx, nil)
	case contract.QueueResume:
		q.clearPause()
		if err := q.changed(ctx); err != nil {
			return err
		}
		return q.DispatchNext(ctx)
	case contract.QueueRemove:
		return q.remove(ctx, action.SubmissionID)
	case contract.QueueReplace:
		return q.replace(ctx, action.SubmissionID, replacement)
	case contract.QueueReorder:
		return q.Reorder(ctx, action.SubmissionIDs)
	case contract.QueueSendNow:
		return q.sendNow(ctx, action.SubmissionID, action.ExpectedTurnID)
	default:
		return fmt.Errorf("unknown queue action %q: %w", action.Type, contract.ErrInvalidItem)
	}
}

// Resume unpauses the queue and dispatches its head, for another module's resume after recovery.
func (q *Queue) Resume(ctx context.Context) error {
	if q.state.PriorityTarget != "" {
		return contract.ErrQueueTransition
	}
	if q.state.Paused || q.state.Reason != nil {
		q.clearPause()
		if err := q.changed(ctx); err != nil {
			return err
		}
	}
	return q.DispatchNext(ctx)
}

// Reorder sets the queue order; ids must list exactly the queued submissions
// (contract.ErrQueueRevisionMismatch otherwise). An unchanged order writes nothing.
func (q *Queue) Reorder(ctx context.Context, ids []string) error {
	return q.reorder(ctx, ids)
}

// AcknowledgePriority runs after the send-now interrupt was delivered (or failed) in a new
// transaction. A stale reservation is ignored. A delivery failure releases the reservation and
// keeps the queue paused with the failure's code. If the interrupted turn is still running the
// target waits for its end (priority_ready); otherwise the target dispatches now.
func (q *Queue) AcknowledgePriority(ctx context.Context, target, turnID string, deliveryErr error) error {
	if q.state.PriorityTarget != target || q.state.PriorityTurn != turnID {
		return nil
	}
	if deliveryErr != nil {
		q.clearPriority()
		q.state.Reason = reasonOf(contract.FailureCode(deliveryErr))
		return q.changed(ctx)
	}
	if q.host.RunningTurnID() == turnID {
		q.state.PriorityReady = true
		if err := q.store.SaveState(ctx, &q.state); err != nil {
			return fmt.Errorf("save queue: %w", err)
		}
		return nil
	}
	row, err := q.queued(ctx, target)
	if err != nil {
		return err
	}
	_, err = q.dispatch(ctx, &row, contract.TriggerPriority, nil)
	return err
}

// Recover runs at startup: it releases a send-now reservation (and its pause) and pauses a
// non-empty queue with contract.ErrDaemonRestarted so it waits for the user (or delegation).
func (q *Queue) Recover(ctx context.Context) error {
	changed := q.state.PriorityTarget != ""
	if changed {
		q.clearPriority()
		q.clearPause()
	}
	total, _, err := q.count(ctx)
	if err != nil {
		return err
	}
	if total > 0 {
		q.state.Paused = true
		q.state.Reason = reasonOf(contract.ErrDaemonRestarted)
		changed = true
	}
	if changed {
		return q.changed(ctx)
	}
	return nil
}

// RecoverCallback runs after a failed provider callback: a reservation cannot stay pending, so it
// is released and the queue pauses with contract.ErrQueuePaused.
func (q *Queue) RecoverCallback(ctx context.Context) error {
	if q.state.PriorityTarget == "" {
		return nil
	}
	q.clearPriority()
	q.clearPause()
	return q.Hold(ctx, contract.ErrQueuePaused)
}

// Amend replaces a still-queued system submission's item and private context; false when it is
// missing or no longer queued. Amending a user submission, or with a user item, fails with
// contract.ErrInvalidItem.
func (q *Queue) Amend(ctx context.Context, id string, item json.RawMessage, privateContext string) (bool, error) {
	if !IsSystem(string(item)) {
		return false, fmt.Errorf("amend with a user item: %w", contract.ErrInvalidItem)
	}
	row, found, err := q.system(ctx, id)
	if err != nil || !found {
		return false, err
	}
	row.Item, err = q.normalize(ctx, item)
	if err != nil {
		return false, err
	}
	row.Context = privateContext
	amended, err := q.store.SetItem(ctx, row.ID, row.Item, row.Context)
	if err != nil {
		return false, fmt.Errorf("amend system submission: %w", err)
	}
	if !amended {
		return false, nil
	}
	if err := q.emit(ctx, &row); err != nil {
		return false, err
	}
	return true, q.changed(ctx)
}

// Withdraw removes a still-queued system submission; false when it is missing or no longer queued.
func (q *Queue) Withdraw(ctx context.Context, id string) (bool, error) {
	row, found, err := q.system(ctx, id)
	if err != nil || !found {
		return false, err
	}
	if err := q.setStatus(ctx, &row, contract.SubmissionRemoved); err != nil {
		return false, err
	}
	return true, q.changed(ctx)
}

func (q *Queue) count(ctx context.Context) (total, hidden int, err error) {
	rows, err := q.store.Queued(ctx)
	if err != nil {
		return 0, 0, fmt.Errorf("count queued submissions: %w", err)
	}
	for i := range rows {
		if rows[i].System {
			hidden++
		}
	}
	return len(rows), hidden, nil
}

// changed advances the revision, saves the state and emits queue.updated.
func (q *Queue) changed(ctx context.Context) error {
	q.state.Revision++
	if err := q.store.SaveState(ctx, &q.state); err != nil {
		return fmt.Errorf("save queue: %w", err)
	}
	c, err := q.Content(ctx)
	if err != nil {
		return err
	}
	if err := q.store.Emit(ctx, contract.EventQueueUpdated, c.Queue); err != nil {
		return fmt.Errorf("emit queue update: %w", err)
	}
	return nil
}

func (q *Queue) emit(ctx context.Context, row *Row) error {
	if err := q.store.Emit(ctx, contract.EventSubmissionUpdated, row.Resource()); err != nil {
		return fmt.Errorf("emit submission update: %w", err)
	}
	return nil
}

// check rejects a stale revision (contract.ErrQueueRevisionMismatch) and any mutation while a
// send-now target is pending (contract.ErrQueueTransition).
func (q *Queue) check(revision int64) error {
	if q.state.Revision != revision {
		return contract.ErrQueueRevisionMismatch
	}
	if q.state.PriorityTarget != "" {
		return contract.ErrQueueTransition
	}
	return nil
}

func (q *Queue) queued(ctx context.Context, id string) (Row, error) {
	row, found, err := q.store.Submission(ctx, id)
	if err != nil {
		return row, fmt.Errorf("read queued submission: %w", err)
	}
	if !found || row.Status != contract.SubmissionQueued {
		return row, contract.ErrSubmissionNotQueued
	}
	return row, nil
}

func (q *Queue) setStatus(ctx context.Context, row *Row, status string) error {
	row.Status = status
	if err := q.store.SetStatus(ctx, row.ID, status); err != nil {
		return fmt.Errorf("save submission status: %w", err)
	}
	return q.emit(ctx, row)
}

func (q *Queue) clearPause() {
	q.state.Paused = false
	q.state.Reason = nil
}

func (q *Queue) clearPriority() {
	q.state.PriorityTarget, q.state.PriorityTurn = "", ""
	q.state.PriorityReady, q.state.PriorityResume = false, false
}

func (q *Queue) existing(ctx context.Context, requestID, fingerprint string) (Row, bool, error) {
	if requestID == "" {
		return Row{}, false, nil
	}
	row, found, err := q.store.SubmissionForRequest(ctx, requestID)
	if err != nil {
		return row, false, fmt.Errorf("read submission receipt: %w", err)
	}
	if found && row.Fingerprint != fingerprint {
		return row, true, fmt.Errorf("client request ID belongs to different content: %w", errs.ErrInvalidArgument)
	}
	return row, found, nil
}

func (q *Queue) accept(ctx context.Context, in *Submit, fingerprint string) (Row, *contract.Turn, error) {
	system := IsSystem(string(in.Item))
	if err := q.admit(ctx, in, system); err != nil {
		return Row{}, nil, err
	}
	row, err := q.insert(ctx, in, fingerprint, system)
	if err != nil {
		return row, nil, err
	}
	if in.HoldReason != nil {
		if err := q.Hold(ctx, in.HoldReason); err != nil {
			return row, nil, err
		}
	}
	immediate, err := q.dispatchImmediately(ctx, in)
	if err != nil || !immediate {
		return row, nil, err
	}
	trigger := contract.TriggerSubmit
	if len(in.Resumes) > 0 {
		trigger = contract.TriggerResume
	}
	turn, err := q.dispatch(ctx, &row, trigger, in.Resumes)
	return row, turn, err
}

// admit: a resume needs no running turn (contract.ErrBusy) and no send-now target; a visible
// submission needs room under contract.MaxQueued.
func (q *Queue) admit(ctx context.Context, in *Submit, system bool) error {
	if len(in.Resumes) > 0 {
		if q.host.RunningTurnID() != "" {
			return contract.ErrBusy
		}
		if q.state.PriorityTarget != "" {
			return contract.ErrQueueTransition
		}
		return nil
	}
	if system {
		return nil
	}
	total, hidden, err := q.count(ctx)
	if err != nil {
		return err
	}
	if total-hidden >= contract.MaxQueued {
		return contract.ErrQueueFull
	}
	return nil
}

func (q *Queue) dispatchImmediately(ctx context.Context, in *Submit) (bool, error) {
	if in.waits() {
		return false, nil
	}
	if len(in.Resumes) > 0 {
		return true, nil
	}
	if q.state.Paused || q.host.RunningTurnID() != "" {
		return false, nil
	}
	total, _, err := q.count(ctx)
	return total == 1, err
}

func (q *Queue) normalize(ctx context.Context, raw json.RawMessage) (string, error) {
	item, err := DecodeItem(string(raw))
	if err != nil {
		return "", err
	}
	files := item.Files
	if len(files) > 0 {
		files, err = q.store.RetainFiles(ctx, files)
		if err != nil {
			return "", fmt.Errorf("verify queued files: %w: %w", contract.ErrInvalidItem, err)
		}
	}
	return Normalize(raw, files)
}

func (q *Queue) insert(ctx context.Context, in *Submit, fingerprint string, system bool) (Row, error) {
	item, err := q.normalize(ctx, in.Item)
	if err != nil {
		return Row{}, err
	}
	id, err := q.ids.New()
	if err != nil {
		return Row{}, fmt.Errorf("assign submission ID: %w", err)
	}
	row := Row{
		ID: id.String(), Position: q.state.Revision + 1, Item: item, Context: in.Context, System: system,
		Status: contract.SubmissionQueued, RequestID: in.RequestID, CreatedAt: q.now,
	}
	if in.RequestID != "" {
		row.Fingerprint = fingerprint
	}
	if err := q.store.InsertSubmission(ctx, &row); err != nil {
		return row, fmt.Errorf("insert submission: %w", err)
	}
	if err := q.emit(ctx, &row); err != nil {
		return row, err
	}
	return row, q.changed(ctx)
}

// dispatch admits capacity, opens the turn and attaches the submission. A turn not admitted for
// capacity stays queued (a send-now target moves to the head and loses its reservation); a held
// turn stays queued and releases a priority reservation.
func (q *Queue) dispatch(ctx context.Context, row *Row, trigger contract.TurnTrigger, resumes []string) (*contract.Turn, error) {
	admitted, err := q.admitCapacity(ctx, row.ID, trigger, len(resumes) > 0)
	if err != nil || !admitted {
		return nil, err
	}
	turn, opened, err := q.host.Open(ctx, row, trigger, resumes)
	if err != nil {
		return nil, fmt.Errorf("open queued turn: %w", err)
	}
	if !opened {
		return nil, q.held(ctx, trigger)
	}
	if trigger == contract.TriggerPriority && q.state.PriorityTarget != "" {
		resume := q.state.PriorityResume
		q.clearPriority()
		if resume {
			q.clearPause()
		}
	}
	if err := q.setStatus(ctx, row, contract.SubmissionAttached); err != nil {
		return nil, err
	}
	if err := q.changed(ctx); err != nil {
		return nil, err
	}
	return &turn, nil
}

func (q *Queue) held(ctx context.Context, trigger contract.TurnTrigger) error {
	if trigger == contract.TriggerResume {
		return fmt.Errorf("hold a resumed turn: %w", contract.ErrInvalidItem)
	}
	if trigger == contract.TriggerPriority && q.state.PriorityTarget != "" {
		q.clearPriority()
		return q.changed(ctx)
	}
	return nil
}

func (q *Queue) admitCapacity(ctx context.Context, id string, trigger contract.TurnTrigger, resumes bool) (bool, error) {
	if resumes {
		return true, nil
	}
	available, err := q.host.SlotAvailable(ctx)
	if err != nil {
		return false, fmt.Errorf("check running-turn capacity: %w", err)
	}
	if available {
		return true, nil
	}
	if trigger == contract.TriggerPriority {
		return false, q.deferPriority(ctx, id)
	}
	return false, nil
}

// deferPriority keeps a send-now target at the head when another session took the slot.
func (q *Queue) deferPriority(ctx context.Context, id string) error {
	rows, err := q.store.Queued(ctx)
	if err != nil {
		return fmt.Errorf("read priority queue order: %w", err)
	}
	ids := []string{id}
	for i := range rows {
		if rows[i].ID != id {
			ids = append(ids, rows[i].ID)
		}
	}
	if err := q.reorder(ctx, ids); err != nil {
		return err
	}
	if q.state.PriorityTarget == "" {
		return nil
	}
	resume := q.state.PriorityResume
	q.clearPriority()
	if resume {
		q.clearPause()
	}
	return q.changed(ctx)
}

func (q *Queue) remove(ctx context.Context, id string) error {
	row, err := q.queued(ctx, id)
	if err != nil {
		return err
	}
	if err := CheckUserItem(row.Item); err != nil {
		return err
	}
	total, _, err := q.count(ctx)
	if err != nil {
		return err
	}
	if err := q.setStatus(ctx, &row, contract.SubmissionRemoved); err != nil {
		return err
	}
	if total == 1 && q.state.Reason != nil {
		q.clearPause()
	}
	return q.changed(ctx)
}

func (q *Queue) replace(ctx context.Context, id, raw string) error {
	row, err := q.queued(ctx, id)
	if err != nil {
		return err
	}
	if err := CheckUserItem(row.Item); err != nil {
		return err
	}
	row.Item, err = q.normalize(ctx, json.RawMessage(raw))
	if err != nil {
		return err
	}
	replaced, err := q.store.SetItem(ctx, row.ID, row.Item, row.Context)
	if err != nil {
		return fmt.Errorf("replace queued input: %w", err)
	}
	if !replaced {
		return contract.ErrSubmissionNotQueued
	}
	if err := q.emit(ctx, &row); err != nil {
		return err
	}
	return q.changed(ctx)
}

func (q *Queue) reorder(ctx context.Context, ids []string) error {
	rows, err := q.store.Queued(ctx)
	if err != nil {
		return fmt.Errorf("read queue order: %w", err)
	}
	if len(ids) != len(rows) {
		return contract.ErrQueueRevisionMismatch
	}
	positions := make(map[string]int, len(rows))
	for i := range rows {
		positions[rows[i].ID] = i
	}
	same := true
	for i, id := range ids {
		position, found := positions[id]
		if !found {
			return contract.ErrQueueRevisionMismatch
		}
		delete(positions, id)
		same = same && i == position
	}
	if same {
		return nil
	}
	for i, id := range ids {
		if err := q.store.SetPosition(ctx, id, int64(i)); err != nil {
			return fmt.Errorf("save queue position: %w", err)
		}
	}
	return q.changed(ctx)
}

// sendNow dispatches a user submission at once when idle; otherwise it reserves it, pauses the
// queue and interrupts the running turn, which must be expectedTurnID (contract.ErrNoRunningTurn).
func (q *Queue) sendNow(ctx context.Context, id, expectedTurnID string) error {
	row, err := q.queued(ctx, id)
	if err != nil {
		return err
	}
	if err := CheckUserItem(row.Item); err != nil {
		return err
	}
	running := q.host.RunningTurnID()
	if running != expectedTurnID {
		return contract.ErrNoRunningTurn
	}
	if running == "" {
		_, err := q.dispatch(ctx, &row, contract.TriggerPriority, nil)
		return err
	}
	if err := q.host.Interrupt(ctx, running, id); err != nil {
		return fmt.Errorf("reserve queue interrupt: %w", err)
	}
	q.state.PriorityResume = !q.state.Paused
	q.state.Paused = true
	q.state.PriorityTarget, q.state.PriorityTurn = id, running
	return q.changed(ctx)
}

func (q *Queue) system(ctx context.Context, id string) (Row, bool, error) {
	row, found, err := q.store.Submission(ctx, id)
	if err != nil {
		return row, false, fmt.Errorf("read system submission: %w", err)
	}
	if !found {
		return row, false, nil
	}
	if !row.System {
		return row, false, fmt.Errorf("submission %s is not a system submission: %w", id, contract.ErrInvalidItem)
	}
	return row, row.Status == contract.SubmissionQueued, nil
}
