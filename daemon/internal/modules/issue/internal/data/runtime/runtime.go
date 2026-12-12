package runtime

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"maps"
	"path/filepath"
	"slices"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/infra/credential"
	"github.com/chovy-ai/batonai/daemon/internal/infra/httpserver"
	"github.com/chovy-ai/batonai/daemon/internal/modules/issue/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/issue/internal/biz/execution"
	"github.com/chovy-ai/batonai/daemon/internal/shared/home"
)

const (
	ownerKind      = "issue"
	issueMCPServer = "batonai_issue"
)

// Gateway adapts infra/agentrun, infra/credential, and infra/httpserver to execution.RuntimeGateway.
type Gateway struct {
	runtime     agentrun.Service
	credentials credential.Service
	listener    httpserver.Server
	paths       home.Paths
	executable  string
}

var _ execution.RuntimeGateway = (*Gateway)(nil)

// NewGateway constructs a RuntimeGateway for issue task execution.
func NewGateway(
	runtime agentrun.Service,
	credentials credential.Service,
	listener httpserver.Server,
	paths home.Paths,
	executable string,
) *Gateway {
	return &Gateway{
		runtime:     runtime,
		credentials: credentials,
		listener:    listener,
		paths:       paths,
		executable:  executable,
	}
}

func issueToolSubject(issueID, sessionID string) string {
	return "issue-tool:" + issueID + ":" + sessionID
}

// Create opens a new agentrun session owned by the issue module with per-agent provider home isolation.
func (g *Gateway) Create(
	ctx context.Context,
	issueID, agentID, provider, cwd string,
	cfg *execution.AgentConfig,
) (execution.RuntimeSession, error) {
	// Issue bots default to full_access so autonomous execution never blocks on permission prompts.
	settings := agentrun.Settings{
		PermissionMode: agentrun.PermissionModeFullAccess,
	}
	if cfg != nil {
		settings.Model = cfg.Model
		settings.ReasoningEffort = cfg.ReasoningEffort
		settings.ServiceTier = cfg.ServiceTier
		if cfg.PermissionMode != "" && cfg.PermissionMode != string(agentrun.PermissionModeDefault) {
			settings.PermissionMode = agentrun.PermissionMode(cfg.PermissionMode)
		}
	}
	rt, err := g.runtime.Create(ctx, &agentrun.CreateInput{
		Owner:    agentrun.Owner{Kind: ownerKind, ID: issueID},
		Provider: agentrun.Provider(provider),
		Cwd:      cwd,
		Home:     filepath.Join(g.paths.Data(), "agents", agentID, "home", provider),
		Settings: settings,
	})
	if err != nil {
		return execution.RuntimeSession{}, fmt.Errorf("create issue runtime session: %w", err)
	}
	return fromAgentRun(&rt), nil
}

// Get loads one runtime session by ID.
func (g *Gateway) Get(ctx context.Context, sessionID string) (execution.RuntimeSession, error) {
	rt, err := g.runtime.Get(ctx, sessionID)
	if err != nil {
		return execution.RuntimeSession{}, fmt.Errorf("get issue runtime session %s: %w", sessionID, err)
	}
	return fromAgentRun(&rt), nil
}

// Send opens a new runtime turn with agent launch settings and scoped Issue MCP credentials.
func (g *Gateway) Send(ctx context.Context, sessionID string, in *execution.RuntimeSendInput) (execution.RuntimeSendResult, error) {
	var sessionProvider agentrun.Provider
	if in != nil && in.Launch != nil {
		if rt, err := g.runtime.Get(ctx, sessionID); err == nil {
			sessionProvider = rt.Provider
		}
	}
	sent, err := g.runtime.Send(ctx, sessionID, &agentrun.SessionInput{
		Text:                in.Text,
		Context:             in.Context,
		Files:               in.Files,
		Paths:               in.Paths,
		ResumesInteractions: in.ResumesInteractions,
		Launch:              g.buildLaunch(in.Launch, sessionProvider),
	})
	if err != nil {
		return execution.RuntimeSendResult{}, fmt.Errorf("send issue runtime turn: %w", err)
	}
	startSeq := sent.Session.LastSeq
	if len(sent.Events) > 0 {
		startSeq = sent.Events[0].Seq
	}
	return execution.RuntimeSendResult{
		Session:  fromAgentRun(&sent.Session),
		TurnID:   sent.Turn.ID,
		StartSeq: startSeq,
		Events:   sent.Events,
		Followup: toFollowup(sent.Followup),
	}, nil
}

