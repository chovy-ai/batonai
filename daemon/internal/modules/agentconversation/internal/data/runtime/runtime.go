// Package runtime adapts infra/agentrun, credentials, httpserver, and stream for agentconversation.
package runtime

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/infra/credential"
	"github.com/chovy-ai/batonai/daemon/internal/infra/httpserver"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/branch"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/conversation"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/delegation"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/importer"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/queue"
)

const (
	delegationServer       = "batonai_delegation"
	delegationInstructions = `Use the batonai_delegation MCP tools for every request to start a subagent or delegate work. BatonAI creates a child conversation the user can open. Treat requests for a Codex, Claude Code, or Antigravity subagent as a request for a BatonAI child conversation with that provider. If the tools are not loaded yet, search for delegation_create by name.
- delegation_targets lists the providers and models you can use.
- delegation_create starts a child conversation in the same working directory and returns its conversation_id at once. Use provider "codex" for Codex, "claude" for Claude Code, and "antigravity" for Antigravity.
- delegation_read and delegation_cancel take that conversation_id.
After delegating, finish your turn. Do not poll or wait for the child. When it finishes, a new message arrives with its result attached; review the result then. A child cannot delegate further.`
)

// Gateway implements all runtime ports required by agentconversation biz subdomains.
type Gateway struct {
	agents      agentrun.Service
	credentials credential.Service
	listener    httpserver.Server
	executable  string
}

var (
	_ conversation.Runtime = (*Gateway)(nil)
	_ queue.Runtime        = (*Gateway)(nil)
	_ branch.Runtime       = (*Gateway)(nil)
	_ delegation.Runtime   = (*Gateway)(nil)
	_ importer.Runtime     = (*Gateway)(nil)
)

// NewGateway constructs a runtime Gateway backed by infra services.
func NewGateway(agents agentrun.Service, credentials credential.Service, listener httpserver.Server, executable string) *Gateway {
	return &Gateway{agents: agents, credentials: credentials, listener: listener, executable: executable}
}

// Create allocates a persisted runtime session owned by agentconversation.
func (g *Gateway) Create(ctx context.Context, in *conversation.RuntimeCreateInput) (conversation.RuntimeSession, error) {
	session, err := g.agents.Create(ctx, &agentrun.CreateInput{
		Owner:    agentrun.Owner{Kind: conversation.OwnerKind, ID: in.ConversationID},
		Provider: in.Provider, Cwd: in.Cwd, Settings: in.Settings,
	})
	if err != nil {
		return conversation.RuntimeSession{}, fmt.Errorf("create runtime session: %w", err)
	}
	return toRuntimeSession(&session), nil
}

// Get reads a single runtime session by ID.
func (g *Gateway) Get(ctx context.Context, sessionID string) (conversation.RuntimeSession, error) {
	session, err := g.agents.Get(ctx, sessionID)
	if err != nil {
		return conversation.RuntimeSession{}, fmt.Errorf("get runtime session: %w", err)
	}
	return toRuntimeSession(&session), nil
}

// GetMany reads multiple runtime sessions by ID.
func (g *Gateway) GetMany(ctx context.Context, sessionIDs []string) ([]conversation.RuntimeSession, error) {
	sessions, err := g.agents.GetMany(ctx, sessionIDs)
	if err != nil {
		return nil, fmt.Errorf("get runtime sessions: %w", err)
	}
	out := make([]conversation.RuntimeSession, 0, len(sessions))
	for i := range sessions {
		out = append(out, toRuntimeSession(&sessions[i]))
	}
	return out, nil
}

// ListTurns reads a page of persisted turn contents.
func (g *Gateway) ListTurns(ctx context.Context, sessionID string, before int64, limit int32) (contract.TurnPage, error) {
	page, err := g.agents.ListTurns(ctx, sessionID, before, limit)
	if err != nil {
		return contract.TurnPage{}, fmt.Errorf("list runtime turns: %w", err)
	}
	return page, nil
}

// TurnNavigation reads the turn directory and optional transcript slice.
func (g *Gateway) TurnNavigation(ctx context.Context, sessionID string, query contract.TurnNavigationQuery) (contract.TurnNavigationPage, error) {
	page, err := g.agents.TurnNavigation(ctx, sessionID, query)
	if err != nil {
		return contract.TurnNavigationPage{}, fmt.Errorf("read runtime turn navigation: %w", err)
	}
	return page, nil
}

