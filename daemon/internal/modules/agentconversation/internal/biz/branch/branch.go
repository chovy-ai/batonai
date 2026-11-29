// Package branch implements conversation forking, independent side conversations, and context compaction.
package branch

import (
	"context"
	"encoding/json"
	"fmt"
	"sync"
	"unicode/utf8"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/conversation"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/queue"
	"github.com/chovy-ai/batonai/daemon/internal/shared/clock"
	"github.com/chovy-ai/batonai/shared/errs"
)

// ForkResult carries the forked runtime session metadata produced inside the Fork transaction callback.
type ForkResult struct {
	Session      conversation.RuntimeSession
	SourceTurnID string
	LastPrompt   string
}

// CompactionRepo persists idempotency receipts for conversation compaction turns.
type CompactionRepo interface {
	FindCompaction(ctx context.Context, conversationID, clientRequestID string) (string, bool, error)
	RecordCompaction(ctx context.Context, conversationID, clientRequestID, turnID string) error
}

// Runtime adapts provider fork and compaction turn dispatch.
type Runtime interface {
	Submit(context.Context, string, *contract.RuntimeSubmitInput) (contract.RuntimeSubmitResult, error)
	TakeQueued(context.Context, string, string, int64) (contract.TakeResult, error)
	QueueStates(context.Context, []string) (map[string]contract.QueueState, error)
	Get(ctx context.Context, sessionID string) (conversation.RuntimeSession, error)
	ReferenceMessages(ctx context.Context, sessionID, turnID string) (contract.ReferenceHistory, error)
	Fork(ctx context.Context, conversationID, sourceSessionID, throughTurnID string, save func(context.Context, *ForkResult) error) error
	Compact(ctx context.Context, sessionID string, launch conversation.LaunchSpec) (queue.RuntimeSendResult, error)
}

// Manager coordinates native forks, side conversations, and context compaction.
type Manager struct {
	conv     *conversation.Manager
	convRepo conversation.Repo
	queue    *queue.SubmissionQueue
	repo     CompactionRepo
	runtime  Runtime
	tx       conversation.Tx
	clock    clock.Clock
	forks    sync.Map
}

var _ contract.BranchService = (*Manager)(nil)

// New constructs a branch Manager.
func New(conv *conversation.Manager, convRepo conversation.Repo, q *queue.SubmissionQueue, repo CompactionRepo, runtime Runtime, tx conversation.Tx, clk clock.Clock) *Manager {
	return &Manager{
		conv: conv, convRepo: convRepo, queue: q, repo: repo, runtime: runtime, tx: tx, clock: clk,
	}
}

// ForkConversation creates an independent native conversation through a saved source turn.
func (m *Manager) ForkConversation(ctx context.Context, input *contract.ForkInput) (contract.Conversation, error) {
	if input.SourceID == "" || input.RequestID == "" {
		return contract.Conversation{}, errs.ErrInvalidArgument
	}
	receipt, err := conversation.NewReceipt("fork:"+input.RequestID, input.ForkLineage)
	if err != nil {
		return contract.Conversation{}, fmt.Errorf("build fork receipt: %w", err)
	}
	if _, busy := m.forks.LoadOrStore(input.SourceID, struct{}{}); busy {
		return contract.Conversation{}, fmt.Errorf("source already forking: %w", contract.ErrForkFailed)
	}
	defer m.forks.Delete(input.SourceID)
	existing, found, err := m.conv.CreatedConversation(ctx, receipt)
	if err != nil {
		return existing, fmt.Errorf("check fork receipt: %w", err)
	}
	if found {
		return existing, nil
	}
	source, err := m.conv.ReadRecord(ctx, input.SourceID)
	if err != nil {
		return contract.Conversation{}, fmt.Errorf("read fork source conversation: %w", err)
	}
	id, err := m.conv.NewID()
	if err != nil {
		return contract.Conversation{}, fmt.Errorf("assign fork conversation ID: %w", err)
	}
	title := "对话分叉"
	if source.Title != "" {
		title = conversation.Preview(source.Title, 200) + " · 分叉"
	}
	var result contract.Conversation
	err = m.runtime.Fork(ctx, id, source.SessionID, input.SourceTurnID, func(ctx context.Context, fork *ForkResult) error {
		origin := contract.ForkLineage{SourceID: source.ID, SourceTurnID: fork.SourceTurnID}
		var saveErr error
		result, saveErr = m.saveForkConversation(ctx, fork, receipt, origin, title)
		return saveErr
	})
	if err != nil {
		return result, fmt.Errorf("fork conversation: %w", err)
	}
	return result, nil
}

