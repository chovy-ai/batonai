package conversation

import (
	"context"
	"fmt"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/queue"
)

// queueOf binds the session's queue state machine to this unit, once per unit. It also loads the
// running turn and the root's archive flag the queue host reports.
func (u *unit) queueOf() (*queue.Queue, error) {
	if u.queue != nil {
		return u.queue, nil
	}
	state, err := u.repo.Queue(u.ctx, u.id())
	if err != nil {
		return nil, fmt.Errorf("read session queue: %w", err)
	}
	running, ok, err := u.runningTurn()
	if err != nil {
		return nil, err
	}
	archived, err := u.e.rootArchived(u.ctx, &u.row)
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
	rows, err := s.u.repo.QueuedSubmissions(ctx, s.u.id())
	if err != nil {
		return nil, fmt.Errorf("read queued submissions: %w", err)
	}
	return rows, nil
}

func (s *queueStore) Submission(ctx context.Context, id string) (queue.Row, bool, error) {
	row, ok, err := s.u.repo.Submission(ctx, s.u.id(), id)
	if err != nil {
		return queue.Row{}, false, fmt.Errorf("read submission: %w", err)
	}
	return row, ok, nil
}

func (s *queueStore) SubmissionForRequest(ctx context.Context, requestID string) (queue.Row, bool, error) {
	row, ok, err := s.u.repo.SubmissionForRequest(ctx, s.u.id(), requestID)
	if err != nil {
		return queue.Row{}, false, fmt.Errorf("read submission receipt: %w", err)
	}
	return row, ok, nil
}

func (s *queueStore) InsertSubmission(ctx context.Context, row *queue.Row) error {
	if err := s.u.repo.InsertSubmission(ctx, s.u.id(), row); err != nil {
		return fmt.Errorf("insert submission: %w", err)
	}
	return nil
}

func (s *queueStore) SetStatus(ctx context.Context, id, status string) error {
	if err := s.u.repo.SetSubmissionStatus(ctx, s.u.id(), id, status); err != nil {
		return fmt.Errorf("save submission status: %w", err)
	}
	return nil
}

func (s *queueStore) SetItem(ctx context.Context, id, item, privateContext string) (bool, error) {
	ok, err := s.u.repo.SetQueuedItem(ctx, s.u.id(), id, item, privateContext)
	if err != nil {
		return false, fmt.Errorf("replace queued item: %w", err)
	}
	return ok, nil
}

func (s *queueStore) SetPosition(ctx context.Context, id string, position int64) error {
	if err := s.u.repo.SetSubmissionPosition(ctx, s.u.id(), id, position); err != nil {
		return fmt.Errorf("save submission position: %w", err)
	}
	return nil
}

func (s *queueStore) SaveState(ctx context.Context, state *queue.State) error {
	if err := s.u.repo.SaveQueue(ctx, s.u.id(), state); err != nil {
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
		if err := u.e.files.Retain(ctx, file.ID, u.id()); err != nil {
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
	running, err := h.u.repo.CountOtherRunningTurns(ctx, h.u.id())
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