// ListEvents reads persisted events after a cursor.
func (g *Gateway) ListEvents(ctx context.Context, sessionID string, after int64, limit int32) (contract.EventPage, error) {
	page, err := g.agents.ListEvents(ctx, sessionID, after, limit)
	if err != nil {
		return contract.EventPage{}, fmt.Errorf("list runtime events: %w", err)
	}
	return page, nil
}

// ListResources reads persisted resource entries for a session.
func (g *Gateway) ListResources(ctx context.Context, sessionID string, before int64, limit int32) (contract.ResourcePage, error) {
	page, err := g.agents.ListResources(ctx, sessionID, before, limit)
	if err != nil {
		return contract.ResourcePage{}, fmt.Errorf("list runtime resources: %w", err)
	}
	return page, nil
}

// ReadChange reads one persisted file change diff.
func (g *Gateway) ReadChange(ctx context.Context, sessionID string, seq int64, index int32) (contract.WorkspaceChange, error) {
	change, err := g.agents.ReadChange(ctx, sessionID, seq, index)
	if err != nil {
		return contract.WorkspaceChange{}, fmt.Errorf("read runtime change: %w", err)
	}
	return change, nil
}

// ReadUsage reads context token usage and account quota windows.
func (g *Gateway) ReadUsage(ctx context.Context, provider contract.Provider, sessionID string, force bool) (contract.ProviderUsage, error) {
	usage, err := g.agents.ReadUsage(ctx, provider, sessionID, force)
	if err != nil {
		return contract.ProviderUsage{}, fmt.Errorf("read runtime usage: %w", err)
	}
	return usage, nil
}

// ReferenceMessages captures bounded message history through turnID.
func (g *Gateway) ReferenceMessages(ctx context.Context, sessionID, turnID string) (contract.ReferenceHistory, error) {
	history, err := g.agents.ReferenceMessages(ctx, sessionID, turnID)
	if err != nil {
		return contract.ReferenceHistory{}, fmt.Errorf("read runtime reference messages: %w", err)
	}
	return history, nil
}

// Append writes conversation-owned events onto the session stream.
func (g *Gateway) Append(ctx context.Context, sessionID string, events []conversation.RuntimeAppendEvent) ([]contract.Event, error) {
	raw := make([]agentrun.AppendEvent, 0, len(events))
	for _, ev := range events {
		raw = append(raw, agentrun.AppendEvent{Type: ev.Type, Payload: ev.Payload})
	}
	written, err := g.agents.Append(ctx, sessionID, raw)
	if err != nil {
		return nil, fmt.Errorf("append runtime events: %w", err)
	}
	return written, nil
}

// ApplyPermission sends a permission change to an active live session.
func (g *Gateway) ApplyPermission(ctx context.Context, sessionID string, mode contract.PermissionMode) error {
	if err := g.agents.ApplyPermission(ctx, sessionID, mode); err != nil {
		return fmt.Errorf("apply runtime permission: %w", err)
	}
	return nil
}

// UpdateSettings updates persisted session settings.
func (g *Gateway) UpdateSettings(ctx context.Context, sessionID string, patch contract.SettingsPatch) (contract.Settings, contract.SettingsPatch, error) {
	session, changed, err := g.agents.UpdateSettings(ctx, sessionID, patch)
	if err != nil {
		return contract.Settings{}, contract.SettingsPatch{}, fmt.Errorf("update runtime settings: %w", err)
	}
	return session.Settings, changed, nil
}

// SetCwd updates the session working directory and translates ErrStarted into contract.ErrDirectoryLocked.
func (g *Gateway) SetCwd(ctx context.Context, sessionID, cwd string) (bool, error) {
	changed, err := g.agents.SetCwd(ctx, sessionID, cwd)
	if errors.Is(err, agentrun.ErrStarted) {
		return false, contract.ErrDirectoryLocked
	}
	if err != nil {
		return false, fmt.Errorf("set runtime cwd: %w", err)
	}
	return changed, nil
}

