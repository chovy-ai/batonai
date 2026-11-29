// Package delegation implements cross-conversation delegation, parent wake messages, and cascaded child deletion.
package delegation

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"strings"
	"unicode/utf8"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/conversation"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/queue"
	"github.com/chovy-ai/batonai/shared/errs"
)

const (
	// TokenPrefix namespaces HMAC tokens signed for conversation delegation callers.
	TokenPrefix         = "delegation:"
	maxDelegationResult = 64 * 1024
	maxDelegationTitle  = 80
)

// TokenVerifier validates per-conversation delegation tokens.
type TokenVerifier interface {
	Verify(subject, token string) bool
}

// CreateChildInput supplies parameters for creating a delegated child runtime session.
type CreateChildInput struct {
	ChildID         string
	Provider        contract.Provider
	Cwd             string
	Settings        contract.Settings
	ParentSessionID string
	Title           string
}

// CreateChildResult returns the created child session and the parent's entry events.
type CreateChildResult struct {
	Session      conversation.RuntimeSession
	ParentEvents []contract.Event
}

// Runtime adapts provider model queries, child session creation, cancellation, deletion, and turn reads.
type Runtime interface {
	Submit(context.Context, string, *contract.RuntimeSubmitInput) (contract.RuntimeSubmitResult, error)
	HoldQueue(context.Context, string, *errs.Error) (contract.QueueResult, error)
	Get(ctx context.Context, sessionID string) (conversation.RuntimeSession, error)
	Models(ctx context.Context, provider contract.Provider) ([]contract.Model, error)
	CreateChild(ctx context.Context, in *CreateChildInput) (CreateChildResult, error)
	CancelChild(ctx context.Context, parentSessionID, childSessionID string) (conversation.Followup, error)
	ListTurns(ctx context.Context, sessionID string, before int64, limit int32) (contract.TurnPage, error)
	Delete(ctx context.Context, sessionID string) (conversation.Followup, error)
}

// WakeEnqueuer bridges delegation wake and initial task dispatch to the submission queue.
type WakeEnqueuer interface {
	IsStarting() bool
	ApplyEvents(*conversation.ChangeUnit, []contract.Event) error
}

// Manager coordinates conversation-authenticated delegation tool calls and parent wakeups.
type Manager struct {
	conv      *conversation.Manager
	convRepo  conversation.Repo
	runtime   Runtime
	publisher conversation.Publisher
	tx        conversation.Tx
	tokens    TokenVerifier
	enqueuer  WakeEnqueuer
	logger    *slog.Logger
}

var (
	_ contract.DelegationService = (*Manager)(nil)
	_ conversation.ChildCleaner  = (*Manager)(nil)
	_ queue.DelegationWaker      = (*Manager)(nil)
)

// New constructs a delegation Manager.
func New(
	conv *conversation.Manager,
	convRepo conversation.Repo,
	runtime Runtime,
	publisher conversation.Publisher,
	tx conversation.Tx,
	tokens TokenVerifier,
	enqueuer WakeEnqueuer,
	logger *slog.Logger,
) *Manager {
	return &Manager{
		conv: conv, convRepo: convRepo, runtime: runtime,
		publisher: publisher, tx: tx, tokens: tokens, enqueuer: enqueuer,
		logger: logger.With("module", "agentconversation"),
	}
}

// ListDelegationTargets reports the providers whose models can be listed now.
func (m *Manager) ListDelegationTargets(ctx context.Context, caller contract.DelegationCaller) ([]contract.DelegationTarget, error) {
	if _, err := m.delegationCaller(ctx, caller); err != nil {
		return nil, err
	}
	var targets []contract.DelegationTarget
	for _, provider := range []contract.Provider{contract.ProviderClaude, contract.ProviderCodex, contract.ProviderAntigravity} {
		models, err := m.runtime.Models(ctx, provider)
		if err != nil {
			m.logger.InfoContext(ctx, "skip unavailable delegation target", "provider", provider, "error", err)
			continue
		}
		targets = append(targets, contract.DelegationTarget{Provider: provider, Models: models})
	}
	return targets, nil
}

