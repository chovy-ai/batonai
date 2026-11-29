// Package runtime adapts infra/agentrun, credentials, listener, and stream hub to the agent module's biz ports.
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
	"github.com/chovy-ai/batonai/daemon/internal/modules/agent/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agent/internal/biz/definition"
	bizsession "github.com/chovy-ai/batonai/daemon/internal/modules/agent/internal/biz/session"
	bizskill "github.com/chovy-ai/batonai/daemon/internal/modules/agent/internal/biz/skill"
	"github.com/chovy-ai/batonai/daemon/internal/shared/home"
)

const ownerKind = "agent"

// Gateway bridges agent biz ports to infra/agentrun and MCP launch credential assembly.
type Gateway struct {
	runtime     agentrun.Service
	credentials credential.Service
	listener    httpserver.Server
	paths       home.Paths
	executable  string
	tools       contract.ToolLaunch
}

var (
	_ definition.LaunchValidator = (*Gateway)(nil)
	_ bizskill.RuntimeSkillProbe = (*Gateway)(nil)
	_ bizsession.RuntimeGateway  = (*Gateway)(nil)
)

// NewGateway constructs a Gateway around infra/agentrun and MCP endpoint dependencies.
func NewGateway(
	runtime agentrun.Service,
	credentials credential.Service,
	listener httpserver.Server,
	paths home.Paths,
	executable string,
) *Gateway {
	return &Gateway{
		runtime: runtime, credentials: credentials, listener: listener, paths: paths, executable: executable,
	}
}

// ValidateLaunch checks provider-specific CLI args and env overrides.
func (g *Gateway) ValidateLaunch(provider contract.Provider, args []string, env map[string]string) error {
	if err := g.runtime.ValidateLaunch(provider, &agentrun.Launch{Args: args, Env: env}); err != nil {
		return fmt.Errorf("validate provider launch: %w", err)
	}
	return nil
}

// ListRuntimeSkills discovers locally installed skills for the requested provider.
func (g *Gateway) ListRuntimeSkills(ctx context.Context, provider contract.Provider) ([]contract.RuntimeSkill, error) {
	skills, err := g.runtime.RuntimeSkills(ctx, provider)
	if err != nil {
		return nil, fmt.Errorf("runtime skills: %w: %w", agentrun.FailureCode(err), err)
	}
	return skills, nil
}

// Create creates a lazy runtime session owned by the agent module.
func (g *Gateway) Create(ctx context.Context, in *bizsession.CreateRuntimeInput) (bizsession.RuntimeSession, error) {
	input := &agentrun.CreateInput{
		Owner: agentrun.Owner{Kind: ownerKind, ID: in.SessionID}, Provider: in.Provider, Cwd: in.Cwd,
		Home: filepath.Join(g.paths.Data(), "agents", in.AgentID, "home", string(in.Provider)), Settings: in.Settings,
	}
	var rt agentrun.Session
	var err error
	if in.ParentSessionID != "" {
		input.Parent = &agentrun.ParentInput{SessionID: in.ParentSessionID, Title: in.Title}
		child, createErr := g.runtime.CreateChild(ctx, input)
		rt, err = child.Session, createErr
	} else {
		rt, err = g.runtime.Create(ctx, input)
	}
	if err != nil {
		return bizsession.RuntimeSession{}, fmt.Errorf("create runtime session: %w", err)
	}
	return fromAgentRun(&rt), nil
}

// Get reads one runtime session.
func (g *Gateway) Get(ctx context.Context, runtimeSessionID string) (bizsession.RuntimeSession, error) {
	rt, err := g.runtime.Get(ctx, runtimeSessionID)
	if err != nil {
		return bizsession.RuntimeSession{}, fmt.Errorf("get runtime session: %w", err)
	}
	return fromAgentRun(&rt), nil
}

// GetMany reads multiple runtime sessions in one batch.
func (g *Gateway) GetMany(ctx context.Context, runtimeSessionIDs []string) ([]bizsession.RuntimeSession, error) {
	runtimes, err := g.runtime.GetMany(ctx, runtimeSessionIDs)
	if err != nil {
		return nil, fmt.Errorf("get runtime sessions: %w", err)
	}
	out := make([]bizsession.RuntimeSession, 0, len(runtimes))
	for i := range runtimes {
		out = append(out, fromAgentRun(&runtimes[i]))
	}
	return out, nil
}

// ListTurns returns paged turn history for a runtime session.
func (g *Gateway) ListTurns(ctx context.Context, runtimeSessionID string, before int64, limit int32) (contract.TurnPage, error) {
	page, err := g.runtime.ListTurns(ctx, runtimeSessionID, before, limit)
	if err != nil {
		return contract.TurnPage{}, fmt.Errorf("list runtime turns: %w", err)
	}
	return page, nil
}

