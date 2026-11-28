// Package queue implements conversation submission queues, priority handoff, steering, interactions, and event folding.
package queue

import (
	"context"
	"encoding/json"
	"fmt"
	"path/filepath"
	"strings"
	"sync/atomic"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/conversation"
	"github.com/chovy-ai/batonai/shared/errs"
)

const (
	// MaxQueued is the upper bound on queued submissions per conversation.
	MaxQueued   = 100
	maxItemSize = 2 * 1024 * 1024
	maxFiles    = 20
)

// SubmissionRecord is the persisted submission row owned by this module.
type SubmissionRecord struct {
	ID                 string
	ConversationID     string
	Position           int64
	Item               string
	Status             string
	MessageID          string
	CreatedAt          int64
	ClientRequestID    string
	RequestFingerprint string
}

// StoredFile holds verified attachment metadata returned by the file store.
type StoredFile struct {
	ID       string
	Name     string
	MimeType string
	Size     int64
}

// RuntimeSendInput carries user or wake input for opening a provider turn.
type RuntimeSendInput struct {
	Text                string
	Files               []contract.FileRef
	Paths               []contract.PathRef
	SubmissionID        string
	Kind                string
	ResumesInteractions []string
	ResetSettings       contract.SettingsPatch
	Context             string
	ReferencePrefix     string
	PromptPrefix        string
	ObserveWorkspace    bool
	Launch              conversation.LaunchSpec
}

// RuntimeSendResult reports the created turn, message, initial events, and post-commit followup.
type RuntimeSendResult struct {
	Turn     contract.Turn
	Message  contract.Message
	Events   []contract.Event
	Followup conversation.Followup
}

// RuntimeSteerInput carries steering content for an active turn.
type RuntimeSteerInput struct {
	Text         string
	Files        []contract.FileRef
	Paths        []contract.PathRef
	PromptPrefix string
}

// RuntimeAnswerResult reports the committed interaction resolution events and any detached continuations.
type RuntimeAnswerResult struct {
	Events               []contract.Event
	Followup             conversation.Followup
	DetachedInteractions []contract.Interaction
}

// Repo persists submission queue items.
type Repo interface {
	QueuedSubmissions(ctx context.Context, conversationID string) ([]SubmissionRecord, error)
	InsertSubmission(ctx context.Context, row *SubmissionRecord) error
	SubmissionForRequest(ctx context.Context, conversationID, clientRequestID string) (SubmissionRecord, bool, error)
	GetSubmission(ctx context.Context, conversationID, id string) (SubmissionRecord, bool, error)
	SaveSubmission(ctx context.Context, id, status, messageID string) error
	SetQueuedPosition(ctx context.Context, conversationID, id string, position int64) error
	SaveQueuedItem(ctx context.Context, conversationID, id, item string) error
}

// Runtime adapts provider turn dispatch, steering, interruption, interaction answers, and recovery.
type Runtime interface {
	Get(ctx context.Context, sessionID string) (conversation.RuntimeSession, error)
	Send(ctx context.Context, sessionID string, in *RuntimeSendInput) (RuntimeSendResult, error)
	Steer(ctx context.Context, sessionID, turnID string, in *RuntimeSteerInput) (contract.Message, error)
	Interrupt(ctx context.Context, sessionID, turnID string, stopDelegations bool) (conversation.Followup, error)
	Answer(ctx context.Context, sessionID, interactionID string, status contract.InteractionStatus, jsonAnswer string) (RuntimeAnswerResult, error)
	ListRecoverable(ctx context.Context) ([]conversation.RuntimeSession, error)
	Recover(ctx context.Context, sessionID string) ([]contract.Event, error)
	SettleDelegations(ctx context.Context) error
}

// FileStore verifies and retains uploaded attachments referenced by submissions.
type FileStore interface {
	Get(ctx context.Context, fileID string) (StoredFile, error)
	Retain(ctx context.Context, fileID, conversationID string) error
}

// DelegationWaker bridges delegation completion events and wake prompt enrichment without import cycles.
type DelegationWaker interface {
	WakeFromPayload(u *conversation.ChangeUnit, payload json.RawMessage) error
	WakeContext(ctx context.Context, childConversationID string) (string, error)
}

