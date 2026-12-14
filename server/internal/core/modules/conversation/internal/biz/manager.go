package biz

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"slices"
	"strings"

	"github.com/chovy-ai/batonai/server/internal/core/modules/conversation/contract"
)

// Manager implements contract.Service for the cloud conversation domain.
type Manager struct {
	store  Store
	stream StreamState
	pusher Pusher
	ids    IDGen
	clock  Clock
	logger *slog.Logger
}

var _ contract.Service = (*Manager)(nil)

// NewManager constructs a conversation Manager.
func NewManager(st Store, stream StreamState, pusher Pusher, ids IDGen, clk Clock, logger *slog.Logger) *Manager {
	if logger == nil {
		logger = slog.New(slog.DiscardHandler)
	}
	return &Manager{
		store:  st,
		stream: stream,
		pusher: pusher,
		ids:    ids,
		clock:  clk,
		logger: logger.With("module", "conversation"),
	}
}

// Create creates a new cloud conversation bound to a workspace and sandbox.
func (m *Manager) Create(ctx context.Context, in *contract.CreateInput) (contract.Conversation, error) {
	if in == nil || in.WorkspaceID == "" || in.SandboxID == "" {
		return contract.Conversation{}, fmt.Errorf("create conversation: %w", contract.ErrInvalidArgument)
	}
	id, err := m.ids.NewID()
	if err != nil {
		return contract.Conversation{}, fmt.Errorf("generate conversation id: %w", err)
	}
	provider := in.Provider
	if provider == "" {
		provider = "claude"
	}
	perm := in.PermissionMode
	if perm == "" && in.UserID != "" {
		if saved, permErr := m.store.GetProviderPermission(ctx, in.WorkspaceID, in.UserID, provider); permErr == nil && saved != "" {
			perm = saved
		}
	}
	if perm == "" {
		perm = "default"
	}
	titleState := contract.TitleStatePending
	if strings.TrimSpace(in.Title) != "" {
		titleState = contract.TitleStateManual
	}
	sess := contract.Conversation{
		ID:              id,
		WorkspaceID:     in.WorkspaceID,
		SandboxID:       in.SandboxID,
		Provider:        provider,
		Cwd:             in.Cwd,
		Model:           in.Model,
		ReasoningEffort: in.ReasoningEffort,
		Speed:           in.Speed,
		PermissionMode:  perm,
		Title:           strings.TrimSpace(in.Title),
		TitleState:      titleState,
		CreatedAt:       m.clock.Now().UTC(),
	}
	if err := m.store.CreateSession(ctx, &sess); err != nil {
		return contract.Conversation{}, fmt.Errorf("create conversation row: %w", err)
	}
	return sess, nil
}

// List returns conversations in workspaceID ordered newest first.
func (m *Manager) List(ctx context.Context, workspaceID string, includeArchived bool, limit int) ([]contract.Conversation, error) {
	if workspaceID == "" {
		return nil, fmt.Errorf("list conversations: %w", contract.ErrInvalidArgument)
	}
	if limit <= 0 || limit > 200 {
		limit = 50
	}
	list, err := m.store.ListSessions(ctx, workspaceID, includeArchived, limit)
	if err != nil {
		return nil, fmt.Errorf("list conversations: %w", err)
	}
	return list, nil
}

// Get fetches one conversation and checks workspace authorization.
func (m *Manager) Get(ctx context.Context, workspaceID, conversationID string) (contract.Conversation, error) {
	return m.loadAuthorized(ctx, workspaceID, conversationID)
}

// Update patches conversation metadata or runtime defaults.
func (m *Manager) Update(ctx context.Context, in *contract.UpdateInput) (contract.Conversation, error) {
	if in == nil || in.ConversationID == "" {
		return contract.Conversation{}, fmt.Errorf("update conversation: %w", contract.ErrInvalidArgument)
	}
	if _, err := m.loadAuthorized(ctx, in.WorkspaceID, in.ConversationID); err != nil {
		return contract.Conversation{}, err
	}
	updated, err := m.store.UpdateSession(ctx, in)
	if err != nil {
		return contract.Conversation{}, fmt.Errorf("update conversation: %w", err)
	}
	return updated, nil
}

