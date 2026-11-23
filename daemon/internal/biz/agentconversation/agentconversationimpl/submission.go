package agentconversationimpl

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"path/filepath"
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
func (s *Service) Submit(ctx context.Context, id string, input biz.SubmitInput) (biz.SubmitResult, error) {
	item, err := decodeUserItem(input.Item)
	if err != nil {
		return biz.SubmitResult{}, err
	}
	receipt, err := newRequestReceipt(input.RequestID, &item)
	if err != nil {
		return biz.SubmitResult{}, err
	}
	var out biz.SubmitResult
	err = s.change(ctx, id, func(tx *change) error {
		row, turn, err := s.acceptSubmission(tx, &item, receipt)
		if err != nil {
			return err
		}
		out.Submission = submissionResource(&row)
		out.Turn = turn
		queue, err := queueContent(tx.ctx, tx.q, &tx.row)
		out.Queue = queue.Queue
		return err
	})
	return out, err
}

func (s *Service) acceptSubmission(tx *change, item *biz.SubmitItem, receipt requestReceipt) (db.Submission, *biz.Turn, error) {
	if receipt.id.Valid {
		row, err := tx.existingSubmission(receipt)
		if !errors.Is(err, sql.ErrNoRows) {
			return row, nil, err
		}
	}
	if tx.row.Archived != 0 {
		return db.Submission{}, nil, biz.ErrArchived
	}
	if tx.row.QueueCount >= maxQueued {
		return db.Submission{}, nil, biz.ErrQueueFull
	}
	if err := s.retainFiles(tx, item); err != nil {
		return db.Submission{}, nil, err
	}
	row, err := s.enqueueSubmission(tx, item, receipt)
	if err != nil {
		return db.Submission{}, nil, err
	}
	ready, err := tx.canSend()
	if err != nil || !ready || tx.row.QueueCount != 1 {
		return row, nil, err
	}
	turn, err := s.openTurn(tx, &row, item, nil)
	return row, &turn, err
}

func (tx *change) existingSubmission(receipt requestReceipt) (db.Submission, error) {
	row, err := tx.q.SubmissionForRequest(tx.ctx, db.SubmissionForRequestParams{
		ConversationID: tx.row.ID, ClientRequestID: receipt.id,
	})
	if err != nil {
		return row, fmt.Errorf("read submission receipt: %w", err)
	}
	return row, receipt.verify(row.RequestFingerprint)
}

// decodeUserItem decodes input from a client, which cannot submit wake messages.
func decodeUserItem(text string) (biz.SubmitItem, error) {
	item, err := decodeItem(text)
	if err == nil && (item.Kind != "" || item.ChildConversationID != "") {
		return item, biz.ErrInvalidItem // only the daemon submits wake messages
	}
	return item, err
}

// decodeItem decodes stored submission content, including the daemon's wake messages.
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
	if err := validateReferences(&item); err != nil {
		return item, err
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
		return patch, fmt.Errorf("validate submission settings: %w", err)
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

func (s *Service) enqueueSubmission(tx *change, item *biz.SubmitItem, receipt requestReceipt) (db.Submission, error) {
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
		ClientRequestID: receipt.id,
	}
	if err := tx.q.InsertSubmission(tx.ctx, db.InsertSubmissionParams{
		ID: row.ID, ConversationID: row.ConversationID, Position: row.Position, Item: row.Item, CreatedAt: tx.now,
		ClientRequestID: receipt.id, RequestFingerprint: receipt.fingerprint,
	}); err != nil {
		return db.Submission{}, fmt.Errorf("insert queued submission: %w", err)
	}
	if err := tx.submission(&row); err != nil {
		return db.Submission{}, err
	}
	return row, tx.queueChanged()
}

