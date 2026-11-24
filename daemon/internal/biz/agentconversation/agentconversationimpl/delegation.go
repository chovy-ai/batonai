package agentconversationimpl

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"unicode/utf8"

	biz "github.com/chovy-ai/batonai/daemon/internal/biz/agentconversation"
	"github.com/chovy-ai/batonai/daemon/internal/platform/agentrun"
	db "github.com/chovy-ai/batonai/daemon/internal/platform/store/agentconversation"
	"github.com/chovy-ai/batonai/shared/errs"
)

// Delegation (9.3.27): a main conversation's agent starts a child conversation on any provider
// through the batonai_delegation MCP tools. agentrun records the parent link and the entry item;
// this module owns the child conversation, its queue and the wake message to the parent.

const (
	delegationServer      = "batonai_delegation"
	delegationTokenPrefix = "delegation:"
	maxDelegationResult   = 64 * 1024
	maxDelegationTitle    = 80
)

func delegationTools() []string {
	return []string{"delegation_targets", "delegation_create", "delegation_read", "delegation_cancel"}
}

const delegationInstructions = `Use the batonai_delegation MCP tools for every request to start a subagent or delegate work. BatonAI creates a child conversation the user can open. Treat requests for a Codex or Claude Code subagent as a request for a BatonAI child conversation with that provider. If the tools are not loaded yet, search for delegation_create by name.
- delegation_targets lists the providers and models you can use.
- delegation_create starts a child conversation in the same working directory and returns its conversation_id at once. Use provider "codex" for Codex and "claude" for Claude Code.
- delegation_read and delegation_cancel take that conversation_id.
After delegating, finish your turn. Do not poll or wait for the child. When it finishes, a new message arrives with its result attached; review the result then. A child cannot delegate further.`

// delegationLaunch gives top-level conversations BatonAI's delegation tools and disables
// provider-native subagents. Children and side conversations cannot start another child.
func (s *Service) delegationLaunch(row *db.Conversation, session *agentrun.Session) *agentrun.Launch {
	launch := &agentrun.Launch{
		Instructions:           session.Instructions,
		DisableNativeSubagents: true,
	}
	if row.ParentConversationID.Valid || row.Kind == "side" {
		return launch
	}
	addr := s.listener.Addr()
	fingerprint, _ := s.listener.Certificate()
	tools := delegationTools()
	for i, tool := range tools {
		tools[i] = "mcp__" + delegationServer + "__" + tool
	}
	if launch.Instructions != "" {
		launch.Instructions += "\n\n"
	}
	launch.Instructions += delegationInstructions
	launch.MCPServers = []agentrun.MCPServer{{
		Name: delegationServer, Command: s.executable, Args: []string{"mcp", "delegation"},
		Env: map[string]string{
			"BATONAI_ENDPOINT": "https://" + addr.String(), "BATONAI_CERT_SHA256": fingerprint,
			"BATONAI_CONVERSATION": row.ID, "BATONAI_TOKEN": s.credentials.Sign(delegationTokenPrefix + row.ID),
		},
	}}
	launch.AllowedTools = tools
	return launch
}

func (s *Service) delegationCaller(ctx context.Context, caller biz.DelegationCaller) (db.Conversation, error) {
	if caller.ConversationID == "" || !s.credentials.Verify(delegationTokenPrefix+caller.ConversationID, caller.Token) {
		return db.Conversation{}, biz.ErrInvalidDelegationToken
	}
	row, err := s.read(ctx, caller.ConversationID)
	if errors.Is(err, biz.ErrNotFound) {
		return row, biz.ErrInvalidDelegationToken
	}
	return row, err
}

// ListDelegationTargets reports the providers whose models can be listed now.
func (s *Service) ListDelegationTargets(ctx context.Context, caller biz.DelegationCaller) ([]biz.DelegationTarget, error) {
	if _, err := s.delegationCaller(ctx, caller); err != nil {
		return nil, err
	}
	var targets []biz.DelegationTarget
	for _, provider := range []agentrun.Provider{agentrun.ProviderClaude, agentrun.ProviderCodex} {
		models, err := s.agents.Models(ctx, provider)
		if err != nil {
			// An unavailable provider is not a target; the reason stays in the log.
			s.logger.InfoContext(ctx, "skip unavailable delegation target", "provider", provider, "error", err)
			continue
		}
		targets = append(targets, biz.DelegationTarget{Provider: provider, Models: models})
	}
	return targets, nil
}