// Delete removes a conversation and returns any active native session for flow to close.
func (m *Manager) Delete(ctx context.Context, workspaceID, conversationID string) (contract.DeleteResult, error) {
	sess, err := m.loadAuthorized(ctx, workspaceID, conversationID)
	if err != nil {
		return contract.DeleteResult{}, err
	}
	if err := m.store.DeleteSession(ctx, conversationID); err != nil {
		return contract.DeleteResult{}, fmt.Errorf("delete conversation: %w", err)
	}
	return contract.DeleteResult{
		WorkspaceID:     sess.WorkspaceID,
		SandboxID:       sess.SandboxID,
		NativeSessionID: sess.ActiveNativeSessionID,
	}, nil
}

// Submit queues a user message and opens a running turn + outbox dispatch atomically when idle (C18).
func (m *Manager) Submit(ctx context.Context, in *contract.SubmitInput) (contract.SubmitResult, error) {
	if in == nil || in.ConversationID == "" || strings.TrimSpace(in.Text) == "" {
		return contract.SubmitResult{}, fmt.Errorf("submit input: %w", contract.ErrInvalidArgument)
	}
	sess, err := m.loadAuthorized(ctx, in.WorkspaceID, in.ConversationID)
	if err != nil {
		return contract.SubmitResult{}, err
	}
	subID, err := m.ids.NewID()
	if err != nil {
		return contract.SubmitResult{}, fmt.Errorf("generate submission id: %w", err)
	}
	turnID, err := m.ids.NewID()
	if err != nil {
		return contract.SubmitResult{}, fmt.Errorf("generate turn id: %w", err)
	}
	msgID, err := m.ids.NewID()
	if err != nil {
		return contract.SubmitResult{}, fmt.Errorf("generate message id: %w", err)
	}
	now := m.clock.Now().UTC()
	sub := &SubmissionRecord{
		ID:      subID,
		Text:    in.Text,
		Compact: in.Compact,
		Model:   in.Model,
		Effort:  in.ReasoningEffort,
		Speed:   in.Speed,
	}
	newTurn := &contract.Turn{
		ID:             turnID,
		WorkspaceID:    sess.WorkspaceID,
		ConversationID: sess.ID,
		Status:         contract.TurnStatusRunning,
		StartedAt:      now,
	}
	started, lastSeq, err := m.store.SubmitInput(ctx, sess.ID, sub, newTurn, msgID, now)
	if err != nil {
		return contract.SubmitResult{}, fmt.Errorf("submit conversation input: %w", err)
	}
	if lastSeq > 0 {
		m.publishHint(ctx, sess.WorkspaceID, sess.ID, lastSeq)
	}
	if started {
		return contract.SubmitResult{SubmissionID: subID, TurnID: turnID, Queued: false}, nil
	}
	return contract.SubmitResult{SubmissionID: subID, Queued: true}, nil
}

// PrepareSteer records a steered user message and returns the active sandbox target for flow.
func (m *Manager) PrepareSteer(ctx context.Context, workspaceID, conversationID, text string) (contract.SteerTarget, error) {
	if strings.TrimSpace(text) == "" {
		return contract.SteerTarget{}, fmt.Errorf("steer conversation: %w", contract.ErrInvalidArgument)
	}
	sess, err := m.loadAuthorized(ctx, workspaceID, conversationID)
	if err != nil {
		return contract.SteerTarget{}, err
	}
	running, ok, err := m.store.GetRunningTurn(ctx, sess.ID)
	if err != nil {
		return contract.SteerTarget{}, fmt.Errorf("load running turn: %w", err)
	}
	if !ok {
		return contract.SteerTarget{}, fmt.Errorf("steer conversation: %w", contract.ErrNoRunningTurn)
	}
	msgID, err := m.ids.NewID()
	if err != nil {
		return contract.SteerTarget{}, fmt.Errorf("generate steer message id: %w", err)
	}
	seq, err := m.store.RecordSteerMessage(ctx, sess.ID, running.ID, msgID, text, m.clock.Now().UTC())
	if err != nil {
		return contract.SteerTarget{}, fmt.Errorf("record steer message: %w", err)
	}
	m.publishHint(ctx, sess.WorkspaceID, sess.ID, seq)
	return contract.SteerTarget{
		WorkspaceID:     sess.WorkspaceID,
		SandboxID:       sess.SandboxID,
		NativeSessionID: running.NativeSessionID,
		MessageID:       msgID,
		Text:            text,
	}, nil
}