func (s *Service) openTurn(tx *change, submission *db.Submission, item *biz.SubmitItem, resumes []string) (biz.Turn, error) {
	patch, err := itemPatch(item)
	if err != nil {
		return biz.Turn{}, err
	}
	if err := tx.updateSettings(patch); err != nil {
		return biz.Turn{}, err
	}
	reference, err := sideReferencePrefix(&tx.row)
	if err != nil {
		return biz.Turn{}, err
	}
	contextPrefix, err := s.conversationReferencePrefix(tx.ctx, item.References)
	if err != nil {
		return biz.Turn{}, err
	}
	session, err := s.agents.Get(tx.ctx, tx.row.SessionID)
	if err != nil {
		return biz.Turn{}, fmt.Errorf("read session for launch: %w", err)
	}
	var wake string
	if item.Kind == biz.KindDelegation {
		if wake, err = s.wakeContext(tx.ctx, item); err != nil {
			return biz.Turn{}, fmt.Errorf("read delegation result: %w", err)
		}
	}
	result, err := s.agents.Send(tx.ctx, tx.row.SessionID, &agentrun.SessionInput{
		Text: item.Text, Files: item.Files, Paths: item.Paths, SubmissionID: submission.ID, Kind: item.Kind,
		ResumesInteractions: resumes, ResetSettings: patch, Context: wake,
		ReferencePrefix: reference, PromptPrefix: contextPrefix, ObserveWorkspace: true,
		Launch: s.delegationLaunch(&tx.row, &session),
	})
	if err != nil {
		return biz.Turn{}, fmt.Errorf("open session turn: %w", err)
	}
	tx.events = append(tx.events, result.Events...)
	tx.row.LastMessagePreview, tx.summary = preview(result.Message.Text, 160), true
	tx.row.LastTurnSentAt = intValue(result.Message.CreatedAt.UnixMilli())
	submission.Status, submission.MessageID = biz.SubmissionAttached, stringValue(result.Message.ID)
	if err := tx.saveSubmission(submission); err != nil {
		return biz.Turn{}, err
	}
	if err := tx.queueChanged(); err != nil {
		return biz.Turn{}, err
	}
	if result.Turn.Index == 1 && tx.row.Title == "" && tx.row.TitleState == "" {
		title := preview(item.Text, 60)
		if title != "" {
			tx.row.Title, tx.row.TitleState = title, titleInitial
			if err := tx.event(biz.EventConversationUpdated, biz.ConversationPatch{Title: &title}); err != nil {
				return biz.Turn{}, err
			}
		}
	}
	tx.dispatch = result.Followup
	return result.Turn, nil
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
	return tx.event(biz.EventSubmissionUpdated, submissionResource(row))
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
	return tx.event(biz.EventQueueUpdated, content.Queue)
}

func (tx *change) canSend() (bool, error) {
	if tx.row.QueuePaused != 0 || tx.row.QueueErrorCode.Valid || tx.row.Archived != 0 {
		return false, nil
	}
	session, err := tx.agents.Get(tx.ctx, tx.row.SessionID)
	if err != nil {
		return false, fmt.Errorf("check session activity: %w", err)
	}
	return session.ActiveTurnID == "", nil
}

func (s *Service) sendNext(tx *change) error {
	if tx.row.QueueCount == 0 {
		return nil
	}
	ready, err := tx.canSend()
	if err != nil || !ready {
		return err
	}
	rows, err := tx.q.QueuedSubmissions(tx.ctx, tx.row.ID)
	if err != nil {
		return fmt.Errorf("read next queued submission: %w", err)
	}
	return s.dispatchQueued(tx, &rows[0])
}

// UpdateQueue applies a revision-checked action to the waiting submissions.
func (s *Service) UpdateQueue(ctx context.Context, id string, action *biz.QueueAction) (biz.Queue, error) {
	if action.Type == biz.QueueSendNow {
		return s.sendQueuedNow(ctx, id, action)
	}
	var queue biz.Queue
	err := s.change(ctx, id, func(tx *change) error {
		if err := tx.checkQueueRevision(action.Revision); err != nil {
			return err
		}
		if err := s.applyQueueAction(tx, action); err != nil {
			return err
		}
		result, err := queueContent(tx.ctx, tx.q, &tx.row)
		queue = result.Queue
		return err
	})
	return queue, err
}