// ListEvents returns durable events after cursor for a runtime session.
func (g *Gateway) ListEvents(ctx context.Context, runtimeSessionID string, after int64, limit int32) (contract.EventPage, error) {
	page, err := g.runtime.ListEvents(ctx, runtimeSessionID, after, limit)
	if err != nil {
		return contract.EventPage{}, fmt.Errorf("list runtime events: %w", err)
	}
	return page, nil
}

// UpdateSettings applies provider setting changes inside a write transaction.
func (g *Gateway) UpdateSettings(ctx context.Context, runtimeSessionID string, patch contract.SettingsPatch) (bool, error) {
	_, changes, err := g.runtime.UpdateSettings(ctx, runtimeSessionID, patch)
	if err != nil {
		return false, fmt.Errorf("update runtime settings: %w", err)
	}
	return changes != (agentrun.SettingsPatch{}), nil
}

// ApplyPermission validates and applies a permission mode update outside any write transaction.
func (g *Gateway) ApplyPermission(ctx context.Context, runtimeSessionID string, patch contract.SettingsPatch) error {
	rt, err := g.runtime.Get(ctx, runtimeSessionID)
	if err != nil {
		return fmt.Errorf("read settings before applying agent permission: %w", err)
	}
	settings, valid := rt.Settings.WithPatch(patch)
	if !valid {
		return agentrun.ErrInvalidPermission
	}
	if settings.PermissionMode != rt.Settings.PermissionMode {
		if err := g.runtime.ApplyPermission(ctx, runtimeSessionID, settings.PermissionMode); err != nil {
			return fmt.Errorf("apply runtime permission: %w", err)
		}
	}
	return nil
}

// SetCwd updates the session working directory before its first turn.
func (g *Gateway) SetCwd(ctx context.Context, runtimeSessionID, cwd string) (bool, error) {
	changed, err := g.runtime.SetCwd(ctx, runtimeSessionID, cwd)
	if errors.Is(err, agentrun.ErrStarted) {
		return false, contract.ErrDirectoryLocked
	}
	if err != nil {
		return false, fmt.Errorf("set runtime cwd: %w", err)
	}
	return changed, nil
}

// Delete removes the runtime session row and returns its post-commit cleanup followup.
func (g *Gateway) Delete(ctx context.Context, runtimeSessionID string) (bizsession.Followup, error) {
	followup, err := g.runtime.Delete(ctx, runtimeSessionID)
	if err != nil {
		return nil, fmt.Errorf("delete runtime session: %w", err)
	}
	return toFollowup(followup), nil
}

// Steer appends user input to an active turn.
func (g *Gateway) Steer(ctx context.Context, runtimeSessionID, turnID string, in *contract.SessionInput) (contract.Message, error) {
	msg, err := g.runtime.Steer(ctx, runtimeSessionID, turnID, &agentrun.SessionInput{
		Text: in.Text, Files: in.Files, Paths: in.Paths,
	})
	if err != nil {
		return contract.Message{}, fmt.Errorf("steer runtime turn: %w", err)
	}
	return msg, nil
}

// Interrupt interrupts an active turn and returns its post-commit delivery followup.
func (g *Gateway) Interrupt(ctx context.Context, runtimeSessionID, turnID string) (bizsession.Followup, error) {
	followup, err := g.runtime.Interrupt(ctx, runtimeSessionID, turnID)
	if err != nil {
		return nil, fmt.Errorf("interrupt runtime turn: %w", err)
	}
	return toFollowup(followup), nil
}

// Answer resolves a pending interaction and translates runtime errors into contract errors.
func (g *Gateway) Answer(ctx context.Context, runtimeSessionID, interactionID, status, answer string) (bizsession.RuntimeAnswerResult, error) {
	response := agentrun.Response{Status: agentrun.InteractionStatus(status)}
	if err := json.Unmarshal([]byte(answer), &response); err != nil {
		return bizsession.RuntimeAnswerResult{}, fmt.Errorf("decode agent session answer: %w: %w", contract.ErrInvalidAnswer, err)
	}
	result, err := g.runtime.Answer(ctx, runtimeSessionID, interactionID, response)
	switch {
	case errors.Is(err, agentrun.ErrInteractionClosed):
		return bizsession.RuntimeAnswerResult{}, contract.ErrInteractionNotPending
	case errors.Is(err, agentrun.ErrInvalidResponse):
		return bizsession.RuntimeAnswerResult{}, contract.ErrInvalidAnswer
	case err != nil:
		return bizsession.RuntimeAnswerResult{}, fmt.Errorf("answer runtime interaction: %w", err)
	}
	detached := make([]bizsession.DetachedInteraction, 0, len(result.DetachedInteractions))
	for i := range result.DetachedInteractions {
		d := &result.DetachedInteractions[i]
		detached = append(detached, bizsession.DetachedInteraction{
			ID: d.ID, Kind: string(d.Kind), Request: string(d.Request), Status: string(d.Status), Answer: string(d.Answer),
		})
	}
	return bizsession.RuntimeAnswerResult{
		Events:               result.Events,
		DetachedInteractions: detached,
		ResumeText:           result.ResumeText,
		Followup:             toFollowup(result.Followup),
	}, nil
}