// PrepareInterrupt marks interrupt_requested_at on the running turn and returns the sandbox target.
func (m *Manager) PrepareInterrupt(ctx context.Context, workspaceID, conversationID string) (contract.InterruptTarget, error) {
	sess, err := m.loadAuthorized(ctx, workspaceID, conversationID)
	if err != nil {
		return contract.InterruptTarget{}, err
	}
	turn, err := m.store.RequestInterrupt(ctx, sess.ID, m.clock.Now().UTC())
	if err != nil {
		if errors.Is(err, ErrRecordNotFound) {
			return contract.InterruptTarget{}, fmt.Errorf("interrupt conversation: %w", contract.ErrNoRunningTurn)
		}
		return contract.InterruptTarget{}, fmt.Errorf("request turn interrupt: %w", err)
	}
	return contract.InterruptTarget{
		WorkspaceID:     sess.WorkspaceID,
		SandboxID:       sess.SandboxID,
		NativeSessionID: turn.NativeSessionID,
		TurnID:          turn.ID,
	}, nil
}

// RecordInteractionResponse persists the user's answer and returns the sandbox target for flow.
func (m *Manager) RecordInteractionResponse(ctx context.Context, in *contract.RespondInteractionInput) (contract.RespondInteractionTarget, error) {
	if in == nil || in.ConversationID == "" || in.InteractionID == "" || in.Status == "" {
		return contract.RespondInteractionTarget{}, fmt.Errorf("respond interaction: %w", contract.ErrInvalidArgument)
	}
	sess, err := m.loadAuthorized(ctx, in.WorkspaceID, in.ConversationID)
	if err != nil {
		return contract.RespondInteractionTarget{}, err
	}
	ansRaw, err := json.Marshal(map[string]any{
		"scope":   in.Scope,
		"answers": in.Answers,
		"msg":     in.Msg,
	})
	if err != nil {
		return contract.RespondInteractionTarget{}, fmt.Errorf("marshal interaction answer: %w", err)
	}
	nativeID, seq, err := m.store.RecordInteractionResponse(ctx, sess.ID, in.InteractionID, in.Status, string(ansRaw), m.clock.Now().UTC())
	if err != nil {
		if errors.Is(err, ErrRecordNotFound) {
			return contract.RespondInteractionTarget{}, fmt.Errorf("respond interaction: %w", contract.ErrInteractionClosed)
		}
		return contract.RespondInteractionTarget{}, fmt.Errorf("persist interaction response: %w", err)
	}
	m.publishHint(ctx, sess.WorkspaceID, sess.ID, seq)
	return contract.RespondInteractionTarget{
		WorkspaceID:     sess.WorkspaceID,
		SandboxID:       sess.SandboxID,
		NativeSessionID: nativeID,
		InteractionID:   in.InteractionID,
		Status:          in.Status,
		Scope:           in.Scope,
		Answers:         in.Answers,
		Msg:             in.Msg,
	}, nil
}

