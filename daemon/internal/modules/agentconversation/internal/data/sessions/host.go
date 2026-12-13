package sessions

import (
	"context"
	"fmt"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/queue"
	db "github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/data/persistence"
)

// queueOf binds the session's queue state machine to this unit, once per unit. It also loads the
// running turn and the root's archive flag the queue host reports.
func (u *unit) queueOf() (*queue.Queue, error) {
	if u.queue != nil {
		return u.queue, nil
	}
	state := queue.State{}
	row, err := u.q.GetQueue(u.ctx, u.id())
	switch {
	case err == nil:
		state = stateOf(&row)
	case !missing(err):
		return nil, fmt.Errorf("read session queue: %w", err)
	}
	running, ok, err := u.runningTurn()
	if err != nil {
		return nil, err
	}
	archived, err := rootArchived(u.ctx, u.q, &u.row)
	if err != nil {
		return nil, err
	}
	h := &host{u: u, archived: archived}
	if ok {
		h.running = running.ID
	}
	u.host = h
	u.queue = queue.New(&queueStore{u: u}, h, u.e.ids, u.now, state)
	return u.queue, nil
}

// setRunning keeps the host's view of the running turn current after this unit opens or ends one.
func (u *unit) setRunning(turnID string) {
	if u.host != nil {
		u.host.running = turnID
	}
}

// queueStore implements queue.Store over the unit's transaction.
type queueStore struct{ u *unit }

var _ queue.Store = (*queueStore)(nil)

func (s *queueStore) Queued(ctx context.Context) ([]queue.Row, error) {
	rows, err := s.u.q.QueuedSubmissions(ctx, s.u.id())
	if err != nil {
		return nil, fmt.Errorf("read queued submissions: %w", err)
	}
	out := make([]queue.Row, 0, len(rows))
	for i := range rows {
		out = append(out, submissionOf(&rows[i]))
	}
	return out, nil
}

func (s *queueStore) Submission(ctx context.Context, id string) (queue.Row, bool, error) {
	row, err := s.u.q.GetSubmission(ctx, db.GetSubmissionParams{SessionID: s.u.id(), ID: id})
	if missing(err) {
		return queue.Row{}, false, nil
	}
	if err != nil {
		return queue.Row{}, false, fmt.Errorf("read submission: %w", err)
	}
	return submissionOf(&row), true, nil
}

func (s *queueStore) SubmissionForRequest(ctx context.Context, requestID string) (queue.Row, bool, error) {
	row, err := s.u.q.SubmissionForRequest(ctx, db.SubmissionForRequestParams{SessionID: s.u.id(), ClientRequestID: null(requestID)})
	if missing(err) {
		return queue.Row{}, false, nil
	}
	if err != nil {
		return queue.Row{}, false, fmt.Errorf("read submission receipt: %w", err)
	}
	return submissionOf(&row), true, nil
}

func (s *queueStore) InsertSubmission(ctx context.Context, row *queue.Row) error {
	if err := s.u.q.InsertSubmission(ctx, db.InsertSubmissionParams{
		ID: row.ID, SessionID: s.u.id(), Position: row.Position, Item: row.Item, Context: row.Context,
		System: flag(row.System), ClientRequestID: null(row.RequestID), RequestFingerprint: null(row.Fingerprint),
		CreatedAt: row.CreatedAt.UnixMilli(),
	}); err != nil {
		return fmt.Errorf("insert submission: %w", err)
	}
	return nil
}

func (s *queueStore) SetStatus(ctx context.Context, id, status string) error {
	if err := s.u.q.SetSubmissionStatus(ctx, db.SetSubmissionStatusParams{Status: status, SessionID: s.u.id(), ID: id}); err != nil {
		return fmt.Errorf("save submission status: %w", err)
	}
	return nil
}

func (s *queueStore) SetItem(ctx context.Context, id, item, privateContext string) (bool, error) {
	n, err := s.u.q.SetQueuedItem(ctx, db.SetQueuedItemParams{Item: item, Context: privateContext, SessionID: s.u.id(), ID: id})
	if err != nil {
		return false, fmt.Errorf("replace queued item: %w", err)
	}
	return n > 0, nil
}

func (s *queueStore) SetPosition(ctx context.Context, id string, position int64) error {
	if err := s.u.q.SetSubmissionPosition(ctx, db.SetSubmissionPositionParams{Position: position, SessionID: s.u.id(), ID: id}); err != nil {
		return fmt.Errorf("save submission position: %w", err)
	}
	return nil
}

func (s *queueStore) SaveState(ctx context.Context, state *queue.State) error {
	params := db.UpsertQueueParams{
		SessionID: s.u.id(), Revision: state.Revision, Paused: flag(state.Paused),
		PriorityTarget: null(state.PriorityTarget), PriorityTurn: null(state.PriorityTurn),
		PriorityReady: flag(state.PriorityReady), PriorityResume: flag(state.PriorityResume),
	}
	if state.Reason != nil {
		params.ErrorCode, params.ErrorMsg = nullInt(int64(state.Reason.Code)), null(state.Reason.Msg)
	}
	if err := s.u.q.UpsertQueue(ctx, params); err != nil {
		return fmt.Errorf("save session queue: %w", err)
	}
	return nil
}

func (s *queueStore) RetainFiles(ctx context.Context, files []contract.FileRef) ([]contract.FileRef, error) {
	return s.u.retainFiles(ctx, files)
}

func (s *queueStore) Emit(_ context.Context, typ string, payload any) error {
	_, err := s.u.emit("", "", typ, 0, payload)
	return err
}

// retainFiles verifies each file exists, retains it for the session and fills its name (when
// empty), mime type and size.
func (u *unit) retainFiles(ctx context.Context, files []contract.FileRef) ([]contract.FileRef, error) {
	out := make([]contract.FileRef, 0, len(files))
	for _, ref := range files {
		file, err := u.e.files.Get(ctx, ref.ID)
		if err != nil {
			return nil, fmt.Errorf("verify session file: %w", err)
		}
		if err := u.e.files.Retain(ctx, file.ID, FileOwner(u.id())); err != nil {
			return nil, fmt.Errorf("retain session file: %w", err)
		}
		if ref.Name == "" {
			ref.Name = file.Name
		}
		ref.MimeType, ref.Size = file.MimeType, file.Size
		out = append(out, ref)
	}
	return out, nil
}

// host implements queue.Host for the unit's session.
type host struct {
	u        *unit
	running  string
	archived bool
}

var _ queue.Host = (*host)(nil)

func (h *host) RunningTurnID() string { return h.running }

func (h *host) Archived() bool { return h.archived }

func (h *host) SlotAvailable(ctx context.Context) (bool, error) {
	running, err := h.u.q.CountOtherRunningTurns(ctx, h.u.id())
	if err != nil {
		return false, fmt.Errorf("count running turns: %w", err)
	}
	return running < int64(h.u.e.maxRunning), nil
}

func (h *host) Open(_ context.Context, row *queue.Row, trigger contract.TurnTrigger, _ []string) (contract.Turn, bool, error) {
	return h.u.open(row, trigger)
}

func (h *host) Interrupt(_ context.Context, turnID, priorityTarget string) error {
	return h.u.requestInterrupt(turnID, priorityTarget)
}