// SubmissionQueue manages durable submissions, queue mutations, steering, interrupts, interactions, and event folding.
type SubmissionQueue struct {
	conv     *conversation.Manager
	convRepo conversation.Repo
	repo     Repo
	runtime  Runtime
	files    FileStore
	tx       conversation.Tx
	waker    DelegationWaker
	starting atomic.Bool
}

var (
	_ contract.QueueService    = (*SubmissionQueue)(nil)
	_ conversation.QueueReader = (*SubmissionQueue)(nil)
)

// New constructs a SubmissionQueue domain service.
func New(conv *conversation.Manager, convRepo conversation.Repo, repo Repo, runtime Runtime, files FileStore, tx conversation.Tx) *SubmissionQueue {
	return &SubmissionQueue{
		conv: conv, convRepo: convRepo, repo: repo, runtime: runtime, files: files, tx: tx,
	}
}

// SetDelegationWaker registers the delegation collaborator wired during module assembly.
func (q *SubmissionQueue) SetDelegationWaker(waker DelegationWaker) {
	q.waker = waker
}

// IsStarting reports whether startup recovery is currently in progress.
func (q *SubmissionQueue) IsStarting() bool { return q.starting.Load() }

// GetQueue reads the current queue and its queued submissions.
func (q *SubmissionQueue) GetQueue(ctx context.Context, id string) (contract.QueueContent, error) {
	var out contract.QueueContent
	err := q.tx.InReadTx(ctx, func(ctx context.Context) error {
		row, err := q.conv.ReadRecord(ctx, id)
		if err != nil {
			return fmt.Errorf("read conversation for queue: %w", err)
		}
		out, err = q.ReadQueueContent(ctx, &row)
		return err
	})
	if err != nil {
		return out, fmt.Errorf("read queue snapshot: %w", err)
	}
	return out, nil
}

// ReadQueueContent builds a QueueContent snapshot inside an existing transaction.
func (q *SubmissionQueue) ReadQueueContent(ctx context.Context, row *conversation.Record) (contract.QueueContent, error) {
	items, err := q.repo.QueuedSubmissions(ctx, row.ID)
	if err != nil {
		return contract.QueueContent{}, fmt.Errorf("read queued submissions: %w", err)
	}
	out := contract.QueueContent{Queue: contract.Queue{
		Revision: row.QueueRevision, Paused: row.QueuePaused,
		PrioritySubmissionID: row.QueuePriorityTarget,
		Reason:               conversation.ReasonFromRecord(row),
		SubmissionIDs:        make([]string, 0, len(items)),
	}}
	for i := range items {
		item := &items[i]
		out.Submissions = append(out.Submissions, submissionResource(item))
		out.Queue.SubmissionIDs = append(out.Queue.SubmissionIDs, item.ID)
	}
	return out, nil
}

// Submit durably accepts a message and schedules delivery if the queue can run.
func (q *SubmissionQueue) Submit(ctx context.Context, id string, input contract.SubmitInput) (contract.SubmitResult, error) {
	item, err := DecodeUserItem(input.Item)
	if err != nil {
		return contract.SubmitResult{}, err
	}
	receipt, err := conversation.NewReceipt(input.RequestID, &item)
	if err != nil {
		return contract.SubmitResult{}, fmt.Errorf("build submit receipt: %w", err)
	}
	var out contract.SubmitResult
	err = q.conv.Change(ctx, id, func(u *conversation.ChangeUnit) error {
		row, turn, err := q.AcceptSubmission(u, &item, receipt)
		if err != nil {
			return err
		}
		out.Submission = submissionResource(&row)
		out.Turn = turn
		content, err := q.ReadQueueContent(u.Ctx, &u.Row)
		out.Queue = content.Queue
		return err
	})
	if err != nil {
		return out, fmt.Errorf("submit conversation item: %w", err)
	}
	return out, nil
}

