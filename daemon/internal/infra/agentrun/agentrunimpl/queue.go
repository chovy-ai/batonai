package agentrunimpl

import (
	"bytes"
	"context"
	"crypto/sha256"
	"database/sql"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"strings"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	db "github.com/chovy-ai/batonai/daemon/internal/infra/agentrun/agentrunimpl/persistence"
	"github.com/chovy-ai/batonai/shared/errs"
)

// Prepare registers the read-only turn preparation callback during assembly.
func (s *Sessions) Prepare(kind string, preparer agentrun.TurnPreparer) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.preparers[kind] = preparer
}

func (s *Sessions) preparer(kind string) agentrun.TurnPreparer {
	s.mu.RLock()
	defer s.mu.RUnlock()
	return s.preparers[kind]
}

type queueChange struct {
	tx       *change
	row      db.AgentrunQueue
	followup agentrun.Followup
}

func (s *Sessions) readQueue(tx *change) (*queueChange, error) {
	row, err := tx.q.GetQueue(tx.ctx, tx.row.ID)
	if isMissing(err) {
		row = db.AgentrunQueue{SessionID: tx.row.ID}
	} else if err != nil {
		return nil, fmt.Errorf("read queue: %w", err)
	}
	return &queueChange{tx: tx, row: row}, nil
}

func (s *Sessions) queueChange(ctx context.Context, id string, apply func(*queueChange) error) error {
	return s.change(ctx, id, false, func(tx *change) error {
		if s.preparer(tx.row.OwnerKind) == nil {
			return agentrun.ErrInvalid
		}
		q, err := s.readQueue(tx)
		if err != nil {
			return err
		}
		return apply(q)
	})
}

func (q *queueChange) save() error {
	r := q.row
	if err := q.tx.q.UpsertQueue(q.tx.ctx, db.UpsertQueueParams(r)); err != nil {
		return fmt.Errorf("save queue: %w", err)
	}
	return nil
}

func (q *queueChange) content() (agentrun.QueueContent, error) {
	rows, err := q.tx.q.QueuedSubmissions(q.tx.ctx, q.row.SessionID)
	if err != nil {
		return agentrun.QueueContent{}, fmt.Errorf("read queued submissions: %w", err)
	}
	out := agentrun.QueueContent{Queue: agentrun.Queue{Revision: q.row.Revision, Paused: q.row.Paused != 0, Reason: reason(q.row.ErrorCode, q.row.ErrorMsg), PrioritySubmissionID: q.row.PriorityTarget.String, SubmissionIDs: []string{}}}
	for i := range rows {
		out.Queue.SubmissionIDs = append(out.Queue.SubmissionIDs, rows[i].ID)
		if systemQueuedItem(rows[i].Item) {
			out.Queue.HiddenCount++
		}
		out.Submissions = append(out.Submissions, submissionResource(&rows[i]))
	}
	return out, nil
}

func (q *queueChange) changed() error {
	q.row.Revision++
	content, err := q.content()
	if err != nil {
		return err
	}
	q.row.QueuedCount = int64(len(content.Queue.SubmissionIDs))
	q.row.HiddenCount = content.Queue.HiddenCount
	if err := q.save(); err != nil {
		return err
	}
	return q.tx.event(nil, "", agentrun.EventQueueUpdated, true, content.Queue)
}

func (q *queueChange) emit(row *db.AgentrunSubmission) error {
	return q.tx.event(nil, "", agentrun.EventSubmissionUpdated, true, submissionResource(row))
}

func (q *queueChange) check(revision int64) error {
	if q.row.Revision != revision {
		return agentrun.ErrQueueRevisionMismatch
	}
	if q.row.PriorityTarget.Valid {
		return agentrun.ErrQueueTransition
	}
	return nil
}

func (q *queueChange) queued(id string) (db.AgentrunSubmission, error) {
	row, err := q.tx.q.GetSubmission(q.tx.ctx, db.GetSubmissionParams{SessionID: q.row.SessionID, ID: id})
	if isMissing(err) || (err == nil && row.Status != agentrun.SubmissionQueued) {
		return row, agentrun.ErrSubmissionNotQueued
	}
	if err != nil {
		return row, fmt.Errorf("read queued submission: %w", err)
	}
	return row, nil
}