// CreateDelegation starts a child conversation whose first turn runs the task.
func (s *Service) CreateDelegation(ctx context.Context, caller biz.DelegationCaller, request *biz.DelegationInput) (biz.Delegation, error) {
	in := *request
	in.Task = strings.TrimSpace(in.Task)
	if in.Task == "" || !validProvider(in.Provider) {
		return biz.Delegation{}, errs.ErrInvalidArgument
	}
	title := preview(in.Title, maxDelegationTitle)
	if title == "" {
		title = preview(strings.SplitN(in.Task, "\n", 2)[0], maxDelegationTitle)
	}
	parent, err := s.delegationCaller(ctx, caller)
	if err != nil {
		return biz.Delegation{}, err
	}
	if parent.ParentConversationID.Valid || parent.Kind == "side" || parent.Archived != 0 {
		return biz.Delegation{}, biz.ErrDelegationNotAllowed
	}
	childID, err := s.id()
	if err != nil {
		return biz.Delegation{}, err
	}
	err = s.change(ctx, parent.ID, func(tx *change) error {
		session, err := s.agents.Get(tx.ctx, tx.row.SessionID)
		if err != nil {
			return fmt.Errorf("read parent session: %w", err)
		}
		created, err := s.agents.CreateChild(tx.ctx, &agentrun.CreateInput{
			Owner: agentrun.Owner{Kind: ownerKind, ID: childID}, Provider: in.Provider, Cwd: session.Cwd,
			// Copying the parent's permission is this module's rule (9.3.27).
			Settings: agentrun.Settings{
				Model: in.Model, ReasoningEffort: in.ReasoningEffort, PermissionMode: session.Settings.PermissionMode,
			},
			Parent: &agentrun.ParentInput{SessionID: tx.row.SessionID, Title: title},
		})
		if errors.Is(err, agentrun.ErrNoRunningTurn) || errors.Is(err, agentrun.ErrInvalid) {
			return fmt.Errorf("create delegated session: %w: %w", biz.ErrDelegationNotAllowed, err)
		}
		if err != nil {
			return fmt.Errorf("create delegated session: %w", err)
		}
		tx.events = append(tx.events, created.ParentEvents...)
		tx.summary = true
		if err := tx.q.InsertChildConversation(tx.ctx, db.InsertChildConversationParams{
			ID: childID, SessionID: created.Session.ID, Title: title, TitleState: titleManual,
			ParentConversationID: stringValue(tx.row.ID), CreatedAt: tx.now, UpdatedAt: tx.now,
		}); err != nil {
			return fmt.Errorf("insert delegated conversation: %w", err)
		}
		return s.change(tx.ctx, childID, func(child *change) error {
			child.summary = true
			item := biz.SubmitItem{Text: in.Task, Files: []biz.FileRef{}, Paths: []biz.PathRef{}}
			_, _, err := s.acceptSubmission(child, &item, requestReceipt{})
			return err
		})
	})
	if err != nil {
		return biz.Delegation{}, err
	}
	return biz.Delegation{ConversationID: childID, Title: title, Provider: in.Provider, Status: agentrun.ItemInProgress}, nil
}

// ReadDelegation reports a child's task status and, once it ended, its final answer.
func (s *Service) ReadDelegation(ctx context.Context, caller biz.DelegationCaller, childID string) (biz.Delegation, error) {
	parent, err := s.delegationCaller(ctx, caller)
	if err != nil {
		return biz.Delegation{}, err
	}
	child, err := s.delegatedChild(ctx, parent.ID, childID)
	if err != nil {
		return biz.Delegation{}, err
	}
	return s.delegationState(ctx, &child)
}

// CancelDelegation stops a child's task turn. The parent is not woken for its own cancel.
func (s *Service) CancelDelegation(ctx context.Context, caller biz.DelegationCaller, childID string) (biz.Delegation, error) {
	parent, err := s.delegationCaller(ctx, caller)
	if err != nil {
		return biz.Delegation{}, err
	}
	child, err := s.delegatedChild(ctx, parent.ID, childID)
	if err != nil {
		return biz.Delegation{}, err
	}
	deliver, err := s.agents.CancelChild(ctx, parent.SessionID, child.SessionID)
	switch {
	case errors.Is(err, agentrun.ErrNoRunningTurn):
		// The task already ended; report its outcome unchanged.
	case err != nil:
		return biz.Delegation{}, fmt.Errorf("cancel delegated conversation: %w", err)
	default:
		if err := deliver(ctx); err != nil {
			return biz.Delegation{}, fmt.Errorf("deliver delegation cancel: %w", err)
		}
	}
	return s.delegationState(ctx, &child)
}

func (s *Service) delegatedChild(ctx context.Context, parentID, childID string) (db.Conversation, error) {
	child, err := s.read(ctx, childID)
	if errors.Is(err, biz.ErrNotFound) || (err == nil && child.ParentConversationID.String != parentID) {
		return child, fmt.Errorf("read delegated conversation: %w", biz.ErrDelegationNotFound.With("conversation_id", childID))
	}
	return child, err
}

func (s *Service) delegationState(ctx context.Context, child *db.Conversation) (biz.Delegation, error) {
	session, err := s.agents.Get(ctx, child.SessionID)
	if err != nil {
		return biz.Delegation{}, fmt.Errorf("read delegated session: %w", err)
	}
	out := biz.Delegation{ConversationID: child.ID, Title: child.Title, Provider: session.Provider, Status: agentrun.ItemInProgress}
	task, result, err := s.taskOutcome(ctx, child.SessionID)
	if err != nil || task == nil {
		return out, err
	}
	switch task.Status {
	case agentrun.TurnRunning:
		return out, nil
	case agentrun.TurnCompleted:
		out.Status = agentrun.ItemCompleted
	case agentrun.TurnFailed:
		out.Status = agentrun.ItemFailed
	case agentrun.TurnInterrupted:
		out.Status = agentrun.ItemCancelled
	}
	out.Result, out.Error = result, task.Reason
	return out, nil
}