// Steer sends input to the running turn. The session observer publishes the accepted message.
func (q *SubmissionQueue) Steer(ctx context.Context, id, text string) (contract.Message, error) {
	item, err := DecodeUserItem(text)
	if err != nil {
		return contract.Message{}, err
	}
	row, err := q.conv.ReadRecord(ctx, id)
	if err != nil {
		return contract.Message{}, fmt.Errorf("read conversation for steer: %w", err)
	}
	session, err := q.runtime.Get(ctx, row.SessionID)
	if err != nil {
		return contract.Message{}, fmt.Errorf("read session for steer: %w", err)
	}
	prefix, err := q.conv.ReferencePrefix(ctx, item.References)
	if err != nil {
		return contract.Message{}, fmt.Errorf("build steer reference prefix: %w", err)
	}
	message, err := q.runtime.Steer(ctx, row.SessionID, session.ActiveTurnID, &RuntimeSteerInput{
		Text: item.Text, Files: item.Files, Paths: item.Paths, PromptPrefix: prefix,
	})
	if err != nil {
		return contract.Message{}, fmt.Errorf("steer conversation turn: %w", err)
	}
	return message, nil
}

// InterruptTurn holds the waiting queue and records the interrupt in the same transaction.
func (q *SubmissionQueue) InterruptTurn(ctx context.Context, id, turnID string) error {
	var deliver conversation.Followup
	err := q.conv.Change(ctx, id, func(u *conversation.ChangeUnit) error {
		if u.Row.QueuePriorityTarget != "" {
			return contract.ErrQueueTransition
		}
		var err error
		deliver, err = q.runtime.Interrupt(u.Ctx, u.Row.SessionID, turnID, true) // user stop also stops running delegations (9.3.27)
		if err != nil {
			return fmt.Errorf("request session interrupt: %w", err)
		}
		return q.holdQueue(u)
	})
	if err != nil {
		return fmt.Errorf("interrupt conversation turn: %w", err)
	}
	return deliver(ctx)
}

// AnswerInteraction adds the user's answer to the conversation and delivers it after commit.
func (q *SubmissionQueue) AnswerInteraction(ctx context.Context, id, interactionID string, status contract.InteractionStatus, jsonAnswer string) error {
	var followup conversation.Followup
	err := q.conv.Change(ctx, id, func(u *conversation.ChangeUnit) error {
		result, err := q.runtime.Answer(u.Ctx, u.Row.SessionID, interactionID, status, jsonAnswer)
		if err != nil {
			return fmt.Errorf("record session answer: %w", err)
		}
		u.Events = append(u.Events, result.Events...)
		u.Summary = true
		followup = result.Followup
		if len(result.DetachedInteractions) != 0 {
			return q.continueDetached(u, result.DetachedInteractions)
		}
		return nil
	})
	if err != nil {
		return fmt.Errorf("answer conversation interaction: %w", err)
	}
	if followup == nil {
		return nil
	}
	return followup(ctx)
}

// UpdateQueue applies a revision-checked action to the waiting submissions.
func (q *SubmissionQueue) UpdateQueue(ctx context.Context, id string, action *contract.QueueAction) (contract.Queue, error) {
	if action.Type == contract.QueueSendNow {
		return q.sendQueuedNow(ctx, id, action)
	}
	var out contract.Queue
	err := q.conv.Change(ctx, id, func(u *conversation.ChangeUnit) error {
		if err := CheckQueueRevision(u, action.Revision); err != nil {
			return err
		}
		if err := q.applyQueueAction(u, action); err != nil {
			return err
		}
		result, err := q.ReadQueueContent(u.Ctx, &u.Row)
		out = result.Queue
		return err
	})
	if err != nil {
		return out, fmt.Errorf("update conversation queue: %w", err)
	}
	return out, nil
}

// --- Subdomain collaboration methods used by biz/branch and biz/delegation ---