// CreateDelegation starts a child conversation whose first turn runs the task.
func (m *Manager) CreateDelegation(ctx context.Context, caller contract.DelegationCaller, request *contract.DelegationInput) (contract.Delegation, error) {
	in := *request
	in.Task = strings.TrimSpace(in.Task)
	if in.Task == "" || !conversation.ValidProvider(in.Provider) {
		return contract.Delegation{}, errs.ErrInvalidArgument
	}
	title := conversation.Preview(in.Title, maxDelegationTitle)
	if title == "" {
		title = conversation.Preview(strings.SplitN(in.Task, "\n", 2)[0], maxDelegationTitle)
	}
	parent, err := m.delegationCaller(ctx, caller)
	if err != nil {
		return contract.Delegation{}, err
	}
	if parent.ParentConversationID != "" || parent.Kind == "side" || parent.Archived {
		return contract.Delegation{}, contract.ErrDelegationNotAllowed
	}
	childID, err := m.conv.NewID()
	if err != nil {
		return contract.Delegation{}, fmt.Errorf("assign delegated conversation ID: %w", err)
	}
	err = m.conv.Change(ctx, parent.ID, func(u *conversation.ChangeUnit) error {
		return m.createChildInTx(u, childID, title, &in)
	})
	if err != nil {
		return contract.Delegation{}, fmt.Errorf("create delegation: %w", err)
	}
	return contract.Delegation{ConversationID: childID, Title: title, Provider: in.Provider, Status: contract.ItemInProgress}, nil
}

// ReadDelegation reports a child's task status and, once it ended, its final answer.
func (m *Manager) ReadDelegation(ctx context.Context, caller contract.DelegationCaller, childID string) (contract.Delegation, error) {
	parent, err := m.delegationCaller(ctx, caller)
	if err != nil {
		return contract.Delegation{}, err
	}
	child, err := m.delegatedChild(ctx, parent.ID, childID)
	if err != nil {
		return contract.Delegation{}, err
	}
	return m.delegationState(ctx, &child)
}

// CancelDelegation stops a child's task turn. The parent is not woken for its own cancel.
func (m *Manager) CancelDelegation(ctx context.Context, caller contract.DelegationCaller, childID string) (contract.Delegation, error) {
	parent, err := m.delegationCaller(ctx, caller)
	if err != nil {
		return contract.Delegation{}, err
	}
	child, err := m.delegatedChild(ctx, parent.ID, childID)
	if err != nil {
		return contract.Delegation{}, err
	}
	deliver, err := m.runtime.CancelChild(ctx, parent.SessionID, child.SessionID)
	switch {
	case errors.Is(err, contract.ErrNoRunningTurn):
		// The task already ended; report its outcome unchanged.
	case err != nil:
		return contract.Delegation{}, fmt.Errorf("cancel delegated conversation: %w", err)
	default:
		if deliver != nil {
			if err := deliver(ctx); err != nil {
				return contract.Delegation{}, fmt.Errorf("deliver delegation cancel: %w", err)
			}
		}
	}
	return m.delegationState(ctx, &child)
}

// WakeContext builds the provider-only context of a wake message when the message is dispatched.
func (m *Manager) WakeContext(ctx context.Context, childConversationID string) (string, error) {
	child, err := m.conv.ReadRecord(ctx, childConversationID)
	if err != nil {
		return "", fmt.Errorf("read delegated child for wake: %w", err)
	}
	state, err := m.delegationState(ctx, &child)
	if err != nil {
		return "", err
	}
	var b strings.Builder
	fmt.Fprintf(&b, "Delegated conversation %s (%s, %q) ended with status %s.\n", child.ID, state.Provider, state.Title, state.Status)
	if state.Error != nil {
		fmt.Fprintf(&b, "Reason: %s (%d)\n", state.Error.Msg, state.Error.Code)
	}
	if state.Result != "" {
		b.WriteString("Its final answer follows. You can read it again with delegation_read.\n\n")
		b.WriteString(state.Result)
	}
	return b.String(), nil
}

type delegationEntry struct {
	Kind   contract.ItemKind   `json:"kind"`
	Status contract.ItemStatus `json:"status"`
	Text   *string             `json:"text"`
	Owner  *struct {
		Kind string `json:"kind"`
		ID   string `json:"id"`
	} `json:"owner"`
	Error *contract.Reason `json:"error"`
}

func decodeDelegationEntry(payload json.RawMessage) (delegationEntry, bool) {
	var entry delegationEntry
	if json.Unmarshal(payload, &entry) != nil || entry.Kind != contract.ItemDelegation {
		return delegationEntry{}, false
	}
	return entry, true
}