// Steer appends a user comment to an actively running turn.
func (g *Gateway) Steer(
	ctx context.Context,
	sessionID, turnID string,
	text string,
	files []contract.FileRef,
	paths []contract.PathRef,
) error {
	if _, err := g.runtime.Steer(ctx, sessionID, turnID, &agentrun.SessionInput{
		Text:  text,
		Files: files,
		Paths: paths,
	}); err != nil {
		return fmt.Errorf("steer issue runtime turn: %w", err)
	}
	return nil
}

// IsSteerRaceErr reports whether err indicates the target turn/session already ended or is not running.
func (g *Gateway) IsSteerRaceErr(err error) bool {
	return errors.Is(err, agentrun.ErrNoRunningTurn) || errors.Is(err, agentrun.ErrUnknownSession)
}

// Interrupt interrupts an active runtime turn and returns its post-commit delivery followup.
func (g *Gateway) Interrupt(ctx context.Context, sessionID, turnID string) (execution.Followup, error) {
	followup, err := g.runtime.Interrupt(ctx, sessionID, turnID)
	if err != nil {
		return nil, fmt.Errorf("interrupt issue runtime turn: %w", err)
	}
	return toFollowup(followup), nil
}

// Delete deletes a runtime session and returns its post-commit cleanup followup.
func (g *Gateway) Delete(ctx context.Context, sessionID string) (execution.Followup, error) {
	followup, err := g.runtime.Delete(ctx, sessionID)
	if err != nil {
		return nil, fmt.Errorf("delete issue runtime session %s: %w", sessionID, err)
	}
	return toFollowup(followup), nil
}

// Answer resolves a pending interaction and translates runtime errors into issue contract errors.
func (g *Gateway) Answer(ctx context.Context, sessionID, interactionID, status, answer string) (execution.RuntimeAnswerResult, error) {
	response := agentrun.Response{Status: agentrun.InteractionStatus(status)}
	if answer != "" {
		if err := json.Unmarshal([]byte(answer), &response); err != nil {
			return execution.RuntimeAnswerResult{}, fmt.Errorf("decode issue interaction answer: %w: %w", contract.ErrInvalidAnswer, err)
		}
	}
	result, err := g.runtime.Answer(ctx, sessionID, interactionID, response)
	switch {
	case errors.Is(err, agentrun.ErrInteractionClosed):
		return execution.RuntimeAnswerResult{}, contract.ErrInteractionNotPending
	case errors.Is(err, agentrun.ErrInvalidResponse):
		return execution.RuntimeAnswerResult{}, contract.ErrInvalidAnswer
	case err != nil:
		return execution.RuntimeAnswerResult{}, fmt.Errorf("answer issue runtime interaction: %w", err)
	}
	detached := make([]execution.DetachedInteraction, 0, len(result.DetachedInteractions))
	for i := range result.DetachedInteractions {
		d := &result.DetachedInteractions[i]
		detached = append(detached, execution.DetachedInteraction{
			ID:      d.ID,
			Kind:    string(d.Kind),
			Request: string(d.Request),
			Status:  string(d.Status),
			Answer:  string(d.Answer),
		})
	}
	return execution.RuntimeAnswerResult{
		Events:               result.Events,
		DetachedInteractions: detached,
		Followup:             toFollowup(result.Followup),
	}, nil
}