// CreateSideConversation starts an independent conversation using a fixed source boundary.
func (m *Manager) CreateSideConversation(ctx context.Context, input *contract.CreateSideInput) (contract.Conversation, error) {
	if input.SourceID == "" || input.RequestID == "" || utf8.RuneCountInString(input.Quote) > 20_000 {
		return contract.Conversation{}, errs.ErrInvalidArgument
	}
	receipt, err := conversation.NewReceipt("side:"+input.RequestID, struct {
		contract.SideLineage
		Transfer *contract.SideQueueTransfer `json:"queue_transfer,omitempty"`
	}{input.SideLineage, input.QueueTransfer})
	if err != nil {
		return contract.Conversation{}, fmt.Errorf("build side receipt: %w", err)
	}
	var result contract.Conversation
	err = m.tx.InTx(ctx, func(ctx context.Context) error {
		existing, found, err := m.conv.CreatedConversation(ctx, receipt)
		if err != nil {
			return fmt.Errorf("check side receipt: %w", err)
		}
		if found {
			result = existing
			return nil
		}
		if input.QueueTransfer == nil {
			result, err = m.createSide(ctx, input.SideLineage, receipt)
			return err
		}
		result, err = m.moveQueuedToSide(ctx, input, receipt)
		return err
	})
	if err != nil {
		return result, fmt.Errorf("create conversation side: %w", err)
	}
	return result, nil
}

// CompactConversation opens one provider maintenance turn without adding a user-authored message.
func (m *Manager) CompactConversation(ctx context.Context, id, requestID string) (string, error) {
	if requestID == "" || len(requestID) > 128 {
		return "", errs.ErrInvalidArgument
	}
	var turnID string
	err := m.conv.Change(ctx, id, func(u *conversation.ChangeUnit) error {
		existing, found, err := m.repo.FindCompaction(u.Ctx, id, requestID)
		if err != nil {
			return fmt.Errorf("read compact request receipt: %w", err)
		}
		if found {
			turnID = existing
			return nil
		}
		result, err := m.startCompaction(u)
		if err != nil {
			return err
		}
		turnID = result.Turn.ID
		if err := m.repo.RecordCompaction(u.Ctx, id, requestID, turnID); err != nil {
			return fmt.Errorf("record compact request receipt: %w", err)
		}
		return nil
	})
	if err != nil {
		return "", fmt.Errorf("compact conversation: %w", err)
	}
	return turnID, nil
}

func (m *Manager) saveForkConversation(ctx context.Context, fork *ForkResult, receipt conversation.Receipt, source contract.ForkLineage, title string) (contract.Conversation, error) {
	id, now := fork.Session.OwnerID, m.clock.Now().UnixMilli()
	if err := m.convRepo.InsertForkConversation(ctx, id, fork.Session.ID, title, conversation.Preview(fork.LastPrompt, 160), now, source); err != nil {
		return contract.Conversation{}, fmt.Errorf("persist fork conversation: %w", err)
	}
	if err := m.conv.RecordCreation(ctx, id, receipt); err != nil {
		return contract.Conversation{}, fmt.Errorf("record fork creation receipt: %w", err)
	}
	row, err := m.conv.ReadRecord(ctx, id)
	if err != nil {
		return contract.Conversation{}, fmt.Errorf("reload fork conversation: %w", err)
	}
	u := m.conv.NewChangeUnit(ctx, &row, now, true)
	if err := m.conv.Commit(ctx, u); err != nil {
		return contract.Conversation{}, fmt.Errorf("commit fork conversation: %w", err)
	}
	return conversation.Summary(&u.Row, &fork.Session), nil
}

func (m *Manager) moveQueuedToSide(ctx context.Context, input *contract.CreateSideInput, receipt conversation.Receipt) (contract.Conversation, error) {
	transfer := input.QueueTransfer
	var result contract.Conversation
	err := m.conv.Change(ctx, input.SourceID, func(parent *conversation.ChangeUnit) error {
		taken, err := m.runtime.TakeQueued(ctx, parent.Row.SessionID, transfer.SubmissionID, transfer.Revision)
		if err != nil {
			return fmt.Errorf("take source queued submission: %w", err)
		}
		waiting := taken.Submission
		item, err := queue.DecodeUserItem(string(waiting.Item)) // wake messages stay with their parent
		if err != nil {
			return fmt.Errorf("decode transferred submission: %w", err)
		}
		result, err = m.createSide(ctx, input.SideLineage, receipt)
		if err != nil {
			return err
		}
		err = m.conv.Change(ctx, result.ID, func(child *conversation.ChangeUnit) error {
			raw, err := json.Marshal(item)
			if err != nil {
				return fmt.Errorf("encode transferred input: %w", err)
			}
			accepted, err := m.runtime.Submit(child.Ctx, child.Row.SessionID, &contract.RuntimeSubmitInput{Item: raw})
			if err != nil {
				return fmt.Errorf("submit transferred input: %w", err)
			}
			child.Dispatch = conversation.Followup(accepted.Followup)
			return m.queue.ApplyEvents(child, accepted.Events)
		})
		if err != nil {
			return fmt.Errorf("transfer queued submission to side conversation: %w", err)
		}
		return m.queue.ApplyEvents(parent, taken.Events)
	})
	if err != nil {
		return contract.Conversation{}, fmt.Errorf("move queued submission to side conversation: %w", err)
	}
	summary, err := m.conv.ReadConversationSummary(ctx, result.ID)
	if err != nil {
		return contract.Conversation{}, fmt.Errorf("read created side conversation: %w", err)
	}
	return summary, nil
}