// AcceptSubmission enqueues a submission and starts its turn immediately if the queue can run.
func (q *SubmissionQueue) AcceptSubmission(u *conversation.ChangeUnit, item *contract.SubmitItem, receipt conversation.Receipt) (SubmissionRecord, *contract.Turn, error) {
	if receipt.Valid() {
		row, found, err := q.existingSubmission(u, receipt)
		if err != nil {
			return row, nil, err
		}
		if found {
			return row, nil, nil
		}
	}
	if u.Row.Archived {
		return SubmissionRecord{}, nil, contract.ErrArchived
	}
	if u.Row.QueueCount >= MaxQueued {
		return SubmissionRecord{}, nil, contract.ErrQueueFull
	}
	if err := q.retainFiles(u, item); err != nil {
		return SubmissionRecord{}, nil, err
	}
	row, err := q.EnqueueSubmission(u, item, receipt)
	if err != nil {
		return SubmissionRecord{}, nil, err
	}
	ready, err := q.canSend(u)
	if err != nil || !ready || u.Row.QueueCount != 1 {
		return row, nil, err
	}
	turn, err := q.openTurn(u, &row, item, nil)
	return row, &turn, err
}

// EnqueueSubmission persists a queued submission and emits queue/submission update events.
func (q *SubmissionQueue) EnqueueSubmission(u *conversation.ChangeUnit, item *contract.SubmitItem, receipt conversation.Receipt) (SubmissionRecord, error) {
	id, err := q.conv.NewID()
	if err != nil {
		return SubmissionRecord{}, fmt.Errorf("assign submission ID: %w", err)
	}
	text, err := conversation.EncodeJSON(item)
	if err != nil {
		return SubmissionRecord{}, fmt.Errorf("encode queued submission: %w", err)
	}
	row := SubmissionRecord{
		ID: id, ConversationID: u.Row.ID, Position: u.Row.QueueRevision + 1,
		Item: text, Status: contract.SubmissionQueued, CreatedAt: u.Now,
		ClientRequestID: receipt.ID, RequestFingerprint: receipt.Fingerprint,
	}
	if err := q.repo.InsertSubmission(u.Ctx, &row); err != nil {
		return SubmissionRecord{}, fmt.Errorf("insert queued submission: %w", err)
	}
	if err := emitSubmission(u, &row); err != nil {
		return SubmissionRecord{}, err
	}
	return row, q.queueChanged(u)
}

// PauseQueue pauses a non-empty, unpaused queue with a structured failure reason.
func (q *SubmissionQueue) PauseQueue(u *conversation.ChangeUnit, reason *errs.Error) error {
	if u.Row.QueueCount == 0 || u.Row.QueuePaused {
		return nil
	}
	u.Row.QueuePaused = true
	code, msg := conversation.FormatPauseError(reason)
	u.Row.QueueErrorCode, u.Row.HasQueueError, u.Row.QueueErrorMsg = code, true, msg
	return q.queueChanged(u)
}

// CheckQueueRevision verifies the expected queue revision and ensures no priority handoff is active.
func CheckQueueRevision(u *conversation.ChangeUnit, revision int64) error {
	if u.Row.QueueRevision != revision {
		return contract.ErrQueueRevisionMismatch
	}
	if u.Row.QueuePriorityTarget != "" {
		return contract.ErrQueueTransition
	}
	return nil
}

// QueuedSubmission loads one queued submission or returns ErrSubmissionNotQueued.
func (q *SubmissionQueue) QueuedSubmission(u *conversation.ChangeUnit, id string) (SubmissionRecord, error) {
	row, found, err := q.repo.GetSubmission(u.Ctx, u.Row.ID, id)
	if err != nil {
		return row, fmt.Errorf("read queued submission: %w", err)
	}
	if !found || row.Status != contract.SubmissionQueued {
		return row, contract.ErrSubmissionNotQueued
	}
	return row, nil
}

// RemoveQueued marks a queued submission removed and clears error-pause if the queue becomes empty.
func (q *SubmissionQueue) RemoveQueued(u *conversation.ChangeUnit, id string) error {
	row, err := q.QueuedSubmission(u, id)
	if err != nil {
		return err
	}
	row.Status = contract.SubmissionRemoved
	if err := q.saveSubmission(u, &row); err != nil {
		return err
	}
	if u.Row.QueueCount == 1 && u.Row.HasQueueError {
		u.ClearQueuePause()
	}
	return q.queueChanged(u)
}