func (tx *change) checkQueueRevision(revision int64) error {
	if tx.row.QueueRevision != revision {
		return biz.ErrQueueRevisionMismatch
	}
	if tx.row.QueuePriorityTarget.Valid {
		return biz.ErrQueueTransition
	}
	return nil
}

func (s *Service) applyQueueAction(tx *change, action *biz.QueueAction) error {
	switch action.Type {
	case biz.QueuePause:
		return tx.holdQueue()
	case biz.QueueResume:
		tx.clearQueuePause()
		if err := tx.queueChanged(); err != nil {
			return err
		}
		return s.sendNext(tx)
	case biz.QueueRemove:
		return tx.removeQueued(action.SubmissionID)
	case biz.QueueReorder:
		return tx.reorderQueue(action.SubmissionIDs)
	default:
		return errs.ErrInvalidArgument
	}
}

func (tx *change) holdQueue() error {
	if tx.row.QueuePaused != 0 {
		return nil
	}
	tx.row.QueuePaused = 1
	return tx.queueChanged()
}

func (tx *change) reorderQueue(ids []string) error {
	if int64(len(ids)) != tx.row.QueueCount {
		return biz.ErrQueueRevisionMismatch
	}
	rows, err := tx.q.QueuedSubmissions(tx.ctx, tx.row.ID)
	if err != nil {
		return fmt.Errorf("load submissions for reorder: %w", err)
	}
	positions := make(map[string]int, len(rows))
	for i := range rows {
		positions[rows[i].ID] = i
	}
	sameOrder := true
	for i, id := range ids {
		index, found := positions[id]
		if !found {
			return biz.ErrQueueRevisionMismatch
		}
		delete(positions, id)
		sameOrder = sameOrder && index == i
	}
	if sameOrder {
		return nil
	}
	for i, id := range ids {
		if err := tx.q.SetQueuedPosition(tx.ctx, db.SetQueuedPositionParams{
			Position: int64(i), ConversationID: tx.row.ID, ID: id,
		}); err != nil {
			return fmt.Errorf("save queued position: %w", err)
		}
	}
	return tx.queueChanged()
}

func (tx *change) removeQueued(id string) error {
	row, err := tx.queuedSubmission(id)
	if err != nil {
		return err
	}
	row.Status = biz.SubmissionRemoved
	if err := tx.saveSubmission(&row); err != nil {
		return err
	}
	if tx.row.QueueCount == 1 && tx.row.QueueErrorCode.Valid {
		tx.clearQueuePause()
	}
	return tx.queueChanged()
}

func (tx *change) queuedSubmission(id string) (db.Submission, error) {
	row, err := tx.q.GetSubmission(tx.ctx, db.GetSubmissionParams{ConversationID: tx.row.ID, ID: id})
	if errors.Is(err, sql.ErrNoRows) || (err == nil && row.Status != biz.SubmissionQueued) {
		return row, biz.ErrSubmissionNotQueued
	}
	if err != nil {
		return row, fmt.Errorf("read queued submission: %w", err)
	}
	return row, nil
}

func (tx *change) clearQueuePause() {
	tx.row.QueuePaused, tx.row.QueueErrorCode, tx.row.QueueErrorMsg = 0, sql.NullInt64{}, sql.NullString{}
}

func (tx *change) pauseQueue(reason *errs.Error) error {
	if tx.row.QueueCount == 0 || tx.row.QueuePaused != 0 {
		return nil
	}
	tx.row.QueuePaused = 1
	tx.row.QueueErrorCode, tx.row.QueueErrorMsg = intValue(int64(reason.Code())), stringValue(reason.Error())
	return tx.queueChanged()
}
