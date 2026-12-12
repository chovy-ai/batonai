// Package queue validates conversation commands, prepares turns, and projects runtime events.
package queue

import (
	"context"
	"encoding/json"
	"fmt"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/conversation"
	"github.com/chovy-ai/batonai/shared/errs"
)

const (
	maxItemSize = 2 * 1024 * 1024
	maxFiles    = 20
)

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
	ResumeText           string
}

// Runtime adapts provider turn dispatch, steering, interruption, interaction answers, and recovery.
type Runtime interface {
	Get(ctx context.Context, sessionID string) (conversation.RuntimeSession, error)
	ListTurns(ctx context.Context, sessionID string, before int64, limit int32) (contract.TurnPage, error)
	Submit(context.Context, string, *contract.RuntimeSubmitInput) (contract.RuntimeSubmitResult, error)
	GetQueue(context.Context, string) (contract.QueueContent, error)
	UpdateQueue(context.Context, string, *contract.QueueAction) (contract.QueueResult, error)
	HoldQueue(context.Context, string, *errs.Error) (contract.QueueResult, error)
	SubmissionForRequest(context.Context, string, string) (contract.Submission, bool, error)
	QueueStates(context.Context, []string) (map[string]contract.QueueState, error)
	Steer(ctx context.Context, sessionID, turnID string, in *RuntimeSteerInput) (contract.Message, error)
	Interrupt(ctx context.Context, sessionID, turnID string) (conversation.Followup, error)
	Answer(ctx context.Context, sessionID, interactionID string, status contract.InteractionStatus, jsonAnswer string) (RuntimeAnswerResult, error)
	ListRecoverable(ctx context.Context) ([]conversation.RuntimeSession, error)
	Recover(ctx context.Context, sessionID string) ([]contract.Event, error)
}

// MemoryTurn holds prepared memory instructions, reminder, and writable dirs for one turn.
type MemoryTurn struct {
	Attached     bool
	Instructions string
	Reminder     string
	WritableDirs []string
	Commit       func(context.Context)
}

// MemoryContext prepares memory stores for generic workers (repository) and assistants (user) (§5.2).
type MemoryContext interface {
	PrepareWorkerTurn(ctx context.Context, sessionID, cwd string, first bool) MemoryTurn
	PrepareAssistantTurn(ctx context.Context, sessionID, cwd string, first bool) MemoryTurn
	DeleteSession(ctx context.Context, sessionID string)
}

// SubmissionQueue manages durable submissions, queue mutations, steering, interrupts, interactions, and event folding.
type SubmissionQueue struct {
	conv    *conversation.Manager
	runtime Runtime
	tx      conversation.Tx
	memory  MemoryContext
}

var (
	_ contract.QueueService    = (*SubmissionQueue)(nil)
	_ conversation.QueueReader = (*SubmissionQueue)(nil)
)

// New constructs a SubmissionQueue domain service.
func New(conv *conversation.Manager, runtime Runtime, tx conversation.Tx) *SubmissionQueue {
	return &SubmissionQueue{conv: conv, runtime: runtime, tx: tx}
}

// SetMemory installs optional memory turn preparation for worker and assistant conversations.
func (q *SubmissionQueue) SetMemory(memory MemoryContext) {
	q.memory = memory
}

// GetQueue reads the current queue and its queued submissions.
func (q *SubmissionQueue) GetQueue(ctx context.Context, id string) (contract.QueueContent, error) {
	var out contract.QueueContent
	err := q.tx.InReadTx(ctx, func(ctx context.Context) error {
		row, err := q.conv.ReadRecord(ctx, id)
		if err != nil {
			return fmt.Errorf("read conversation for queue: %w", err)
		}
		out, err = q.ReadQueueContent(ctx, &row)
		if err != nil {
			return fmt.Errorf("read conversation queue content: %w", err)
		}
		return nil
	})
	if err != nil {
		return out, fmt.Errorf("read queue snapshot: %w", err)
	}
	return out, nil
}

// ReadQueueContent builds a QueueContent snapshot inside an existing transaction.
func (q *SubmissionQueue) ReadQueueContent(ctx context.Context, row *conversation.Record) (contract.QueueContent, error) {
	out, err := q.runtime.GetQueue(ctx, row.SessionID)
	if err != nil {
		return out, fmt.Errorf("read runtime queue: %w", err)
	}
	return out, nil
}

