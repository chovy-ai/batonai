package agentrunimpl

import (
	"context"
	"encoding/json"
	"fmt"
	"slices"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	db "github.com/chovy-ai/batonai/daemon/internal/infra/agentrun/agentrunimpl/persistence"
	"github.com/chovy-ai/batonai/daemon/internal/infra/store"
)

func (s *Sessions) startTurn(tx *change) (db.Turn, error) {
	id, err := s.id()
	if err != nil {
		return db.Turn{}, err
	}
	index, err := tx.q.NextTurnIndex(tx.ctx, tx.row.ID)
	if err != nil {
		return db.Turn{}, fmt.Errorf("allocate turn index: %w", err)
	}
	turn := db.Turn{ID: id, SessionID: tx.row.ID, Seq: index, Status: string(agentrun.TurnRunning), StartedAt: tx.now}
	if err := tx.q.InsertTurn(tx.ctx, db.InsertTurnParams{ID: id, SessionID: tx.row.ID, Seq: index, StartedAt: tx.now}); err != nil {
		return db.Turn{}, fmt.Errorf("insert turn: %w", err)
	}
	tx.row.ActiveTurnID = stringValue(id)
	return turn, nil
}

func (s *Sessions) saveMessage(tx *change, turn *db.Turn, role, submissionID string, item *agentrun.SessionInput, steer bool) (agentrun.Message, error) {
	id, err := s.id()
	if err != nil {
		return agentrun.Message{}, err
	}
	paths := item.Paths
	files := item.Files
	if paths == nil {
		paths = []agentrun.PathRef{}
	}
	if files == nil {
		files = []agentrun.FileRef{}
	}
	jsonPaths, err := encode(paths)
	if err != nil {
		return agentrun.Message{}, err
	}
	if err := tx.q.InsertMessage(tx.ctx, db.InsertMessageParams{
		ID: id, SessionID: tx.row.ID, TurnID: turn.ID,
		Role: role, Text: item.Text, Paths: jsonPaths, Steered: flag(steer), SubmissionID: submissionID, Kind: item.Kind, CreatedAt: tx.now,
	}); err != nil {
		return agentrun.Message{}, fmt.Errorf("insert session message: %w", err)
	}
	for index, file := range files {
		if err := tx.q.InsertMessageFile(tx.ctx, db.InsertMessageFileParams{
			MessageID: id, FileID: file.ID, Name: file.Name,
			MimeType: file.MimeType, Size: file.Size, Position: int64(index),
		}); err != nil {
			return agentrun.Message{}, fmt.Errorf("record message file: %w", err)
		}
	}
	message := agentrun.Message{
		ID: id, TurnID: turn.ID, Role: role, SubmissionID: submissionID, Kind: item.Kind, Text: item.Text,
		Files: files, Paths: paths, Steered: steer, CreatedAt: instant(tx.now),
	}
	return message, tx.event(turn, "", agentrun.EventMessageCreated, true, message)
}

// Send records a turn and returns the action that schedules its dispatch.
func (s *Sessions) Send(ctx context.Context, id string, request *agentrun.SessionInput) (agentrun.SendResult, error) {
	input := *request
	if request.Launch != nil {
		launch, err := snapshotLaunch(request.Launch)
		if err != nil {
			return agentrun.SendResult{}, err
		}
		input.Launch = launch
	}
	var out agentrun.SendResult
	err := s.change(ctx, id, false, func(tx *change) error {
		running, err := tx.q.CountOtherRunningSessions(tx.ctx, id)
		if err != nil {
			return fmt.Errorf("count running sessions before direct send: %w", err)
		}
		if running >= int64(s.maxRunningTurns) {
			return agentrun.ErrTurnLimit
		}
		out, err = s.sendInChange(tx, &input)
		tx.capture = &out.Session
		return err
	})
	if err != nil {
		return agentrun.SendResult{}, err
	}
	return out, nil
}

func (s *Sessions) sendInChange(tx *change, input *agentrun.SessionInput) (agentrun.SendResult, error) {
	if tx.row.ActiveTurnID.Valid {
		return agentrun.SendResult{}, agentrun.ErrBusy
	}
	if err := s.ValidateLaunch(agentrun.Provider(tx.row.Provider), input.Launch); err != nil {
		return agentrun.SendResult{}, err
	}
	if err := s.retainFiles(tx, input); err != nil {
		return agentrun.SendResult{}, err
	}
	turn, message, err := s.startRequestedTurn(tx, input)
	if err != nil {
		return agentrun.SendResult{}, err
	}
	if err := tx.cancelPending("", true); err != nil {
		return agentrun.SendResult{}, err
	}
	if err := tx.linkResumedInteractions(turn.ID, input.ResumesInteractions); err != nil {
		return agentrun.SendResult{}, err
	}
	out := agentrun.SendResult{Turn: turnResource(&turn), Message: message, Events: tx.events, Session: sessionResource(&tx.row)}
	copied := *input
	if copied.Launch != nil {
		copied.Launch, err = snapshotLaunch(copied.Launch)
		if err != nil {
			return agentrun.SendResult{}, err
		}
	}
	if copied.ReferencePrefix != "" && !out.Session.HasNativeState {
		copied.Text = copied.ReferencePrefix + copied.Text
	}
	copied.ReferencePrefix = ""
	job := &sendJob{turnID: turn.ID, item: copied, reset: copied.ResetSettings}
	id := tx.row.ID
	out.Followup = func(ctx context.Context) error {
		if store.InWriteTx(ctx) {
			return fmt.Errorf("enqueue session send: %w", store.ErrInWriteTx)
		}
		s.enqueueSend(ctx, id, job)
		return nil
	}
	return out, nil
}

func (s *Sessions) startRequestedTurn(tx *change, input *agentrun.SessionInput) (db.Turn, agentrun.Message, error) {
	turn, err := s.startTurn(tx)
	if err != nil {
		return db.Turn{}, agentrun.Message{}, err
	}
	var message agentrun.Message
	if !input.Compact {
		message, err = s.saveMessage(tx, &turn, agentrun.RoleUser, input.SubmissionID, input, false)
		if err != nil {
			return db.Turn{}, message, err
		}
	}
	if err := tx.event(&turn, "", string(agentrun.EventTurnStarted), false, turnResource(&turn)); err != nil {
		return db.Turn{}, agentrun.Message{}, err
	}
	return turn, message, nil
}

func (s *Sessions) retainFiles(tx *change, input *agentrun.SessionInput) error {
	if len(input.Files) == 0 {
		return nil
	}
	input.Files = slices.Clone(input.Files)
	for i := range input.Files {
		ref := &input.Files[i]
		file, err := s.files.Get(tx.ctx, ref.ID)
		if err != nil {
			return fmt.Errorf("verify session file: %w", err)
		}
		if err := s.files.Retain(tx.ctx, file.ID, sessionOwner(tx.row.ID)); err != nil {
			return fmt.Errorf("retain session file: %w", err)
		}
		if ref.Name == "" {
			ref.Name = file.Name
		}
		ref.MimeType, ref.Size = file.MimeType, file.Size
	}
	return nil
}

// Snapshot the configuration before returning a post-commit job to the caller.
func snapshotLaunch(launch *agentrun.Launch) (*agentrun.Launch, error) {
	data, err := json.Marshal(launch)
	if err != nil {
		return nil, fmt.Errorf("snapshot launch: %w", err)
	}
	var out agentrun.Launch
	if err := json.Unmarshal(data, &out); err != nil {
		return nil, fmt.Errorf("decode launch snapshot: %w", err)
	}
	return &out, nil
}
