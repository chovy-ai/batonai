package agentconversationimpl

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"path/filepath"
	"slices"
	"strings"

	biz "github.com/chovy-ai/batonai/daemon/internal/biz/agentconversation"
	"github.com/chovy-ai/batonai/daemon/internal/platform/agentrun"
	db "github.com/chovy-ai/batonai/daemon/internal/platform/store/agentconversation"
	"github.com/chovy-ai/batonai/shared/errs"
)

const (
	maxQueued   = 100
	maxItemSize = 2 * 1024 * 1024
	maxFiles    = 20
)

// Submit durably accepts a message and schedules delivery if the queue can run.
func (s *Service) Submit(ctx context.Context, id, jsonItem string) (biz.SubmitResult, error) {
	item, err := decodeItem(jsonItem)
	if err != nil {
		return biz.SubmitResult{}, err
	}
	var out biz.SubmitResult
	err = s.change(ctx, id, func(tx *change) error {
		if tx.row.Archived != 0 {
			return biz.ErrArchived
		}
		if tx.row.QueueCount >= maxQueued {
			return biz.ErrQueueFull
		}
		if err := s.retainFiles(tx, &item); err != nil {
			return err
		}
		row, err := s.enqueueSubmission(tx, &item)
		if err != nil {
			return err
		}
		if tx.row.QueueCount == 1 && canSend(&tx.row) {
			turn, err := s.openTurn(tx, &row, &item)
			if err != nil {
				return err
			}
			out.Turn = new(turnResource(&turn))
		}
		out.Submission = submissionResource(&row)
		queue, err := queueContent(tx.ctx, tx.q, &tx.row)
		out.Queue = queue.Queue
		return err
	})
	return out, err
}

func decodeItem(text string) (biz.SubmitItem, error) {
	var item biz.SubmitItem
	if len(text) > maxItemSize {
		return item, fmt.Errorf("submission exceeds %d bytes: %w", maxItemSize, biz.ErrInvalidItem)
	}
	if err := json.Unmarshal([]byte(text), &item); err != nil {
		return item, fmt.Errorf("decode submission content: %w: %w", biz.ErrInvalidItem, err)
	}
	if len(item.Files) > maxFiles || (strings.TrimSpace(item.Text) == "" && len(item.Files) == 0 && len(item.Paths) == 0) {
		return item, biz.ErrInvalidItem
	}
	ids := make(map[string]bool, len(item.Files))
	for _, file := range item.Files {
		if file.ID == "" || ids[file.ID] {
			return item, biz.ErrInvalidItem
		}
		ids[file.ID] = true
	}
	for _, path := range item.Paths {
		if !filepath.IsAbs(path.Path) || (path.Kind != "file" && path.Kind != "directory") {
			return item, biz.ErrInvalidItem
		}
	}
	if _, err := itemPatch(&item); err != nil {
		return item, err
	}
	if item.Files == nil {
		item.Files = []biz.FileRef{}
	}
	if item.Paths == nil {
		item.Paths = []biz.PathRef{}
	}
	return item, nil
}

func itemPatch(item *biz.SubmitItem) (biz.SettingsPatch, error) {
	var patch biz.SettingsPatch
	for _, field := range []struct {
		raw   json.RawMessage
		value **string
	}{
		{item.Model, &patch.Model},
		{item.ReasoningEffort, &patch.ReasoningEffort},
		{item.ServiceTier, &patch.ServiceTier},
		{item.PermissionMode, &patch.PermissionMode},
	} {
		if field.raw == nil {
			continue
		}
		var value string
		if err := json.Unmarshal(field.raw, &value); err != nil {
			return patch, fmt.Errorf("decode submission setting: %w: %w", biz.ErrInvalidItem, err)
		}
		*field.value = new(value)
	}
	if _, err := mergeSettings(biz.Settings{PermissionMode: agentrun.PermissionModeDefault}, patch); err != nil {
		return patch, err
	}
	return patch, nil
}

func (s *Service) retainFiles(tx *change, item *biz.SubmitItem) error {
	for i := range item.Files {
		ref := &item.Files[i]
		file, err := s.files.Get(tx.ctx, ref.ID)
		if err != nil {
			return fmt.Errorf("verify submission file: %w", err)
		}
		if err := s.files.Retain(tx.ctx, file.ID, owner(tx.row.ID)); err != nil {
			return fmt.Errorf("retain submission file: %w", err)
		}
		if ref.Name == "" {
			ref.Name = file.Name
		}
		ref.MimeType, ref.Size = file.MimeType, file.Size
	}
	return nil
}