// StopBackgroundTasks stops provider background jobs for sessionID.
func (g *Gateway) StopBackgroundTasks(ctx context.Context, sessionID string) error {
	if err := g.agents.StopBackgroundTasks(ctx, sessionID); err != nil {
		return fmt.Errorf("stop runtime background tasks: %w", err)
	}
	return nil
}

// Delete removes the runtime session and returns its post-commit provider close followup.
func (g *Gateway) Delete(ctx context.Context, sessionID string) (conversation.Followup, error) {
	followup, err := g.agents.Delete(ctx, sessionID)
	if err != nil {
		return nil, fmt.Errorf("delete runtime session: %w", err)
	}
	return wrapFollowup(followup), nil
}

// ScheduleTitle queues background automatic title generation for a session.
func (g *Gateway) ScheduleTitle(ctx context.Context, job *conversation.RuntimeTitleJob) {
	g.agents.ScheduleTitle(ctx, &agentrun.TitleJob{
		SessionID: job.SessionID,
		Eligible:  job.Eligible,
		Complete:  job.Complete,
	})
}

// Send opens a new provider turn with optional delegation MCP launch wiring.
func (g *Gateway) Send(ctx context.Context, sessionID string, in *queue.RuntimeSendInput) (queue.RuntimeSendResult, error) {
	result, err := g.agents.Send(ctx, sessionID, &agentrun.SessionInput{
		Text: in.Text, Files: in.Files, Paths: in.Paths, SubmissionID: in.SubmissionID, Kind: in.Kind,
		ResumesInteractions: in.ResumesInteractions, ResetSettings: in.ResetSettings, Context: in.Context,
		ReferencePrefix: in.ReferencePrefix, PromptPrefix: in.PromptPrefix, ObserveWorkspace: in.ObserveWorkspace,
		Launch: g.buildLaunch(in.Launch),
	})
	if err != nil {
		return queue.RuntimeSendResult{}, fmt.Errorf("send runtime turn: %w", err)
	}
	return queue.RuntimeSendResult{
		Turn: result.Turn, Message: result.Message, Events: result.Events, Followup: wrapFollowup(result.Followup),
	}, nil
}

// Compact opens a provider maintenance compaction turn with the conversation's normal launch config.
func (g *Gateway) Compact(ctx context.Context, sessionID string, launch conversation.LaunchSpec) (queue.RuntimeSendResult, error) {
	result, err := g.agents.Send(ctx, sessionID, &agentrun.SessionInput{
		Text: "/compact", Compact: true, Launch: g.buildLaunch(launch),
	})
	if err != nil {
		return queue.RuntimeSendResult{}, fmt.Errorf("compact runtime session: %w", err)
	}
	return queue.RuntimeSendResult{
		Turn: result.Turn, Message: result.Message, Events: result.Events, Followup: wrapFollowup(result.Followup),
	}, nil
}

// Steer sends steering input to a running turn.
func (g *Gateway) Steer(ctx context.Context, sessionID, turnID string, in *queue.RuntimeSteerInput) (contract.Message, error) {
	msg, err := g.agents.Steer(ctx, sessionID, turnID, &agentrun.SessionInput{
		Text: in.Text, Files: in.Files, Paths: in.Paths, PromptPrefix: in.PromptPrefix,
	})
	if err != nil {
		return contract.Message{}, fmt.Errorf("steer runtime turn: %w", err)
	}
	return msg, nil
}

// Interrupt records a turn interruption and returns the post-commit delivery followup.
func (g *Gateway) Interrupt(ctx context.Context, sessionID, turnID string, stopDelegations bool) (conversation.Followup, error) {
	followup, err := g.agents.Interrupt(ctx, sessionID, turnID, stopDelegations)
	if err != nil {
		return nil, fmt.Errorf("interrupt runtime turn: %w", err)
	}
	return wrapFollowup(followup), nil
}