func (q *queueChange) saveSubmission(row *db.AgentrunSubmission) error {
	if err := q.tx.q.SaveSubmission(q.tx.ctx, db.SaveSubmissionParams{ID: row.ID, Status: row.Status, MessageID: row.MessageID}); err != nil {
		return fmt.Errorf("save submission: %w", err)
	}
	return q.emit(row)
}

func submissionResource(row *db.AgentrunSubmission) agentrun.Submission {
	return agentrun.Submission{ID: row.ID, Status: row.Status, MessageID: row.MessageID.String, Item: json.RawMessage(row.Item), CreatedAt: instant(row.CreatedAt), RequestID: row.ClientRequestID.String}
}

// GetQueue reads queue state without creating a row; owners without preparation have no queue.
func (s *Sessions) GetQueue(ctx context.Context, id string) (agentrun.QueueContent, error) {
	var out agentrun.QueueContent
	err := s.store.InReadTx(ctx, func(ctx context.Context) error {
		row, err := s.read(ctx, id)
		if err != nil {
			return err
		}
		if s.preparer(row.OwnerKind) == nil {
			out.Queue.SubmissionIDs = []string{}
			return nil
		}
		q, err := s.readQueue(&change{ctx: ctx, q: s.queries(ctx), row: row})
		if err != nil {
			return err
		}
		out, err = q.content()
		return err
	})
	if err != nil {
		return out, fmt.Errorf("read queue snapshot: %w", err)
	}
	return out, nil
}

// QueueStates reads existing queue summaries, including writes in the current transaction.
func (s *Sessions) QueueStates(ctx context.Context, ids []string) (map[string]agentrun.QueueState, error) {
	out := make(map[string]agentrun.QueueState)
	err := s.store.InReadTx(ctx, func(ctx context.Context) error {
		rows, err := s.queries(ctx).GetQueues(ctx, ids)
		if err != nil {
			return fmt.Errorf("read queues: %w", err)
		}
		for i := range rows {
			r := &rows[i]
			session, err := s.read(ctx, r.SessionID)
			if err != nil {
				return err
			}
			if s.preparer(session.OwnerKind) != nil {
				out[r.SessionID] = agentrun.QueueState{QueuedCount: r.QueuedCount, HiddenCount: r.HiddenCount, Paused: r.Paused != 0, PrioritySubmissionID: r.PriorityTarget.String}
			}
		}
		return nil
	})
	if err != nil {
		return out, fmt.Errorf("read queue summaries: %w", err)
	}
	return out, nil
}

// SubmissionForRequest looks up the original durable acceptance of a request.
func (s *Sessions) SubmissionForRequest(ctx context.Context, id, requestID string) (agentrun.Submission, bool, error) {
	var out agentrun.Submission
	var found bool
	err := s.store.InReadTx(ctx, func(ctx context.Context) error {
		session, err := s.read(ctx, id)
		if err != nil {
			return err
		}
		if requestID == "" || s.preparer(session.OwnerKind) == nil {
			return nil
		}
		row, err := s.queries(ctx).SubmissionForRequest(ctx, db.SubmissionForRequestParams{SessionID: id, ClientRequestID: stringValue(requestID)})
		if isMissing(err) {
			return nil
		}
		if err != nil {
			return fmt.Errorf("read submission receipt: %w", err)
		}
		out = submissionResource(&row)
		found = true
		return nil
	})
	if err != nil {
		return out, false, fmt.Errorf("read submission receipt: %w", err)
	}
	return out, found, nil
}

// Submit accepts input atomically and returns provider delivery only after durable acceptance.
func (s *Sessions) Submit(ctx context.Context, id string, input *agentrun.SubmitInput) (agentrun.SubmitResult, error) {
	var out agentrun.SubmitResult
	err := s.queueChange(ctx, id, func(q *queueChange) error {
		var err error
		out, err = s.acceptSubmission(q, input)
		if err == nil && input.NotifyOwner {
			q.tx.notify = true
			out.Events = nil
		}
		return err
	})
	return out, err
}

func (s *Sessions) acceptSubmission(q *queueChange, input *agentrun.SubmitInput) (agentrun.SubmitResult, error) {
	var out agentrun.SubmitResult
	if input == nil || len(input.RequestID) > 128 {
		return out, errs.ErrInvalidArgument
	}
	hash := sha256.Sum256(input.Item)
	fingerprint := hex.EncodeToString(hash[:])
	row, found, err := q.existing(input.RequestID, fingerprint)
	if err != nil {
		return out, err
	}
	if !found {
		row, out.Turn, err = s.createAccepted(q, input, fingerprint)
		if err != nil {
			return out, err
		}
	}
	out.Submission = submissionResource(&row)
	out.Events = q.tx.events
	out.Followup = q.followup
	content, err := q.content()
	out.Queue = content.Queue
	return out, err
}