// DecodeUserItem decodes input from a client, which cannot submit wake messages.
func DecodeUserItem(text string) (contract.SubmitItem, error) {
	item, err := decodeItem(text)
	if err == nil && (item.Kind != "" || item.ChildConversationID != "") {
		return item, contract.ErrInvalidItem // only the daemon submits wake messages
	}
	return item, err
}

func decodeItem(text string) (contract.SubmitItem, error) {
	var item contract.SubmitItem
	if len(text) > maxItemSize {
		return item, fmt.Errorf("submission exceeds %d bytes: %w", maxItemSize, contract.ErrInvalidItem)
	}
	if err := json.Unmarshal([]byte(text), &item); err != nil {
		return item, fmt.Errorf("decode submission content: %w: %w", contract.ErrInvalidItem, err)
	}
	if len(item.Files) > maxFiles || (strings.TrimSpace(item.Text) == "" && len(item.Files) == 0 && len(item.Paths) == 0) {
		return item, contract.ErrInvalidItem
	}
	ids := make(map[string]bool, len(item.Files))
	for _, file := range item.Files {
		if file.ID == "" || ids[file.ID] {
			return item, contract.ErrInvalidItem
		}
		ids[file.ID] = true
	}
	for _, path := range item.Paths {
		if !filepath.IsAbs(path.Path) || (path.Kind != "file" && path.Kind != "directory") {
			return item, contract.ErrInvalidItem
		}
	}
	if err := conversation.ValidateReferences(&item); err != nil {
		return item, fmt.Errorf("validate submission references: %w", err)
	}
	if _, err := itemPatch(&item); err != nil {
		return item, err
	}
	if item.Files == nil {
		item.Files = []contract.FileRef{}
	}
	if item.Paths == nil {
		item.Paths = []contract.PathRef{}
	}
	return item, nil
}

func itemPatch(item *contract.SubmitItem) (contract.SettingsPatch, error) {
	var patch contract.SettingsPatch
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
			return patch, fmt.Errorf("decode submission setting: %w: %w", contract.ErrInvalidItem, err)
		}
		*field.value = new(value)
	}
	if _, err := conversation.MergeSettings(contract.Settings{PermissionMode: contract.PermissionModeDefault}, patch); err != nil {
		return patch, fmt.Errorf("validate submission settings: %w", err)
	}
	return patch, nil
}

func (q *SubmissionQueue) existingSubmission(u *conversation.ChangeUnit, receipt conversation.Receipt) (SubmissionRecord, bool, error) {
	row, found, err := q.repo.SubmissionForRequest(u.Ctx, u.Row.ID, receipt.ID)
	if err != nil {
		return row, false, fmt.Errorf("read submission receipt: %w", err)
	}
	if !found {
		return row, false, nil
	}
	if err := receipt.Verify(row.RequestFingerprint); err != nil {
		return row, true, fmt.Errorf("verify submission receipt: %w", err)
	}
	return row, true, nil
}

func (q *SubmissionQueue) retainFiles(u *conversation.ChangeUnit, item *contract.SubmitItem) error {
	for i := range item.Files {
		ref := &item.Files[i]
		file, err := q.files.Get(u.Ctx, ref.ID)
		if err != nil {
			return fmt.Errorf("verify submission file: %w", err)
		}
		if err := q.files.Retain(u.Ctx, file.ID, u.Row.ID); err != nil {
			return fmt.Errorf("retain submission file: %w", err)
		}
		if ref.Name == "" {
			ref.Name = file.Name
		}
		ref.MimeType, ref.Size = file.MimeType, file.Size
	}
	return nil
}