// PrepareStopBackgroundTasks authorizes and returns the sandbox target for StopBackgroundTasks.
func (m *Manager) PrepareStopBackgroundTasks(ctx context.Context, workspaceID, conversationID string, taskRefs []string) (contract.BackgroundTasksTarget, error) {
	sess, err := m.loadAuthorized(ctx, workspaceID, conversationID)
	if err != nil {
		return contract.BackgroundTasksTarget{}, err
	}
	if sess.ActiveNativeSessionID == "" {
		return contract.BackgroundTasksTarget{}, fmt.Errorf("stop background tasks: %w", contract.ErrNoRunningTurn)
	}
	return contract.BackgroundTasksTarget{
		WorkspaceID:     sess.WorkspaceID,
		SandboxID:       sess.SandboxID,
		NativeSessionID: sess.ActiveNativeSessionID,
		TaskRefs:        taskRefs,
	}, nil
}

// ListTurns lists turns for a conversation.
func (m *Manager) ListTurns(ctx context.Context, workspaceID, conversationID string) ([]contract.Turn, error) {
	if _, err := m.loadAuthorized(ctx, workspaceID, conversationID); err != nil {
		return nil, err
	}
	turns, err := m.store.ListTurns(ctx, conversationID)
	if err != nil {
		return nil, fmt.Errorf("list turns: %w", err)
	}
	return turns, nil
}

// ListItems returns PostgreSQL snapshots overlaid with live Redis in-progress content (§7.3).
func (m *Manager) ListItems(ctx context.Context, workspaceID, conversationID, turnID string) ([]contract.TurnItem, error) {
	if _, err := m.loadAuthorized(ctx, workspaceID, conversationID); err != nil {
		return nil, err
	}
	items, err := m.store.ListItems(ctx, conversationID, turnID)
	if err != nil {
		return nil, fmt.Errorf("list items: %w", err)
	}
	return m.overlayStreamState(ctx, conversationID, items), nil
}

// GetItem fetches one item overlaid with live Redis in-progress content (§7.3, §7.4).
func (m *Manager) GetItem(ctx context.Context, workspaceID, conversationID, itemID string) (contract.TurnItem, error) {
	if _, err := m.loadAuthorized(ctx, workspaceID, conversationID); err != nil {
		return contract.TurnItem{}, err
	}
	item, err := m.store.GetItem(ctx, conversationID, itemID)
	if err != nil {
		if errors.Is(err, ErrRecordNotFound) {
			return contract.TurnItem{}, fmt.Errorf("get item: %w", contract.ErrNotFound)
		}
		return contract.TurnItem{}, fmt.Errorf("get item: %w", err)
	}
	overlaid := m.overlayStreamState(ctx, conversationID, []contract.TurnItem{item})
	return overlaid[0], nil
}

// ListEvents returns durable conversation events after afterSeq.
func (m *Manager) ListEvents(ctx context.Context, workspaceID, conversationID string, afterSeq int64, limit int) ([]contract.Event, error) {
	if _, err := m.loadAuthorized(ctx, workspaceID, conversationID); err != nil {
		return nil, err
	}
	if limit <= 0 || limit > 500 {
		limit = 200
	}
	events, err := m.store.ListEvents(ctx, conversationID, afterSeq, limit)
	if err != nil {
		return nil, fmt.Errorf("list events: %w", err)
	}
	return events, nil
}

// ResumeQueue unpauses a paused queue and dispatches the next queued submission if idle.
func (m *Manager) ResumeQueue(ctx context.Context, workspaceID, conversationID string) (string, error) {
	sess, err := m.loadAuthorized(ctx, workspaceID, conversationID)
	if err != nil {
		return "", err
	}
	turnID, err := m.ids.NewID()
	if err != nil {
		return "", fmt.Errorf("generate resumed turn id: %w", err)
	}
	startedID, seq, err := m.store.ResumeQueue(ctx, sess.ID, turnID, m.clock.Now().UTC())
	if err != nil {
		return "", fmt.Errorf("resume conversation queue: %w", err)
	}
	if seq > 0 {
		m.publishHint(ctx, sess.WorkspaceID, sess.ID, seq)
	}
	return startedID, nil
}