// WakeFromPayload submits a wake message for a settled delegation item unless the parent cancelled it.
func (m *Manager) WakeFromPayload(u *conversation.ChangeUnit, payload json.RawMessage) error {
	entry, ok := decodeDelegationEntry(payload)
	if !ok {
		return nil
	}
	if entry.Error != nil && entry.Error.Code == contract.ErrCancelledByParent.Code() {
		return nil
	}
	if entry.Owner == nil || entry.Owner.Kind != conversation.OwnerKind {
		return nil
	}
	if u.Row.Archived {
		m.logger.InfoContext(u.Ctx, "skip delegation wake for archived conversation", "conversation_id", u.Row.ID, "child", entry.Owner.ID)
		return nil
	}
	if u.Row.QueueCount >= contract.MaxQueued {
		m.logger.WarnContext(u.Ctx, "skip delegation wake for full queue", "conversation_id", u.Row.ID, "child", entry.Owner.ID)
		return nil
	}
	title := ""
	if entry.Text != nil {
		title = *entry.Text
	}
	item := contract.SubmitItem{
		Text: wakeText(title, entry.Status), Files: []contract.FileRef{}, Paths: []contract.PathRef{},
		Kind: contract.KindDelegation, ChildConversationID: entry.Owner.ID,
	}
	raw, err := json.Marshal(item)
	if err != nil {
		return fmt.Errorf("encode delegation wake: %w", err)
	}
	accepted, err := m.runtime.Submit(u.Ctx, u.Row.SessionID, &contract.RuntimeSubmitInput{Item: raw, Deferred: m.enqueuer.IsStarting()})
	if err != nil {
		return fmt.Errorf("submit delegation wake: %w", err)
	}
	u.Dispatch = conversation.Followup(accepted.Followup)
	if err := m.enqueuer.ApplyEvents(u, accepted.Events); err != nil {
		return fmt.Errorf("apply delegation wake events: %w", err)
	}
	if m.enqueuer.IsStarting() {
		held, err := m.runtime.HoldQueue(u.Ctx, u.Row.SessionID, contract.ErrDaemonRestarted)
		if err != nil {
			return fmt.Errorf("hold recovery wake: %w", err)
		}
		if err := m.enqueuer.ApplyEvents(u, held.Events); err != nil {
			return fmt.Errorf("apply recovery wake events: %w", err)
		}
		return nil
	}
	return nil
}

// DeleteChildren removes every delegated child of a parent inside its delete transaction and
// schedules their deletion pushes after commit, returning provider close followups.
func (m *Manager) DeleteChildren(ctx context.Context, parentID string) ([]conversation.Followup, error) {
	children, err := m.convRepo.ChildConversations(ctx, parentID)
	if err != nil {
		return nil, fmt.Errorf("read delegated conversations: %w", err)
	}
	closes := make([]conversation.Followup, 0, len(children))
	for i := range children {
		child := &children[i]
		if err := m.convRepo.DeleteConversation(ctx, child.ID); err != nil {
			return nil, fmt.Errorf("delete delegated conversation row: %w", err)
		}
		seq, err := m.convRepo.NextListSeq(ctx)
		if err != nil {
			return nil, fmt.Errorf("allocate deletion list sequence: %w", err)
		}
		closeProvider, err := m.runtime.Delete(ctx, child.SessionID)
		if err != nil {
			return nil, fmt.Errorf("delete delegated session: %w", err)
		}
		id := child.ID
		m.tx.AfterCommit(ctx, func(post context.Context) {
			m.publisher.PublishDeleted(post, seq, id)
		})
		closes = append(closes, closeProvider)
	}
	return closes, nil
}

func (m *Manager) createChildInTx(u *conversation.ChangeUnit, childID, title string, in *contract.DelegationInput) error {
	session, err := m.runtime.Get(u.Ctx, u.Row.SessionID)
	if err != nil {
		return fmt.Errorf("read parent session: %w", err)
	}
	created, err := m.runtime.CreateChild(u.Ctx, &CreateChildInput{
		ChildID: childID, Provider: in.Provider, Cwd: session.Cwd,
		// Copying the parent's permission is this module's rule (9.3.27).
		Settings: contract.Settings{
			Model: in.Model, ReasoningEffort: in.ReasoningEffort, PermissionMode: session.Settings.PermissionMode,
		},
		ParentSessionID: u.Row.SessionID, Title: title,
	})
	if err != nil {
		return fmt.Errorf("create delegated session: %w", err)
	}
	u.Events = append(u.Events, created.ParentEvents...)
	u.Summary = true
	if err := m.convRepo.InsertChildConversation(u.Ctx, childID, created.Session.ID, title, conversation.TitleManual, u.Row.ID, u.Now); err != nil {
		return fmt.Errorf("insert delegated conversation: %w", err)
	}
	if err := m.conv.Change(u.Ctx, childID, func(child *conversation.ChangeUnit) error {
		child.Summary = true
		item := contract.SubmitItem{Text: in.Task, Files: []contract.FileRef{}, Paths: []contract.PathRef{}}
		raw, err := json.Marshal(item)
		if err != nil {
			return fmt.Errorf("encode delegated task: %w", err)
		}
		accepted, err := m.runtime.Submit(child.Ctx, child.Row.SessionID, &contract.RuntimeSubmitInput{Item: raw})
		if err != nil {
			return fmt.Errorf("submit delegated task: %w", err)
		}
		child.Dispatch = conversation.Followup(accepted.Followup)
		return m.enqueuer.ApplyEvents(child, accepted.Events)
	}); err != nil {
		return fmt.Errorf("start delegated child conversation: %w", err)
	}
	return nil
}