func (s *Service) enqueueSubmission(tx *change, item *biz.SubmitItem) (db.Submission, error) {
	id, err := s.id()
	if err != nil {
		return db.Submission{}, err
	}
	text, err := encode(item)
	if err != nil {
		return db.Submission{}, err
	}
	row := db.Submission{
		ID: id, ConversationID: tx.row.ID, Position: tx.row.QueueRevision + 1,
		Item: text, Status: biz.SubmissionQueued, CreatedAt: tx.now,
	}
	if err := tx.q.InsertSubmission(tx.ctx, db.InsertSubmissionParams{
		ID: row.ID, ConversationID: row.ConversationID, Position: row.Position, Item: row.Item, CreatedAt: tx.now,
	}); err != nil {
		return db.Submission{}, fmt.Errorf("insert queued submission: %w", err)
	}
	if err := tx.submission(&row); err != nil {
		return db.Submission{}, err
	}
	return row, tx.queueChanged()
}

func (s *Service) openTurn(tx *change, submission *db.Submission, item *biz.SubmitItem) (db.Turn, error) {
	patch, err := itemPatch(item)
	if err != nil {
		return db.Turn{}, err
	}
	if err := tx.updateSettings(patch); err != nil {
		return db.Turn{}, err
	}
	turn, err := s.startTurn(tx)
	if err != nil {
		return db.Turn{}, err
	}
	message, err := s.saveMessage(tx, &turn, biz.RoleUser, submission.ID, item, false)
	if err != nil {
		return db.Turn{}, err
	}
	if err := tx.event(&turn, "", string(agentrun.EventTurnStarted), false, turnResource(&turn)); err != nil {
		return db.Turn{}, err
	}
	if err := tx.cancelPending("", true); err != nil {
		return db.Turn{}, err
	}
	submission.Status, submission.MessageID = biz.SubmissionAttached, stringValue(message.ID)
	if err := tx.saveSubmission(submission); err != nil {
		return db.Turn{}, err
	}
	if err := tx.queueChanged(); err != nil {
		return db.Turn{}, err
	}
	if turn.Seq == 1 && tx.row.Title == "" {
		title := preview(item.Text, 60)
		if title != "" {
			tx.row.Title = title
			if err := tx.event(nil, "", biz.EventConversationUpdated, true, biz.ConversationPatch{Title: &title}); err != nil {
				return db.Turn{}, err
			}
		}
	}
	tx.send = &sendJob{turnID: turn.ID, item: *item, reset: patch}
	return turn, nil
}

func (s *Service) startTurn(tx *change) (db.Turn, error) {
	id, err := s.id()
	if err != nil {
		return db.Turn{}, err
	}
	index, err := tx.q.NextTurnIndex(tx.ctx, tx.row.ID)
	if err != nil {
		return db.Turn{}, fmt.Errorf("allocate turn index: %w", err)
	}
	turn := db.Turn{ID: id, ConversationID: tx.row.ID, Seq: index, Status: string(agentrun.TurnRunning), StartedAt: tx.now}
	if err := tx.q.InsertTurn(tx.ctx, db.InsertTurnParams{ID: id, ConversationID: tx.row.ID, Seq: index, StartedAt: tx.now}); err != nil {
		return db.Turn{}, fmt.Errorf("insert turn: %w", err)
	}
	tx.row.ActiveTurnID, tx.summary = stringValue(id), true
	return turn, nil
}

func (s *Service) saveMessage(tx *change, turn *db.Turn, role, submissionID string, item *biz.SubmitItem, steer bool) (biz.Message, error) {
	id, err := s.id()
	if err != nil {
		return biz.Message{}, err
	}
	paths := slices.Concat([]biz.PathRef{}, item.Paths)
	files := slices.Concat([]biz.FileRef{}, item.Files)
	if paths == nil {
		paths = []biz.PathRef{}
	}
	if files == nil {
		files = []biz.FileRef{}
	}
	jsonPaths, err := encode(paths)
	if err != nil {
		return biz.Message{}, err
	}
	if err := tx.q.InsertMessage(tx.ctx, db.InsertMessageParams{
		ID: id, ConversationID: tx.row.ID, TurnID: turn.ID,
		Role: role, Text: item.Text, Paths: jsonPaths, Steered: flag(steer), CreatedAt: tx.now,
	}); err != nil {
		return biz.Message{}, fmt.Errorf("insert conversation message: %w", err)
	}
	for index, file := range files {
		if err := tx.q.InsertMessageFile(tx.ctx, db.InsertMessageFileParams{
			MessageID: id, FileID: file.ID, Name: file.Name,
			MimeType: file.MimeType, Size: file.Size, Position: int64(index),
		}); err != nil {
			return biz.Message{}, fmt.Errorf("record message file: %w", err)
		}
	}
	message := biz.Message{
		ID: id, TurnID: turn.ID, Role: role, SubmissionID: submissionID, Text: item.Text,
		Files: files, Paths: paths, Steered: steer, CreatedAt: instant(tx.now),
	}
	tx.row.LastMessagePreview, tx.summary = preview(item.Text, 160), true
	return message, tx.event(turn, "", biz.EventMessageCreated, true, message)
}