func (q *SubmissionQueue) openTurn(u *conversation.ChangeUnit, submission *SubmissionRecord, item *contract.SubmitItem, resumes []string) (contract.Turn, error) {
	patch, err := itemPatch(item)
	if err != nil {
		return contract.Turn{}, err
	}
	if err := u.UpdateSettings(patch); err != nil {
		return contract.Turn{}, fmt.Errorf("update turn settings: %w", err)
	}
	reference, err := conversation.SideReferencePrefix(&u.Row)
	if err != nil {
		return contract.Turn{}, fmt.Errorf("build side reference prefix: %w", err)
	}
	contextPrefix, err := q.conv.ReferencePrefix(u.Ctx, item.References)
	if err != nil {
		return contract.Turn{}, fmt.Errorf("build conversation reference prefix: %w", err)
	}
	session, err := q.runtime.Get(u.Ctx, u.Row.SessionID)
	if err != nil {
		return contract.Turn{}, fmt.Errorf("read session for launch: %w", err)
	}
	var wake string
	if item.Kind == contract.KindDelegation && q.waker != nil {
		if wake, err = q.waker.WakeContext(u.Ctx, item.ChildConversationID); err != nil {
			return contract.Turn{}, fmt.Errorf("read delegation result: %w", err)
		}
	}
	result, err := q.runtime.Send(u.Ctx, u.Row.SessionID, &RuntimeSendInput{
		Text: item.Text, Files: item.Files, Paths: item.Paths, SubmissionID: submission.ID, Kind: item.Kind,
		ResumesInteractions: resumes, ResetSettings: patch, Context: wake,
		ReferencePrefix: reference, PromptPrefix: contextPrefix, ObserveWorkspace: true,
		Launch: conversation.LaunchFor(&u.Row, &session),
	})
	if err != nil {
		return contract.Turn{}, fmt.Errorf("open session turn: %w", err)
	}
	return q.finishOpenTurn(u, submission, item, &result)
}

func (q *SubmissionQueue) finishOpenTurn(u *conversation.ChangeUnit, submission *SubmissionRecord, item *contract.SubmitItem, result *RuntimeSendResult) (contract.Turn, error) {
	u.Events = append(u.Events, result.Events...)
	u.Row.LastMessagePreview, u.Summary = conversation.Preview(result.Message.Text, 160), true
	u.Row.LastTurnSentAt, u.Row.HasLastTurnSentAt = result.Message.CreatedAt.UnixMilli(), true
	submission.Status, submission.MessageID = contract.SubmissionAttached, result.Message.ID
	if err := q.saveSubmission(u, submission); err != nil {
		return contract.Turn{}, err
	}
	if err := q.queueChanged(u); err != nil {
		return contract.Turn{}, err
	}
	if result.Turn.Index == 1 && u.Row.Title == "" && u.Row.TitleState == "" {
		title := conversation.Preview(item.Text, 60)
		if title != "" {
			u.Row.Title, u.Row.TitleState = title, conversation.TitleInitial
			if err := u.Event(contract.EventConversationUpdated, contract.ConversationPatch{Title: &title}); err != nil {
				return contract.Turn{}, fmt.Errorf("append initial title event: %w", err)
			}
		}
	}
	u.Dispatch = result.Followup
	return result.Turn, nil
}

func (q *SubmissionQueue) saveSubmission(u *conversation.ChangeUnit, row *SubmissionRecord) error {
	if err := q.repo.SaveSubmission(u.Ctx, row.ID, row.Status, row.MessageID); err != nil {
		return fmt.Errorf("save submission: %w", err)
	}
	return emitSubmission(u, row)
}

func emitSubmission(u *conversation.ChangeUnit, row *SubmissionRecord) error {
	if err := u.Event(contract.EventSubmissionUpdated, submissionResource(row)); err != nil {
		return fmt.Errorf("append submission event: %w", err)
	}
	return nil
}

func (q *SubmissionQueue) queueChanged(u *conversation.ChangeUnit) error {
	u.Row.QueueRevision++
	content, err := q.ReadQueueContent(u.Ctx, &u.Row)
	if err != nil {
		return err
	}
	count := int64(len(content.Queue.SubmissionIDs))
	u.Summary = u.Summary || u.Row.QueueCount != count
	u.Row.QueueCount = count
	if err := u.Event(contract.EventQueueUpdated, content.Queue); err != nil {
		return fmt.Errorf("append queue event: %w", err)
	}
	return nil
}