func (s *Sessions) createAccepted(q *queueChange, input *agentrun.SubmitInput, fingerprint string) (db.AgentrunSubmission, *agentrun.Turn, error) {
	if err := q.checkAdmission(input); err != nil {
		return db.AgentrunSubmission{}, nil, err
	}
	row, err := s.insertQueued(q, input, fingerprint)
	if err != nil {
		return row, nil, err
	}
	if input.HoldReason != nil {
		if err := q.hold(input.HoldReason); err != nil {
			return row, nil, err
		}
	}
	turn, err := s.dispatchAccepted(q, &row, input)
	if err != nil {
		return row, nil, err
	}
	if turn.ID == "" {
		return row, nil, nil
	}
	return row, &turn, nil
}

func (s *Sessions) dispatchAccepted(q *queueChange, row *db.AgentrunSubmission, input *agentrun.SubmitInput) (agentrun.Turn, error) {
	if !q.dispatchImmediately(input) {
		return agentrun.Turn{}, nil
	}
	trigger := agentrun.TurnTriggerSubmit
	if len(input.Resumes) > 0 {
		trigger = agentrun.TurnTriggerResume
	}
	return s.dispatchQueued(q, row, trigger, input.Resumes)
}

func (q *queueChange) existing(requestID, fingerprint string) (db.AgentrunSubmission, bool, error) {
	if requestID == "" {
		return db.AgentrunSubmission{}, false, nil
	}
	row, err := q.tx.q.SubmissionForRequest(q.tx.ctx, db.SubmissionForRequestParams{SessionID: q.row.SessionID, ClientRequestID: stringValue(requestID)})
	if isMissing(err) {
		return row, false, nil
	}
	if err != nil {
		return row, false, fmt.Errorf("read submission receipt: %w", err)
	}
	if row.RequestFingerprint.String != fingerprint {
		return row, true, errs.ErrInvalidArgument
	}
	return row, true, nil
}

func (q *queueChange) checkAdmission(input *agentrun.SubmitInput) error {
	if len(input.Resumes) > 0 {
		if q.tx.row.ActiveTurnID.Valid {
			return agentrun.ErrBusy
		}
		if q.row.PriorityTarget.Valid {
			return agentrun.ErrQueueTransition
		}
		return nil
	}
	if !systemQueuedItem(string(input.Item)) && q.row.QueuedCount-q.row.HiddenCount >= agentrun.MaxQueued {
		return agentrun.ErrQueueFull
	}
	return nil
}

func (q *queueChange) dispatchImmediately(input *agentrun.SubmitInput) bool {
	return !input.Deferred && input.HoldReason == nil && (len(input.Resumes) > 0 || (q.row.Paused == 0 && !q.tx.row.ActiveTurnID.Valid && q.row.QueuedCount == 1))
}

func (s *Sessions) insertQueued(q *queueChange, input *agentrun.SubmitInput, fingerprint string) (db.AgentrunSubmission, error) {
	item, err := s.normalizeQueued(q.tx, input.Item)
	if err != nil {
		return db.AgentrunSubmission{}, err
	}
	id, err := s.id()
	if err != nil {
		return db.AgentrunSubmission{}, err
	}
	row := db.AgentrunSubmission{ID: id, SessionID: q.row.SessionID, Position: q.row.Revision + 1, Item: item, Status: agentrun.SubmissionQueued, Context: input.Context, CreatedAt: q.tx.now, ClientRequestID: stringValue(input.RequestID), RequestFingerprint: stringValue(fingerprint)}
	if err := q.tx.q.InsertSubmission(q.tx.ctx, db.InsertSubmissionParams{ID: row.ID, SessionID: row.SessionID, Position: row.Position, Item: row.Item, CreatedAt: row.CreatedAt, ClientRequestID: row.ClientRequestID, RequestFingerprint: row.RequestFingerprint, Context: row.Context}); err != nil {
		return row, fmt.Errorf("insert submission: %w", err)
	}
	if err := q.emit(&row); err != nil {
		return row, err
	}
	return row, q.changed()
}

type queuedInput struct {
	Text  string             `json:"text"`
	Files []agentrun.FileRef `json:"files"`
	Paths []agentrun.PathRef `json:"paths"`
	Kind  string             `json:"kind"`
}