// ClearQueue drops all queued (not-yet-running) submissions for a conversation.
func (m *Manager) ClearQueue(ctx context.Context, workspaceID, conversationID string) error {
	if _, err := m.loadAuthorized(ctx, workspaceID, conversationID); err != nil {
		return err
	}
	if err := m.store.ClearQueue(ctx, conversationID); err != nil {
		return fmt.Errorf("clear conversation queue: %w", err)
	}
	return nil
}

// SetProviderPermission saves the user's default permission mode for a provider.
func (m *Manager) SetProviderPermission(ctx context.Context, workspaceID, userID, provider, mode string) error {
	if workspaceID == "" || userID == "" || provider == "" || mode == "" {
		return fmt.Errorf("set provider permission: %w", contract.ErrInvalidArgument)
	}
	if err := m.store.SetProviderPermission(ctx, workspaceID, userID, provider, mode); err != nil {
		return fmt.Errorf("persist provider permission: %w", err)
	}
	return nil
}

// PrepareTurnDispatch prepares native session selection, handoff context, and built-in router launch config (§7.1, §7.6).
func (m *Manager) PrepareTurnDispatch(ctx context.Context, conversationID, turnID string) (contract.TurnDispatchPlan, error) {
	sess, err := m.store.GetSession(ctx, conversationID)
	if err != nil {
		return contract.TurnDispatchPlan{}, fmt.Errorf("load session for dispatch: %w", err)
	}
	turn, err := m.store.GetTurn(ctx, turnID)
	if err != nil {
		return contract.TurnDispatchPlan{}, fmt.Errorf("load turn for dispatch: %w", err)
	}
	if turn.Status != contract.TurnStatusRunning {
		return contract.TurnDispatchPlan{}, fmt.Errorf("turn %s is %s: %w", turnID, turn.Status, contract.ErrNoRunningTurn)
	}

	nativeID, nativeRef, retiredID, handoff, err := m.resolveTurnNative(ctx, &sess, &turn)
	if err != nil {
		return contract.TurnDispatchPlan{}, err
	}
	promptText := m.latestUserPrompt(ctx, sess.ID)

	return contract.TurnDispatchPlan{
		WorkspaceID:     sess.WorkspaceID,
		SandboxID:       sess.SandboxID,
		ConversationID:  sess.ID,
		TurnID:          turn.ID,
		NativeSessionID: nativeID,
		NeedOpen:        true,
		RetiredNativeID: retiredID,
		Provider:        sess.Provider,
		Cwd:             sess.Cwd,
		Model:           sess.Model,
		ReasoningEffort: sess.ReasoningEffort,
		Speed:           sess.Speed,
		PermissionMode:  sess.PermissionMode,
		NativeRef:       nativeRef,
		Text:            promptText,
		Instructions:    contract.RouterInstructions,
		HandoffContext:  handoff,
	}, nil
}

// RecordTurnDispatched stores the executor instance_id that accepted Send (§7.2).
func (m *Manager) RecordTurnDispatched(ctx context.Context, _, turnID, instanceID string) error {
	if instanceID == "" {
		return nil
	}
	if err := m.store.RecordTurnInstance(ctx, turnID, instanceID); err != nil {
		return fmt.Errorf("record turn instance: %w", err)
	}
	return nil
}

// FailTurnDispatch records a permanent dispatch failure and advances the queue if unpaused.
func (m *Manager) FailTurnDispatch(ctx context.Context, conversationID, turnID string, errorCode int64, errorMsg string) error {
	sess, err := m.store.GetSession(ctx, conversationID)
	if err != nil {
		return fmt.Errorf("load session for failed dispatch: %w", err)
	}
	nextTurnID, err := m.ids.NewID()
	if err != nil {
		return fmt.Errorf("generate next turn id: %w", err)
	}
	seq, err := m.store.FailTurnAndAdvance(ctx, conversationID, turnID, errorCode, errorMsg, nextTurnID, m.clock.Now().UTC())
	if err != nil {
		return fmt.Errorf("fail turn dispatch: %w", err)
	}
	if seq > 0 {
		m.publishHint(ctx, sess.WorkspaceID, sess.ID, seq)
	}
	return nil
}