func (q *SubmissionQueue) canSend(u *conversation.ChangeUnit) (bool, error) {
	if u.Row.QueuePaused || u.Row.HasQueueError || u.Row.Archived {
		return false, nil
	}
	session, err := q.runtime.Get(u.Ctx, u.Row.SessionID)
	if err != nil {
		return false, fmt.Errorf("check session activity: %w", err)
	}
	return session.ActiveTurnID == "", nil
}

func (q *SubmissionQueue) sendNext(u *conversation.ChangeUnit) error {
	if u.Row.QueueCount == 0 {
		return nil
	}
	ready, err := q.canSend(u)
	if err != nil || !ready {
		return err
	}
	rows, err := q.repo.QueuedSubmissions(u.Ctx, u.Row.ID)
	if err != nil {
		return fmt.Errorf("read next queued submission: %w", err)
	}
	if len(rows) == 0 {
		return nil
	}
	return q.dispatchQueued(u, &rows[0])
}

func (q *SubmissionQueue) applyQueueAction(u *conversation.ChangeUnit, action *contract.QueueAction) error {
	switch action.Type {
	case contract.QueuePause:
		return q.holdQueue(u)
	case contract.QueueResume:
		u.ClearQueuePause()
		if err := q.queueChanged(u); err != nil {
			return err
		}
		return q.sendNext(u)
	case contract.QueueRemove:
		return q.RemoveQueued(u, action.SubmissionID)
	case contract.QueueReplace:
		return q.replaceQueued(u, action.SubmissionID, action.Item)
	case contract.QueueReorder:
		return q.reorderQueue(u, action.SubmissionIDs)
	default:
		return errs.ErrInvalidArgument
	}
}

func (q *SubmissionQueue) holdQueue(u *conversation.ChangeUnit) error {
	if u.Row.QueuePaused {
		return nil
	}
	u.Row.QueuePaused = true
	return q.queueChanged(u)
}

func (q *SubmissionQueue) reorderQueue(u *conversation.ChangeUnit, ids []string) error {
	if int64(len(ids)) != u.Row.QueueCount {
		return contract.ErrQueueRevisionMismatch
	}
	rows, err := q.repo.QueuedSubmissions(u.Ctx, u.Row.ID)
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
			return contract.ErrQueueRevisionMismatch
		}
		delete(positions, id)
		sameOrder = sameOrder && index == i
	}
	if sameOrder {
		return nil
	}
	for i, id := range ids {
		if err := q.repo.SetQueuedPosition(u.Ctx, u.Row.ID, id, int64(i)); err != nil {
			return fmt.Errorf("save queued position: %w", err)
		}
	}
	return q.queueChanged(u)
}

func (q *SubmissionQueue) continueDetached(u *conversation.ChangeUnit, interactions []contract.Interaction) error {
	if u.Row.QueuePriorityTarget != "" {
		return contract.ErrQueueTransition
	}
	var text strings.Builder
	ids := make([]string, 0, len(interactions))
	for i := range interactions {
		interaction := &interactions[i]
		ids = append(ids, interaction.ID)
		switch interaction.Kind {
		case contract.InteractionApproval:
			fmt.Fprintf(&text, "The interrupted action was %s. The user chose %s: %s. If approved, retry the action.\n",
				interaction.Request, interaction.Status, interaction.Answer)
		case contract.InteractionQuestion:
			fmt.Fprintf(&text, "The interrupted questions were %s. The user's response was %s.\n",
				interaction.Request, interaction.Answer)
		}
	}
	item := contract.SubmitItem{Text: text.String(), Files: []contract.FileRef{}, Paths: []contract.PathRef{}}
	submission, err := q.EnqueueSubmission(u, &item, conversation.Receipt{})
	if err != nil {
		return err
	}
	_, err = q.openTurn(u, &submission, &item, ids)
	return err
}

func submissionResource(row *SubmissionRecord) contract.Submission {
	return contract.Submission{
		ID: row.ID, Status: row.Status, MessageID: row.MessageID,
		Item: json.RawMessage(row.Item), CreatedAt: conversation.Instant(row.CreatedAt), RequestID: row.ClientRequestID,
	}
}