func preview(text string, maxLength int) string {
	text = strings.Join(strings.Fields(text), " ")
	for index := range text {
		if maxLength == 0 {
			return text[:index]
		}
		maxLength--
	}
	return text
}

func (tx *change) submission(row *db.Submission) error {
	return tx.event(nil, "", biz.EventSubmissionUpdated, true, submissionResource(row))
}

func (tx *change) saveSubmission(row *db.Submission) error {
	if err := tx.q.SaveSubmission(tx.ctx, db.SaveSubmissionParams{ID: row.ID, Status: row.Status, MessageID: row.MessageID}); err != nil {
		return fmt.Errorf("save submission: %w", err)
	}
	return tx.submission(row)
}

func (tx *change) queueChanged() error {
	tx.row.QueueRevision++
	content, err := queueContent(tx.ctx, tx.q, &tx.row)
	if err != nil {
		return err
	}
	count := int64(len(content.Queue.SubmissionIDs))
	tx.summary = tx.summary || tx.row.QueueCount != count
	tx.row.QueueCount = count
	return tx.event(nil, "", biz.EventQueueUpdated, true, content.Queue)
}

func canSend(row *db.Conversation) bool {
	return !row.ActiveTurnID.Valid && row.QueuePaused == 0 && !row.QueueErrorCode.Valid && row.Archived == 0
}

func (s *Service) sendNext(tx *change) error {
	if tx.row.QueueCount == 0 || !canSend(&tx.row) {
		return nil
	}
	rows, err := tx.q.QueuedSubmissions(tx.ctx, tx.row.ID)
	if err != nil {
		return fmt.Errorf("read next queued submission: %w", err)
	}
	next := rows[0]
	item, err := decodeItem(next.Item)
	if err != nil {
		return err
	}
	_, err = s.openTurn(tx, &next, &item)
	return err
}

// UpdateQueue applies a revision-checked restore or removal.
func (s *Service) UpdateQueue(ctx context.Context, id string, action biz.QueueAction) (biz.Queue, error) {
	var queue biz.Queue
	err := s.change(ctx, id, func(tx *change) error {
		if tx.row.QueueRevision != action.Revision {
			return biz.ErrQueueRevisionMismatch
		}
		switch action.Type {
		case biz.QueueResume:
			tx.clearQueuePause()
			if err := tx.queueChanged(); err != nil {
				return err
			}
			if err := s.sendNext(tx); err != nil {
				return err
			}
		case biz.QueueRemove:
			if err := tx.removeQueued(action.SubmissionID); err != nil {
				return err
			}
		default:
			return errs.ErrInvalidArgument
		}
		result, err := queueContent(tx.ctx, tx.q, &tx.row)
		queue = result.Queue
		return err
	})
	return queue, err
}

func (tx *change) removeQueued(id string) error {
	row, err := tx.q.GetSubmission(tx.ctx, db.GetSubmissionParams{ConversationID: tx.row.ID, ID: id})
	if errors.Is(err, sql.ErrNoRows) || (err == nil && row.Status != biz.SubmissionQueued) {
		return biz.ErrSubmissionNotQueued
	}
	if err != nil {
		return fmt.Errorf("read queued submission: %w", err)
	}
	row.Status = biz.SubmissionRemoved
	if err := tx.saveSubmission(&row); err != nil {
		return err
	}
	if tx.row.QueueCount == 1 {
		tx.clearQueuePause()
	}
	return tx.queueChanged()
}

func (tx *change) clearQueuePause() {
	tx.row.QueuePaused, tx.row.QueueErrorCode, tx.row.QueueErrorMsg = 0, sql.NullInt64{}, sql.NullString{}
}

func (tx *change) pauseQueue(reason *errs.Error) error {
	if tx.row.QueueCount == 0 {
		return nil
	}
	tx.row.QueuePaused = 1
	tx.row.QueueErrorCode, tx.row.QueueErrorMsg = intValue(int64(reason.Code())), stringValue(reason.Error())
	return tx.queueChanged()
}