func (s *Sessions) normalizeQueued(tx *change, raw json.RawMessage) (string, error) {
	var item queuedInput
	if len(raw) > 2*1024*1024 {
		return "", agentrun.ErrInvalid
	}
	if err := json.Unmarshal(raw, &item); err != nil {
		return "", fmt.Errorf("decode queued input: %w: %w", agentrun.ErrInvalid, err)
	}
	if len(item.Files) > 20 || (strings.TrimSpace(item.Text) == "" && len(item.Files) == 0 && len(item.Paths) == 0) {
		return "", agentrun.ErrInvalid
	}
	input := agentrun.SessionInput{Files: item.Files}
	if err := s.retainFiles(tx, &input); err != nil {
		return "", fmt.Errorf("verify queued files: %w: %w", agentrun.ErrInvalid, err)
	}
	if input.Files == nil {
		input.Files = []agentrun.FileRef{}
	}
	if item.Paths == nil {
		item.Paths = []agentrun.PathRef{}
	}
	var fields map[string]json.RawMessage
	if err := json.Unmarshal(raw, &fields); err != nil {
		return "", fmt.Errorf("decode queued fields: %w", err)
	}
	files, err := json.Marshal(input.Files)
	if err != nil {
		return "", fmt.Errorf("encode queued files: %w", err)
	}
	paths, err := json.Marshal(item.Paths)
	if err != nil {
		return "", fmt.Errorf("encode queued paths: %w", err)
	}
	fields["files"], fields["paths"] = files, paths
	return encodeQueuedFields(raw, fields)
}

func (q *queueChange) clearPause() {
	q.row.Paused = 0
	q.row.ErrorCode = sql.NullInt64{}
	q.row.ErrorMsg = sql.NullString{}
}

func (q *queueChange) clearPriority() {
	q.row.PriorityTarget = sql.NullString{}
	q.row.PriorityTurn = sql.NullString{}
	q.row.PriorityReady = 0
	q.row.PriorityResume = 0
}

func (q *queueChange) hold(reason *errs.Error) error {
	if q.row.Paused != 0 || (reason != nil && q.row.QueuedCount == 0) {
		return nil
	}
	q.row.Paused = 1
	if reason != nil {
		q.row.ErrorCode = intValue(int64(reason.Code()))
		q.row.ErrorMsg = stringValue(reason.Error())
	}
	return q.changed()
}

// HoldQueue pauses without revision checking, optionally only for a nonempty running queue.
func (s *Sessions) HoldQueue(ctx context.Context, id string, reason *errs.Error) (agentrun.QueueResult, error) {
	var out agentrun.QueueResult
	err := s.queueChange(ctx, id, func(q *queueChange) error {
		if err := q.hold(reason); err != nil {
			return err
		}
		content, err := q.content()
		out.Queue = content.Queue
		out.Events = q.tx.events
		return err
	})
	return out, err
}

// Retain input key order as well as unknown fields: persisted event snapshots embed this JSON verbatim.
func encodeQueuedFields(raw json.RawMessage, fields map[string]json.RawMessage) (string, error) {
	decoder := json.NewDecoder(bytes.NewReader(raw))
	if _, err := decoder.Token(); err != nil {
		return "", fmt.Errorf("read queued object: %w", err)
	}
	keys := []string{}
	seen := map[string]bool{}
	for decoder.More() {
		token, err := decoder.Token()
		if err != nil {
			return "", fmt.Errorf("read queued key: %w", err)
		}
		key, ok := token.(string)
		if !ok {
			return "", agentrun.ErrInvalid
		}
		var value json.RawMessage
		if err := decoder.Decode(&value); err != nil {
			return "", fmt.Errorf("read queued value: %w", err)
		}
		if !seen[key] {
			keys = append(keys, key)
			seen[key] = true
		}
	}
	for _, key := range []string{"files", "paths"} {
		if !seen[key] {
			keys = append(keys, key)
		}
	}
	var out bytes.Buffer
	out.WriteByte('{')
	for i, key := range keys {
		if i > 0 {
			out.WriteByte(',')
		}
		name, err := json.Marshal(key)
		if err != nil {
			return "", fmt.Errorf("encode queued key: %w", err)
		}
		out.Write(name)
		out.WriteByte(':')
		out.Write(fields[key])
	}
	out.WriteByte('}')
	return out.String(), nil
}
