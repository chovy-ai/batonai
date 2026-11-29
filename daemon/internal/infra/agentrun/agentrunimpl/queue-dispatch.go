package agentrunimpl

import (
	"encoding/json"
	"fmt"
	"strings"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	db "github.com/chovy-ai/batonai/daemon/internal/infra/agentrun/agentrunimpl/persistence"
)

func (s *Sessions) dispatchQueued(q *queueChange, row *db.AgentrunSubmission, trigger agentrun.TurnTrigger, resumes []string) (agentrun.Turn, error) {
	admitted, err := s.admitQueued(q, row.ID, trigger, len(resumes) > 0)
	if err != nil || !admitted {
		return agentrun.Turn{}, err
	}

	session := sessionResource(&q.tx.row)
	prep, err := s.preparer(q.tx.row.OwnerKind).PrepareTurn(q.tx.ctx, &session, &agentrun.TurnRequest{Submission: submissionResource(row), Trigger: trigger})
	if err != nil {
		return agentrun.Turn{}, fmt.Errorf("prepare queued turn: %w", err)
	}
	if prep.Hold {
		return holdPreparedQueue(q, trigger)
	}
	if trigger == agentrun.TurnTriggerPriority && q.row.PriorityTarget.Valid {
		resume := q.row.PriorityResume != 0
		q.clearPriority()
		if resume {
			q.clearPause()
		}
	}
	prefs, valid := session.Settings.WithPatch(prep.Settings)
	if !valid {
		return agentrun.Turn{}, agentrun.ErrInvalidPermission
	}
	q.tx.row.Model, q.tx.row.ReasoningEffort = stringValue(prefs.Model), stringValue(prefs.ReasoningEffort)
	q.tx.row.ServiceTier, q.tx.row.PermissionMode = stringValue(prefs.ServiceTier), string(prefs.PermissionMode)
	for _, event := range prep.Events {
		if err := q.tx.event(nil, "", event.Type, true, event.Payload); err != nil {
			return agentrun.Turn{}, err
		}
	}
	var item queuedInput
	if err := json.Unmarshal([]byte(row.Item), &item); err != nil {
		return agentrun.Turn{}, fmt.Errorf("decode dispatched input: %w", err)
	}
	result, err := s.sendInChange(q.tx, &agentrun.SessionInput{Queued: true, Text: item.Text, Files: item.Files, Paths: item.Paths, Kind: item.Kind, SubmissionID: row.ID, ResumesInteractions: resumes, ResetSettings: prep.Settings, Launch: prep.Launch, Context: strings.TrimSpace(prep.Context + "\n\n" + row.Context), ReferencePrefix: prep.ReferencePrefix, PromptPrefix: prep.PromptPrefix, ObserveWorkspace: prep.ObserveWorkspace})
	if err != nil {
		return agentrun.Turn{}, err
	}
	row.Status, row.MessageID = agentrun.SubmissionAttached, stringValue(result.Message.ID)
	if err := q.saveSubmission(row); err != nil {
		return agentrun.Turn{}, err
	}
	if err := q.changed(); err != nil {
		return agentrun.Turn{}, err
	}
	q.followup = result.Followup
	return result.Turn, nil
}

func (s *Sessions) dispatchNext(q *queueChange) error {
	if q.row.QueuedCount == 0 || q.row.Paused != 0 || q.tx.row.ActiveTurnID.Valid {
		return nil
	}
	rows, err := q.tx.q.QueuedSubmissions(q.tx.ctx, q.row.SessionID)
	if err != nil {
		return fmt.Errorf("read next queued submission: %w", err)
	}
	if len(rows) == 0 {
		return nil
	}
	_, err = s.dispatchQueued(q, &rows[0], agentrun.TurnTriggerNext, nil)
	return err
}

func (s *Sessions) afterQueueTurn(tx *change, turn *db.Turn) error {
	if s.preparer(tx.row.OwnerKind) == nil {
		return nil
	}
	q, err := s.readQueue(tx)
	if err != nil {
		return err
	}
	if err := s.advanceQueue(q, turn); err != nil {
		return err
	}
	tx.followup = q.followup
	return nil
}

func (s *Sessions) advanceQueue(q *queueChange, turn *db.Turn) error {
	if q.row.PriorityTarget.Valid {
		if q.row.PriorityTurn.String != turn.ID || q.row.PriorityReady == 0 {
			return nil
		}
		row, err := q.queued(q.row.PriorityTarget.String)
		if err != nil {
			return err
		}
		_, err = s.dispatchQueued(q, &row, agentrun.TurnTriggerPriority, nil)
		return err
	}
	if turn.Status == string(agentrun.TurnCompleted) {
		return s.dispatchNext(q)
	}
	return q.hold(agentrun.ErrQueuePaused)
}

func (s *Sessions) recoverQueue(tx *change) error {
	if s.preparer(tx.row.OwnerKind) == nil {
		return nil
	}
	q, err := s.readQueue(tx)
	if err != nil {
		return err
	}
	changed := q.row.PriorityTarget.Valid
	if changed {
		q.clearPriority()
		q.clearPause()
	}
	if q.row.QueuedCount > 0 {
		q.row.Paused = 1
		q.row.ErrorCode = intValue(int64(agentrun.ErrDaemonRestarted.Code()))
		q.row.ErrorMsg = stringValue(agentrun.ErrDaemonRestarted.Error())
		changed = true
	}
	if changed {
		return q.changed()
	}
	return nil
}

// A failed priority preparation cannot keep a completed turn's handoff reserved forever.
func (s *Sessions) recoverQueueCallback(tx *change) error {
	if s.preparer(tx.row.OwnerKind) == nil {
		return nil
	}
	q, err := s.readQueue(tx)
	if err != nil {
		return err
	}
	if !q.row.PriorityTarget.Valid {
		return nil
	}
	q.clearPriority()
	q.clearPause()
	return q.hold(agentrun.ErrQueuePaused)
}

func holdPreparedQueue(q *queueChange, trigger agentrun.TurnTrigger) (agentrun.Turn, error) {
	if trigger == agentrun.TurnTriggerResume {
		return agentrun.Turn{}, agentrun.ErrInvalid
	}
	if trigger == agentrun.TurnTriggerPriority && q.row.PriorityTarget.Valid {
		q.clearPriority()
		return agentrun.Turn{}, q.changed()
	}
	return agentrun.Turn{}, nil
}