func (m *Manager) delegationCaller(ctx context.Context, caller contract.DelegationCaller) (conversation.Record, error) {
	if caller.ConversationID == "" || !m.tokens.Verify(TokenPrefix+caller.ConversationID, caller.Token) {
		return conversation.Record{}, contract.ErrInvalidDelegationToken
	}
	row, err := m.conv.ReadRecord(ctx, caller.ConversationID)
	if errors.Is(err, contract.ErrNotFound) {
		return row, contract.ErrInvalidDelegationToken
	}
	if err != nil {
		return row, fmt.Errorf("read delegation caller: %w", err)
	}
	return row, nil
}

func (m *Manager) delegatedChild(ctx context.Context, parentID, childID string) (conversation.Record, error) {
	child, err := m.conv.ReadRecord(ctx, childID)
	if errors.Is(err, contract.ErrNotFound) || (err == nil && child.ParentConversationID != parentID) {
		return child, fmt.Errorf("read delegated conversation: %w", contract.ErrDelegationNotFound.With("conversation_id", childID))
	}
	if err != nil {
		return child, fmt.Errorf("read delegated conversation: %w", err)
	}
	return child, nil
}

func (m *Manager) delegationState(ctx context.Context, child *conversation.Record) (contract.Delegation, error) {
	session, err := m.runtime.Get(ctx, child.SessionID)
	if err != nil {
		return contract.Delegation{}, fmt.Errorf("read delegated session: %w", err)
	}
	out := contract.Delegation{ConversationID: child.ID, Title: child.Title, Provider: session.Provider, Status: contract.ItemInProgress}
	task, result, err := m.taskOutcome(ctx, child.SessionID)
	if err != nil || task == nil {
		return out, err
	}
	switch task.Status {
	case contract.TurnRunning:
		return out, nil
	case contract.TurnCompleted:
		out.Status = contract.ItemCompleted
	case contract.TurnFailed:
		out.Status = contract.ItemFailed
	case contract.TurnInterrupted:
		out.Status = contract.ItemCancelled
	}
	out.Result, out.Error = result, task.Reason
	return out, nil
}

func (m *Manager) taskOutcome(ctx context.Context, sessionID string) (*contract.Turn, string, error) {
	page, err := m.runtime.ListTurns(ctx, sessionID, 2, 1)
	if err != nil {
		return nil, "", fmt.Errorf("read delegated task turn: %w", err)
	}
	if len(page.Turns) == 0 {
		return nil, "", nil
	}
	content := page.Turns[0]
	var result string
	for i := range content.Messages {
		message := &content.Messages[i]
		if message.Role == contract.RoleAssistant && strings.TrimSpace(message.Text) != "" {
			result = message.Text
		}
	}
	return &content.Turn, truncateUTF8(result, maxDelegationResult), nil
}

func wakeText(title string, status contract.ItemStatus) string {
	outcome := "已结束"
	switch status {
	case contract.ItemCompleted:
		outcome = "已完成"
	case contract.ItemFailed:
		outcome = "失败"
	case contract.ItemCancelled:
		outcome = "已停止"
	case contract.ItemInProgress, contract.ItemDeclined:
		// Ended entry is never in progress or declined; keep neutral wording.
	}
	return fmt.Sprintf("子任务「%s」%s", title, outcome)
}

func truncateUTF8(text string, limit int) string {
	if len(text) <= limit {
		return text
	}
	cut := limit
	for cut > 0 && !utf8.RuneStart(text[cut]) {
		cut--
	}
	return text[:cut]
}