// PrepareTitleGeneration checks if a conversation still needs an auto-generated title (§7.1).
func (m *Manager) PrepareTitleGeneration(ctx context.Context, conversationID string) (contract.TitlePlan, error) {
	sess, err := m.store.GetSession(ctx, conversationID)
	if err != nil {
		return contract.TitlePlan{}, fmt.Errorf("load session for title: %w", err)
	}
	if sess.TitleState != contract.TitleStatePending || sess.Title != "" {
		return contract.TitlePlan{Needed: false}, nil
	}
	claimed, err := m.store.MarkTitleGenerating(ctx, conversationID)
	if err != nil {
		return contract.TitlePlan{Needed: false}, fmt.Errorf("claim title generation: %w", err)
	}
	if !claimed {
		return contract.TitlePlan{Needed: false}, nil
	}
	prompt, err := m.store.FirstUserMessageText(ctx, conversationID)
	if err != nil {
		return contract.TitlePlan{Needed: false}, fmt.Errorf("load first user prompt: %w", err)
	}
	if strings.TrimSpace(prompt) == "" {
		return contract.TitlePlan{Needed: false}, nil
	}
	return contract.TitlePlan{
		Needed:         true,
		WorkspaceID:    sess.WorkspaceID,
		SandboxID:      sess.SandboxID,
		ConversationID: sess.ID,
		Provider:       sess.Provider,
		Model:          sess.Model,
		PromptText:     prompt,
	}, nil
}

// ApplyGeneratedTitle stores a synthesized title and publishes a hint push.
func (m *Manager) ApplyGeneratedTitle(ctx context.Context, conversationID, title string) error {
	title = strings.TrimSpace(title)
	if title == "" {
		return nil
	}
	sess, err := m.store.GetSession(ctx, conversationID)
	if err != nil {
		return fmt.Errorf("load session for apply title: %w", err)
	}
	seq, err := m.store.ApplyGeneratedTitle(ctx, conversationID, title, m.clock.Now().UTC())
	if err != nil {
		return fmt.Errorf("apply generated title: %w", err)
	}
	if seq > 0 {
		m.publishHint(ctx, sess.WorkspaceID, sess.ID, seq)
	}
	return nil
}

// PurgeExpiredEvents deletes durable change-log events older than EventRetention (24h, §7.3).
func (m *Manager) PurgeExpiredEvents(ctx context.Context) (int64, error) {
	cutoff := m.clock.Now().UTC().Add(-contract.EventRetention)
	n, err := m.store.PurgeEventsBefore(ctx, cutoff)
	if err != nil {
		return 0, fmt.Errorf("purge expired events: %w", err)
	}
	return n, nil
}

func (m *Manager) loadAuthorized(ctx context.Context, workspaceID, conversationID string) (contract.Conversation, error) {
	if conversationID == "" {
		return contract.Conversation{}, fmt.Errorf("load conversation: %w", contract.ErrInvalidArgument)
	}
	sess, err := m.store.GetSession(ctx, conversationID)
	if err != nil {
		if errors.Is(err, ErrRecordNotFound) {
			return contract.Conversation{}, fmt.Errorf("load conversation: %w", contract.ErrNotFound.With("conversation_id", conversationID))
		}
		return contract.Conversation{}, fmt.Errorf("get conversation: %w", err)
	}
	if workspaceID != "" && sess.WorkspaceID != workspaceID {
		return contract.Conversation{}, fmt.Errorf("authorize conversation: %w", contract.ErrPermissionDenied.With("conversation_id", conversationID))
	}
	return sess, nil
}