// Answer decodes and submits an interaction answer, translating runtime errors into contract errors.
func (g *Gateway) Answer(ctx context.Context, sessionID, interactionID string, status contract.InteractionStatus, jsonAnswer string) (queue.RuntimeAnswerResult, error) {
	response := agentrun.Response{Status: status}
	if err := json.Unmarshal([]byte(jsonAnswer), &response); err != nil {
		return queue.RuntimeAnswerResult{}, fmt.Errorf("decode interaction answer: %w: %w", contract.ErrInvalidAnswer, err)
	}
	result, err := g.agents.Answer(ctx, sessionID, interactionID, response)
	switch {
	case errors.Is(err, agentrun.ErrInteractionClosed):
		return queue.RuntimeAnswerResult{}, contract.ErrInteractionNotPending
	case errors.Is(err, agentrun.ErrInvalidResponse):
		return queue.RuntimeAnswerResult{}, contract.ErrInvalidAnswer
	case err != nil:
		return queue.RuntimeAnswerResult{}, fmt.Errorf("answer runtime interaction: %w", err)
	}
	return queue.RuntimeAnswerResult{
		Events:               result.Events,
		Followup:             wrapFollowup(result.Followup),
		DetachedInteractions: result.DetachedInteractions,
	}, nil
}

// ListRecoverable lists all agentconversation runtime sessions requiring startup recovery.
func (g *Gateway) ListRecoverable(ctx context.Context) ([]conversation.RuntimeSession, error) {
	sessions, err := g.agents.ListRecoverable(ctx, conversation.OwnerKind)
	if err != nil {
		return nil, fmt.Errorf("list recoverable runtime sessions: %w", err)
	}
	out := make([]conversation.RuntimeSession, 0, len(sessions))
	for i := range sessions {
		out = append(out, toRuntimeSession(&sessions[i]))
	}
	return out, nil
}

// Recover settles an interrupted runtime session inside the owner transaction.
func (g *Gateway) Recover(ctx context.Context, sessionID string) ([]contract.Event, error) {
	events, err := g.agents.Recover(ctx, sessionID)
	if err != nil {
		return nil, fmt.Errorf("recover runtime session: %w", err)
	}
	return events, nil
}

// SettleDelegations settles delegation entries whose children finished before a restart.
func (g *Gateway) SettleDelegations(ctx context.Context) error {
	if err := g.agents.SettleDelegations(ctx); err != nil {
		return fmt.Errorf("settle runtime delegations: %w", err)
	}
	return nil
}

// Fork creates a native provider branch and invokes save inside agentrun's transaction.
func (g *Gateway) Fork(ctx context.Context, conversationID, sourceSessionID, throughTurnID string, save func(context.Context, *branch.ForkResult) error) error {
	if err := g.agents.Fork(ctx, &agentrun.ForkInput{
		Owner: agentrun.Owner{Kind: conversation.OwnerKind, ID: conversationID}, SourceID: sourceSessionID, ThroughTurnID: throughTurnID,
	}, func(ctx context.Context, fork *agentrun.ForkResult) error {
		return save(ctx, &branch.ForkResult{
			Session:      toRuntimeSession(&fork.Session),
			SourceTurnID: fork.SourceTurnID,
			LastPrompt:   fork.LastPrompt,
		})
	}); err != nil {
		return fmt.Errorf("fork runtime session: %w", err)
	}
	return nil
}

// Models lists available models for a provider.
func (g *Gateway) Models(ctx context.Context, provider contract.Provider) ([]contract.Model, error) {
	models, err := g.agents.Models(ctx, provider)
	if err != nil {
		return nil, fmt.Errorf("list runtime models: %w", err)
	}
	return models, nil
}

// CreateChild creates a delegated child runtime session linked to its parent session.
func (g *Gateway) CreateChild(ctx context.Context, in *delegation.CreateChildInput) (delegation.CreateChildResult, error) {
	created, err := g.agents.CreateChild(ctx, &agentrun.CreateInput{
		Owner:    agentrun.Owner{Kind: conversation.OwnerKind, ID: in.ChildID},
		Provider: in.Provider, Cwd: in.Cwd, Settings: in.Settings,
		Parent: &agentrun.ParentInput{SessionID: in.ParentSessionID, Title: in.Title},
	})
	if errors.Is(err, agentrun.ErrNoRunningTurn) || errors.Is(err, agentrun.ErrInvalid) {
		return delegation.CreateChildResult{}, fmt.Errorf("create delegated runtime session: %w: %w", contract.ErrDelegationNotAllowed, err)
	}
	if err != nil {
		return delegation.CreateChildResult{}, fmt.Errorf("create delegated runtime session: %w", err)
	}
	return delegation.CreateChildResult{
		Session:      toRuntimeSession(&created.Session),
		ParentEvents: created.ParentEvents,
	}, nil
}