func (m *Manager) createSide(ctx context.Context, lineage contract.SideLineage, receipt conversation.Receipt) (contract.Conversation, error) {
	source, err := m.conv.ReadRecord(ctx, lineage.SourceID)
	if err != nil {
		return contract.Conversation{}, fmt.Errorf("read side source conversation: %w", err)
	}
	if source.Archived {
		return contract.Conversation{}, contract.ErrArchived
	}
	session, err := m.runtime.Get(ctx, source.SessionID)
	if err != nil {
		return contract.Conversation{}, fmt.Errorf("read source side session: %w", err)
	}
	history, err := m.sideHistory(ctx, &source, lineage.SourceTurnID)
	if err != nil {
		return contract.Conversation{}, err
	}
	title := "旁支对话"
	if value := conversation.Preview(source.Title, 200); value != "" {
		title = value + " · 旁支"
	}
	created, err := m.conv.CreateStored(
		ctx, &contract.CreateInput{Provider: session.Provider, Cwd: session.Cwd},
		session.Settings, receipt, &conversation.SideCreation{Title: title, Source: lineage, History: history},
	)
	if err != nil {
		return contract.Conversation{}, fmt.Errorf("persist side conversation: %w", err)
	}
	return created, nil
}

func (m *Manager) sideHistory(ctx context.Context, row *conversation.Record, turnID string) (string, error) {
	recent, err := m.runtime.ReferenceMessages(ctx, row.SessionID, turnID)
	if err != nil {
		return "", fmt.Errorf("capture source message boundary: %w", err)
	}
	var inherited contract.ReferenceHistory
	if row.SideContext != "" {
		if err := json.Unmarshal([]byte(row.SideContext), &inherited); err != nil {
			return "", fmt.Errorf("decode inherited side context: %w", err)
		}
	}
	if row.SideQuote != "" {
		inherited.Messages = append(inherited.Messages, contract.ReferenceMessage{Role: "reference", Text: row.SideQuote})
	}
	inherited.Messages = append(inherited.Messages, recent.Messages...)
	inherited.Omitted = inherited.Omitted || recent.Omitted || len(inherited.Messages) > contract.ReferenceMessageLimit
	inherited.Messages = inherited.Messages[max(0, len(inherited.Messages)-contract.ReferenceMessageLimit):]
	encoded, err := conversation.EncodeJSON(inherited)
	if err != nil {
		return "", fmt.Errorf("encode side history: %w", err)
	}
	return encoded, nil
}

func (m *Manager) startCompaction(u *conversation.ChangeUnit) (queue.RuntimeSendResult, error) {
	if u.Row.Archived {
		return queue.RuntimeSendResult{}, contract.ErrArchived
	}
	session, err := m.runtime.Get(u.Ctx, u.Row.SessionID)
	if err != nil {
		return queue.RuntimeSendResult{}, fmt.Errorf("read session for compaction: %w", err)
	}
	states, err := m.runtime.QueueStates(u.Ctx, []string{u.Row.SessionID})
	if err != nil {
		return queue.RuntimeSendResult{}, fmt.Errorf("read compaction queue: %w", err)
	}
	if !session.HasNativeState || session.ActiveTurnID != "" || states[u.Row.SessionID].PrioritySubmissionID != "" {
		return queue.RuntimeSendResult{}, contract.ErrCompactionUnavailable
	}
	started, err := m.runtime.Compact(u.Ctx, u.Row.SessionID, conversation.LaunchFor(&u.Row, &session))
	if err != nil {
		return queue.RuntimeSendResult{}, fmt.Errorf("start context compaction: %w", err)
	}
	u.Events = append(u.Events, started.Events...)
	u.Summary, u.Dispatch = true, started.Followup
	return started, nil
}