// ListTurns returns paged turn history for a task's runtime session.
func (g *Gateway) ListTurns(ctx context.Context, sessionID string, beforeIndex int64, limit int32) (contract.TurnPage, error) {
	page, err := g.runtime.ListTurns(ctx, sessionID, beforeIndex, limit)
	if err != nil {
		return contract.TurnPage{}, fmt.Errorf("list issue task turns: %w", err)
	}
	return contract.TurnPage{Turns: page.Turns, HasOlderTurns: page.HasOlderTurns}, nil
}

// ListEvents returns durable events after cursor for a task's runtime session.
func (g *Gateway) ListEvents(ctx context.Context, sessionID string, afterSeq int64, limit int32) (contract.EventPage, error) {
	page, err := g.runtime.ListEvents(ctx, sessionID, afterSeq, limit)
	if err != nil {
		return contract.EventPage{}, fmt.Errorf("list issue task events: %w", err)
	}
	return page, nil
}

// ReadTurn returns one turn's messages, events, and interactions.
func (g *Gateway) ReadTurn(ctx context.Context, sessionID, turnID string) (contract.TurnContent, error) {
	turn, err := g.runtime.ReadTurn(ctx, sessionID, turnID)
	if err != nil {
		return contract.TurnContent{}, fmt.Errorf("read issue task turn: %w", err)
	}
	return turn, nil
}

// ReadChange returns a single file edit from a file_change event item.
func (g *Gateway) ReadChange(ctx context.Context, sessionID string, seq int64, index int32) (contract.FileEdit, error) {
	edit, err := g.runtime.ReadChange(ctx, sessionID, seq, index)
	if err != nil {
		return contract.FileEdit{}, fmt.Errorf("read issue task change: %w", err)
	}
	return edit, nil
}

// ListRecoverable returns issue-owned runtime sessions needing startup recovery.
func (g *Gateway) ListRecoverable(ctx context.Context) ([]execution.RuntimeSession, error) {
	sessions, err := g.runtime.ListRecoverable(ctx, ownerKind)
	if err != nil {
		return nil, fmt.Errorf("list recoverable issue sessions: %w", err)
	}
	out := make([]execution.RuntimeSession, 0, len(sessions))
	for i := range sessions {
		out = append(out, fromAgentRun(&sessions[i]))
	}
	return out, nil
}

// Recover reconciles one interrupted runtime session after daemon restart.
func (g *Gateway) Recover(ctx context.Context, sessionID string) ([]contract.SessionEvent, error) {
	events, err := g.runtime.Recover(ctx, sessionID)
	if err != nil {
		return nil, fmt.Errorf("recover issue runtime session %s: %w", sessionID, err)
	}
	return events, nil
}

// VerifyToolToken checks the HMAC token bound to (issueID, sessionID).
func (g *Gateway) VerifyToolToken(issueID, sessionID, token string) bool {
	if g.credentials == nil || issueID == "" || sessionID == "" || token == "" {
		return false
	}
	return g.credentials.Verify(issueToolSubject(issueID, sessionID), token)
}

// DaemonRestartedCode returns the canonical error code for daemon-restart task interruption.
func (g *Gateway) DaemonRestartedCode() int32 {
	return agentrun.ErrDaemonRestarted.Code()
}

func (g *Gateway) buildLaunch(in *execution.RuntimeLaunch, sessionProvider agentrun.Provider) *agentrun.Launch {
	if in == nil {
		return nil
	}
	servers, allowedTools := g.buildLaunchMCP(in)
	skills := buildLaunchSkills(in.Skills)

	// Pass CustomArgs only when the session's provider matches the agent's current provider.
	var args []string
	if sessionProvider == "" || string(sessionProvider) == in.Provider {
		args = slices.Clone(in.Args)
	}

	return &agentrun.Launch{
		Instructions:          in.Instructions,
		WritableDirs:          slices.Clone(in.MemoryDirs),
		DisableNativeMemory:   in.MemoryAttached,
		Env:                   maps.Clone(in.Env),
		Args:                  args,
		MCPServers:            servers,
		AllowedTools:          allowedTools,
		Skills:                skills,
		DisabledRuntimeSkills: slices.Clone(in.DisabledRuntimeSkills),
	}
}