// CancelChild cancels a delegated child's task turn on behalf of its parent.
func (g *Gateway) CancelChild(ctx context.Context, parentSessionID, childSessionID string) (conversation.Followup, error) {
	followup, err := g.agents.CancelChild(ctx, parentSessionID, childSessionID)
	if err != nil {
		return nil, fmt.Errorf("cancel delegated runtime session: %w", err)
	}
	return wrapFollowup(followup), nil
}

// ListHistory discovers provider-native history candidates.
func (g *Gateway) ListHistory(ctx context.Context, provider contract.Provider, cursor string) (importer.HistoryPage, error) {
	page, err := g.agents.ListHistory(ctx, provider, cursor)
	if err != nil {
		return importer.HistoryPage{}, fmt.Errorf("list runtime native history: %w", err)
	}
	candidates := make([]contract.ImportCandidate, 0, len(page.Sessions))
	for i := range page.Sessions {
		candidates = append(candidates, contract.ImportCandidate{NativeCandidate: page.Sessions[i]})
	}
	return importer.HistoryPage{Candidates: candidates, NextCursor: page.NextCursor}, nil
}

// Import imports one provider-native session and invokes save inside agentrun's transaction.
func (g *Gateway) Import(ctx context.Context, conversationID string, provider contract.Provider, sourceID string, save func(context.Context, *importer.ImportResult) error) error {
	if err := g.agents.Import(ctx, &agentrun.ImportInput{
		Owner: agentrun.Owner{Kind: conversation.OwnerKind, ID: conversationID}, Provider: provider, SourceID: sourceID,
	}, func(ctx context.Context, res *agentrun.ImportResult) error {
		return save(ctx, &importer.ImportResult{
			Session:    toRuntimeSession(&res.Session),
			Provider:   res.Source.Provider,
			SourceID:   res.Source.ID,
			Title:      res.Source.Title,
			LastPrompt: res.LastPrompt,
			CreatedAt:  res.Source.CreatedAt,
		})
	}); err != nil {
		return fmt.Errorf("import runtime native session: %w", err)
	}
	return nil
}

func (g *Gateway) buildLaunch(spec conversation.LaunchSpec) *agentrun.Launch {
	launch := &agentrun.Launch{
		Instructions:           spec.BaseInstructions,
		DisableNativeSubagents: true,
	}
	if !spec.EnableDelegation {
		return launch
	}
	addr := g.listener.Addr()
	fingerprint, _ := g.listener.Certificate()
	tools := []string{"delegation_targets", "delegation_create", "delegation_read", "delegation_cancel"}
	for i, tool := range tools {
		tools[i] = "mcp__" + delegationServer + "__" + tool
	}
	if launch.Instructions != "" {
		launch.Instructions += "\n\n"
	}
	launch.Instructions += delegationInstructions
	launch.MCPServers = []agentrun.MCPServer{{
		Name: delegationServer, Command: g.executable, Args: []string{"mcp", "delegation"},
		Env: map[string]string{
			"BATONAI_ENDPOINT": "https://" + addr.String(), "BATONAI_CERT_SHA256": fingerprint,
			"BATONAI_CONVERSATION": spec.ConversationID, "BATONAI_TOKEN": g.credentials.Sign(delegation.TokenPrefix + spec.ConversationID),
		},
	}}
	launch.AllowedTools = tools
	return launch
}

func toRuntimeSession(s *agentrun.Session) conversation.RuntimeSession {
	return conversation.RuntimeSession{
		ID:                  s.ID,
		OwnerID:             s.Owner.ID,
		Provider:            s.Provider,
		Cwd:                 s.Cwd,
		Settings:            s.Settings,
		Instructions:        s.Instructions,
		ActiveTurnID:        s.ActiveTurnID,
		HasNativeState:      s.HasNativeState,
		LastSeq:             s.LastSeq,
		PendingInteractions: s.PendingInteractions,
		BackgroundTasks:     s.BackgroundTasks,
		RunningDelegations:  s.RunningDelegations,
	}
}

func wrapFollowup(f agentrun.Followup) conversation.Followup {
	if f == nil {
		return nil
	}
	return conversation.Followup(f)
}