// taskOutcome reads a child's first turn and its final answer: the last non-empty assistant text (9.9).
func (s *Service) taskOutcome(ctx context.Context, sessionID string) (*agentrun.Turn, string, error) {
	page, err := s.agents.ListTurns(ctx, sessionID, 2, 1)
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
		if message.Role == agentrun.RoleAssistant && strings.TrimSpace(message.Text) != "" {
			result = message.Text
		}
	}
	return &content.Turn, truncateUTF8(result, maxDelegationResult), nil
}

// wakeContext is the provider-only context of a wake message, read when the message is sent so a
// queued or paused wake still carries the result (9.3.27).
func (s *Service) wakeContext(ctx context.Context, item *biz.SubmitItem) (string, error) {
	child, err := s.read(ctx, item.ChildConversationID)
	if err != nil {
		return "", err
	}
	state, err := s.delegationState(ctx, &child)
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

// wakeParent submits the wake message for a settled entry unless the parent itself stopped the child.
func (s *Service) wakeParent(tx *change, entry *agentrun.Item) error {
	if entry.Error != nil && entry.Error.Code == agentrun.ErrCancelledByParent.Code() {
		return nil
	}
	if entry.Owner == nil || entry.Owner.Kind != ownerKind {
		return nil
	}
	if tx.row.Archived != 0 {
		s.logger.InfoContext(tx.ctx, "skip delegation wake for archived conversation", "conversation_id", tx.row.ID, "child", entry.Owner.ID)
		return nil
	}
	if tx.row.QueueCount >= maxQueued {
		s.logger.WarnContext(tx.ctx, "skip delegation wake for full queue", "conversation_id", tx.row.ID, "child", entry.Owner.ID)
		return nil
	}
	title := ""
	if entry.Text != nil {
		title = *entry.Text
	}
	item := biz.SubmitItem{
		Text: wakeText(title, entry.Status), Files: []biz.FileRef{}, Paths: []biz.PathRef{},
		Kind: biz.KindDelegation, ChildConversationID: entry.Owner.ID,
	}
	if s.starting.Load() {
		// A wake found during recovery waits for the user, like any queue after a restart (9.3.21).
		if _, err := s.enqueueSubmission(tx, &item, requestReceipt{}); err != nil {
			return err
		}
		return tx.pauseQueue(agentrun.ErrDaemonRestarted)
	}
	_, _, err := s.acceptSubmission(tx, &item, requestReceipt{})
	return err
}

func wakeText(title string, status agentrun.ItemStatus) string {
	outcome := "已结束"
	switch status {
	case agentrun.ItemCompleted:
		outcome = "已完成"
	case agentrun.ItemFailed:
		outcome = "失败"
	case agentrun.ItemCancelled:
		outcome = "已停止"
	case agentrun.ItemInProgress, agentrun.ItemDeclined:
		// An ended entry is never in progress or declined; keep the neutral wording.
	}
	return fmt.Sprintf("子任务「%s」%s", title, outcome)
}

// deleteChildren removes every delegated child of a parent inside its delete transaction and
// publishes their deletion after commit. It returns the actions that close their providers.
func (s *Service) deleteChildren(ctx context.Context, q *db.Queries, parentID string) ([]agentrun.Followup, error) {
	children, err := q.ChildConversations(ctx, sql.NullString{String: parentID, Valid: true})
	if err != nil {
		return nil, fmt.Errorf("read delegated conversations: %w", err)
	}
	closes := make([]agentrun.Followup, 0, len(children))
	for i := range children {
		child := &children[i]
		if err := s.files.Release(ctx, owner(child.ID)); err != nil {
			return nil, fmt.Errorf("release delegated conversation files: %w", err)
		}
		if err := q.DeleteConversation(ctx, child.ID); err != nil {
			return nil, fmt.Errorf("delete delegated conversation row: %w", err)
		}
		seq, err := q.NextListSeq(ctx)
		if err != nil {
			return nil, fmt.Errorf("allocate deletion list sequence: %w", err)
		}
		closeProvider, err := s.agents.Delete(ctx, child.SessionID)
		if err != nil {
			return nil, fmt.Errorf("delete delegated session: %w", err)
		}
		id := child.ID
		s.store.AfterCommit(ctx, func() { s.publish(ctx, biz.TopicConversations, deletedPush{biz.PushDeleted, seq, id}) })
		closes = append(closes, closeProvider)
	}
	return closes, nil
}

func runFollowups(ctx context.Context, actions []agentrun.Followup) error {
	var failures []error
	for _, action := range actions {
		if err := action(ctx); err != nil {
			failures = append(failures, err)
		}
	}
	return errors.Join(failures...)
}

func decodeEntry(payload json.RawMessage) (agentrun.Item, bool) {
	var item agentrun.Item
	if err := json.Unmarshal(payload, &item); err != nil || item.Kind != agentrun.ItemDelegation {
		return item, false
	}
	return item, true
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