func (m *Manager) overlayStreamState(ctx context.Context, conversationID string, items []contract.TurnItem) []contract.TurnItem {
	if m.stream == nil || len(items) == 0 {
		return items
	}
	var ids []string
	for i := range items {
		if items[i].Status == contract.ItemStatusInProgress {
			ids = append(ids, items[i].ItemID)
		}
	}
	if len(ids) == 0 {
		return items
	}
	live, err := m.stream.ReadItems(ctx, conversationID, ids)
	if err != nil || len(live) == 0 {
		return items
	}
	for i := range items {
		if items[i].Status != contract.ItemStatusInProgress {
			continue
		}
		acc, ok := live[items[i].ItemID]
		if !ok {
			continue
		}
		items[i].PayloadJSON = MergeStreamedPayload(items[i].PayloadJSON, acc)
	}
	return items
}

func (m *Manager) publishHint(ctx context.Context, workspaceID, conversationID string, seq int64) {
	if m.pusher == nil || seq <= 0 {
		return
	}
	if err := m.pusher.PublishHint(ctx, PushHint{
		WorkspaceID:    workspaceID,
		ConversationID: conversationID,
		Seq:            seq,
	}); err != nil {
		m.logger.WarnContext(ctx, "publish conversation hint failed", "conversation_id", conversationID, "seq", seq, "error", err)
	}
}

func (m *Manager) resolveTurnNative(
	ctx context.Context,
	sess *contract.Conversation,
	turn *contract.Turn,
) (nativeID, nativeRef, retiredID, handoff string, err error) {
	var active *NativeRecord
	if sess.ActiveNativeSessionID != "" {
		if rec, nErr := m.store.GetNativeSession(ctx, sess.ActiveNativeSessionID); nErr == nil {
			active = &rec
		}
	}
	choice := ChooseNative(active, sess.Provider, "")
	if choice.Keep && active != nil {
		if turn.NativeSessionID == "" {
			if _, _, err = m.store.PrepareTurnNative(ctx, sess.ID, turn.ID, active.ID, sess.Provider, "", false, "", m.clock.Now().UTC()); err != nil {
				return "", "", "", "", fmt.Errorf("bind existing native session: %w", err)
			}
		}
		return active.ID, active.NativeRef, "", "", nil
	}

	newNativeID, idErr := m.ids.NewID()
	if idErr != nil {
		return "", "", "", "", fmt.Errorf("generate native session id: %w", idErr)
	}
	nativeID, retiredID, err = m.store.PrepareTurnNative(ctx, sess.ID, turn.ID, newNativeID, sess.Provider, "", choice.Retire, choice.Reason, m.clock.Now().UTC())
	if err != nil {
		return "", "", "", "", fmt.Errorf("prepare native session: %w", err)
	}
	if choice.Handoff {
		if lines, hErr := m.store.ListHistoryLines(ctx, sess.ID, HistoryMessageLimit+1); hErr == nil {
			handoff = BuildHandoffContext(lines)
		}
	}
	return nativeID, "", retiredID, handoff, nil
}

func (m *Manager) latestUserPrompt(ctx context.Context, sessionID string) string {
	promptText, err := m.store.FirstUserMessageText(ctx, sessionID)
	if err != nil {
		promptText = ""
	}
	lines, lErr := m.store.ListHistoryLines(ctx, sessionID, 2)
	if lErr != nil {
		return promptText
	}
	for _, line := range slices.Backward(lines) {
		if line.Role == "user" {
			return line.Text
		}
	}
	return promptText
}

// MergeStreamedPayload overlays accumulated Redis text/output onto a JSON item payload (keepStreamed, §7.3).
func MergeStreamedPayload(baseJSON string, acc InProgressItem) string {
	src := baseJSON
	if acc.LatestItem != "" {
		src = acc.LatestItem
	}
	var obj map[string]any
	if err := json.Unmarshal([]byte(src), &obj); err != nil || obj == nil {
		obj = make(map[string]any)
	}
	if acc.Text != "" {
		obj["text"] = acc.Text
	}
	if acc.Output != "" {
		obj["output"] = acc.Output
	}
	raw, err := json.Marshal(obj)
	if err != nil {
		return baseJSON
	}
	return string(raw)
}