func (g *Gateway) buildLaunchMCP(in *execution.RuntimeLaunch) ([]agentrun.MCPServer, []string) {
	servers := make([]agentrun.MCPServer, 0, len(in.MCPServers)+2)
	for _, name := range slices.Sorted(maps.Keys(in.MCPServers)) {
		// Prevent user MCPConfig from overriding the built-in batonai_issue MCP server.
		if name == issueMCPServer {
			continue
		}
		srv := in.MCPServers[name]
		servers = append(servers, agentrun.MCPServer{
			Name:    name,
			Command: srv.Command,
			Args:    slices.Clone(srv.Args),
			Env:     maps.Clone(srv.Env),
			URL:     srv.URL,
		})
	}
	if g.listener == nil || !g.listener.Addr().IsValid() || g.credentials == nil || g.executable == "" || in.IssueID == "" || in.SessionID == "" {
		return servers, nil
	}
	addr := g.listener.Addr()
	fingerprint, _ := g.listener.Certificate()
	servers = append(servers, agentrun.MCPServer{
		Name:    issueMCPServer,
		Command: g.executable,
		Args:    []string{"mcp", "issue"},
		Env: map[string]string{
			"BATONAI_ENDPOINT":      "https://" + addr.String(),
			"BATONAI_CERT_SHA256":   fingerprint,
			"BATONAI_ISSUE_ID":      in.IssueID,
			"BATONAI_ISSUE_SESSION": in.SessionID,
			"BATONAI_ISSUE_TOKEN":   g.credentials.Sign(issueToolSubject(in.IssueID, in.SessionID)),
		},
	})
	allowedTools := []string{
		"mcp__batonai_issue__get_issue",
		"mcp__batonai_issue__list_issue_files",
		"mcp__batonai_issue__update_issue_status",
		"mcp__batonai_issue__add_comment",
		"mcp__batonai_issue__list_sub_issues",
		"mcp__batonai_issue__create_sub_issue",
	}
	if in.MemoryAttached {
		servers = append(servers, agentrun.MCPServer{
			Name:    "batonai_memory",
			Command: g.executable,
			Args:    []string{"mcp", "memory"},
			Env: map[string]string{
				"BATONAI_ENDPOINT":       "https://" + addr.String(),
				"BATONAI_CERT_SHA256":    fingerprint,
				"BATONAI_MEMORY_SESSION": in.SessionID,
			},
		})
		allowedTools = append(allowedTools, "mcp__batonai_memory__memory_mark")
	}
	return servers, allowedTools
}

func buildLaunchSkills(in []execution.AgentSkill) []agentrun.Skill {
	skills := make([]agentrun.Skill, 0, len(in))
	for i := range in {
		sk := &in[i]
		files := make([]agentrun.SkillFile, 0, len(sk.Files))
		for _, f := range sk.Files {
			files = append(files, agentrun.SkillFile{Path: f.Path, Content: f.Content})
		}
		skills = append(skills, agentrun.Skill{
			Name:        sk.Name,
			Description: sk.Description,
			Content:     sk.Content,
			Files:       files,
		})
	}
	return skills
}

func fromAgentRun(rt *agentrun.Session) execution.RuntimeSession {
	return execution.RuntimeSession{
		ID:                  rt.ID,
		OwnerID:             rt.Owner.ID,
		Provider:            string(rt.Provider),
		Cwd:                 rt.Cwd,
		ActiveTurnID:        rt.ActiveTurnID,
		LastSeq:             rt.LastSeq,
		PendingInteractions: int(rt.PendingInteractions),
	}
}

func toFollowup(f agentrun.Followup) execution.Followup {
	if f == nil {
		return nil
	}
	return execution.Followup(f)
}