// Submit durably accepts a message and schedules delivery if the queue can run.
func (q *SubmissionQueue) Submit(ctx context.Context, id string, input contract.SubmitInput) (contract.SubmitResult, error) {
	var out contract.SubmitResult
	err := q.conv.Change(ctx, id, func(u *conversation.ChangeUnit) error {
		// Canonicalize the typed input consistently with the original request fingerprint.
		item, err := DecodeUserItem(input.Item)
		if err != nil {
			return fmt.Errorf("apply conversation queue command: %w", err)
		}
		raw, err := json.Marshal(item)
		if err != nil {
			return fmt.Errorf("encode submitted item: %w", err)
		}
		_, found, err := q.runtime.SubmissionForRequest(u.Ctx, u.Row.SessionID, input.RequestID)
		if err != nil {
			return fmt.Errorf("apply conversation queue command: %w", err)
		}
		if !found && u.Row.Archived {
			return contract.ErrArchived
		}
		result, err := q.runtime.Submit(u.Ctx, u.Row.SessionID, &contract.RuntimeSubmitInput{Item: raw, RequestID: input.RequestID})
		if err != nil {
			return fmt.Errorf("apply conversation queue command: %w", err)
		}
		out = contract.SubmitResult{Submission: result.Submission, Queue: result.Queue, Turn: result.Turn}
		u.Dispatch = conversation.Followup(result.Followup)
		return q.ApplyEvents(u, result.Events)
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
	delivered := make(chan error, 1)
	err := q.conv.Change(ctx, id, func(u *conversation.ChangeUnit) error {
		states, err := q.runtime.QueueStates(u.Ctx, []string{u.Row.SessionID})
		if err != nil {
			return fmt.Errorf("apply conversation queue command: %w", err)
		}
		if states[u.Row.SessionID].PrioritySubmissionID != "" {
			return contract.ErrQueueTransition
		}
		deliver, err = q.runtime.Interrupt(u.Ctx, u.Row.SessionID, turnID)
		if err != nil {
			return fmt.Errorf("request session interrupt: %w", err)
		}
		result, err := q.runtime.HoldQueue(u.Ctx, u.Row.SessionID, nil)
		if err != nil {
			return fmt.Errorf("apply conversation queue command: %w", err)
		}
		u.Dispatch = func(post context.Context) error {
			err := deliver(post)
			delivered <- err
			return err
		}
		return q.ApplyEvents(u, result.Events)
	})
	if err != nil {
		return fmt.Errorf("interrupt conversation turn: %w", err)
	}
	select {
	case err := <-delivered:
		return err
	default:
		return nil
	}
}

// AnswerInteraction adds the user's answer to the conversation and delivers it after commit.
func (q *SubmissionQueue) AnswerInteraction(ctx context.Context, id, interactionID string, status contract.InteractionStatus, jsonAnswer string) error {
	delivered := make(chan error, 1)
	err := q.conv.Change(ctx, id, func(u *conversation.ChangeUnit) error {
		result, err := q.runtime.Answer(u.Ctx, u.Row.SessionID, interactionID, status, jsonAnswer)
		if err != nil {
			return fmt.Errorf("record session answer: %w", err)
		}
		u.Events = append(u.Events, result.Events...)
		u.Summary = true
		if result.Followup != nil {
			u.Dispatch = func(post context.Context) error {
				err := result.Followup(post)
				delivered <- err
				return err
			}
		}
		if len(result.DetachedInteractions) != 0 {
			return q.continueDetached(u, &result)
		}
		return nil
	})
	if err != nil {
		return fmt.Errorf("answer conversation interaction: %w", err)
	}
	// Top-level transactions have delivered before Change returns. Nested callers
	// defer delivery to their outer commit, where Commit logs any later failure.
	select {
	case err := <-delivered:
		return err
	default:
		return nil
	}
}

// UpdateQueue applies a revision-checked action to the waiting submissions.
func (q *SubmissionQueue) UpdateQueue(ctx context.Context, id string, action *contract.QueueAction) (contract.Queue, error) {
	var out contract.Queue
	var followup conversation.Followup
	err := q.conv.Change(ctx, id, func(u *conversation.ChangeUnit) error {
		copyAction, err := prepareQueueAction(&u.Row, action)
		if err != nil {
			return err
		}
		result, err := q.runtime.UpdateQueue(u.Ctx, u.Row.SessionID, &copyAction)
		if err != nil {
			return fmt.Errorf("apply conversation queue command: %w", err)
		}
		out = result.Queue
		if action.Type == contract.QueueSendNow {
			followup = conversation.Followup(result.Followup)
		} else {
			u.Dispatch = conversation.Followup(result.Followup)
		}
		return q.ApplyEvents(u, result.Events)
	})
	if err != nil {
		return out, fmt.Errorf("update conversation queue: %w", err)
	}
	if followup != nil {
		if err := followup(ctx); err != nil {
			return out, fmt.Errorf("deliver queue action: %w", err)
		}
		content, err := q.GetQueue(ctx, id)
		return content.Queue, err
	}
	return out, nil
}

func (q *SubmissionQueue) continueDetached(u *conversation.ChangeUnit, result *RuntimeAnswerResult) error {
	ids := make([]string, 0, len(result.DetachedInteractions))
	for i := range result.DetachedInteractions {
		ids = append(ids, result.DetachedInteractions[i].ID)
	}
	raw, err := json.Marshal(contract.SubmitItem{Text: result.ResumeText, Files: []contract.FileRef{}, Paths: []contract.PathRef{}})
	if err != nil {
		return fmt.Errorf("encode detached continuation: %w", err)
	}
	accepted, err := q.runtime.Submit(u.Ctx, u.Row.SessionID, &contract.RuntimeSubmitInput{Item: raw, Resumes: ids})
	if err != nil {
		return fmt.Errorf("apply conversation queue command: %w", err)
	}
	u.Dispatch = conversation.Followup(accepted.Followup)
	return q.ApplyEvents(u, accepted.Events)
}

func prepareQueueAction(row *conversation.Record, action *contract.QueueAction) (contract.QueueAction, error) {
	out := *action
	if row.Archived && (action.Type == contract.QueueReplace || action.Type == contract.QueueSendNow) {
		return out, contract.ErrArchived
	}
	if action.Type != contract.QueueReplace {
		return out, nil
	}
	item, err := DecodeUserItem(action.Item)
	if err != nil {
		return out, err
	}
	raw, err := json.Marshal(item)
	if err != nil {
		return out, fmt.Errorf("encode replacement: %w", err)
	}
	out.Item = string(raw)
	return out, nil
}