// ListRecoverable returns agent-owned runtime sessions needing startup recovery.
func (g *Gateway) ListRecoverable(ctx context.Context) ([]bizsession.RuntimeSession, error) {
	sessions, err := g.runtime.ListRecoverable(ctx, ownerKind)
	if err != nil {
		return nil, fmt.Errorf("list recoverable runtime sessions: %w", err)
	}
	out := make([]bizsession.RuntimeSession, 0, len(sessions))
	for i := range sessions {
		out = append(out, fromAgentRun(&sessions[i]))
	}
	return out, nil
}

// Recover reconciles one interrupted runtime session after restart.
func (g *Gateway) Recover(ctx context.Context, runtimeSessionID string) ([]contract.SessionEvent, error) {
	events, err := g.runtime.Recover(ctx, runtimeSessionID)
	if err != nil {
		return nil, fmt.Errorf("recover runtime session: %w", err)
	}
	return events, nil
}

// ConfigureTools installs composition-time tool settings before serving requests.
func (g *Gateway) ConfigureTools(tools *contract.ToolLaunch) { g.tools = *tools }

func (g *Gateway) buildLaunch(in *bizsession.RuntimeLaunch) *agentrun.Launch {
	if in == nil {
		return nil
	}
	servers := make([]agentrun.MCPServer, 0, len(in.MCPServers)+1)
	for _, name := range slices.Sorted(maps.Keys(in.MCPServers)) {
		server := in.MCPServers[name]
		servers = append(servers, agentrun.MCPServer{
			Name: name, Command: server.Command, Args: server.Args, Env: server.Env, URL: server.URL,
		})
	}
	addr := g.listener.Addr()
	fingerprint, _ := g.listener.Certificate()
	servers = append(servers, agentrun.MCPServer{
		Name:    "batonai_memory",
		Command: g.executable,
		Args:    []string{"mcp", "memory"},
		Env: map[string]string{
			"BATONAI_ENDPOINT":      "https://" + addr.String(),
			"BATONAI_CERT_SHA256":   fingerprint,
			"BATONAI_AGENT_SESSION": in.AgentSessionID,
			"BATONAI_TOKEN":         g.credentials.Sign(in.AgentSessionID),
		},
	})
	skills := make([]agentrun.Skill, 0, len(in.Skills))
	for i := range in.Skills {
		sk := &in.Skills[i]
		files := make([]agentrun.SkillFile, 0, len(sk.Files))
		for _, f := range sk.Files {
			files = append(files, agentrun.SkillFile{Path: f.Path, Content: f.Content})
		}
		skills = append(skills, agentrun.Skill{
			Name: sk.Name, Description: sk.Description, Content: sk.Content, Files: files,
		})
	}
	launch := &agentrun.Launch{
		DisableNativeSubagents: true,
		Instructions:           in.Instructions,
		Env:                    in.Env,
		Args:                   in.Args,
		MCPServers:             servers,
		Skills:                 skills,
		DisabledRuntimeSkills:  in.DisabledRuntimeSkills,
		AllowedTools: []string{
			"mcp__batonai_memory__memory_list",
			"mcp__batonai_memory__memory_read",
			"mcp__batonai_memory__memory_search",
			"mcp__batonai_memory__memory_write",
			"mcp__batonai_memory__memory_delete",
		},
	}
	if in.Delegation && g.tools.Name != "" {
		launch.Instructions += "\n\n" + g.tools.Instructions
		launch.MCPServers = append(launch.MCPServers, agentrun.MCPServer{Name: g.tools.Name, Command: g.executable, Args: g.tools.Args, Env: map[string]string{
			"BATONAI_ENDPOINT": "https://" + addr.String(), "BATONAI_CERT_SHA256": fingerprint, "BATONAI_SESSION": in.RuntimeSessionID, "BATONAI_TOKEN": g.credentials.Sign(g.tools.TokenPrefix + in.RuntimeSessionID),
		}})
		launch.AllowedTools = append(launch.AllowedTools, g.tools.Tools...)
	}
	return launch
}

func fromAgentRun(rt *agentrun.Session) bizsession.RuntimeSession {
	return bizsession.RuntimeSession{
		ID:                  rt.ID,
		ParentSessionID:     rt.ParentSessionID,
		OwnerID:             rt.Owner.ID,
		Provider:            rt.Provider,
		Cwd:                 rt.Cwd,
		Settings:            rt.Settings,
		ActiveTurnID:        rt.ActiveTurnID,
		LastSeq:             rt.LastSeq,
		PendingInteractions: rt.PendingInteractions,
	}
}

func toFollowup(f agentrun.Followup) bizsession.Followup {
	if f == nil {
		return nil
	}
	return bizsession.Followup(f)
}
