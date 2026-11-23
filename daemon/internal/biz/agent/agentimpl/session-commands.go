package agentimpl

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"maps"
	"slices"
	"strings"

	"github.com/chovy-ai/batonai/daemon/internal/biz/agent"
	"github.com/chovy-ai/batonai/daemon/internal/platform/agentrun"
	db "github.com/chovy-ai/batonai/daemon/internal/platform/store/agent"
	"github.com/chovy-ai/batonai/shared/errs"
)

// Send records user input and dispatches it after committing the turn and memory context.
func (s *Service) Send(ctx context.Context, key agent.SessionKey, input *agent.SessionInput) (agent.Turn, error) {
	if !hasInput(input) {
		return agent.Turn{}, errs.ErrInvalidArgument
	}
	var turn agent.Turn
	err := s.changeSession(ctx, key, func(ctx context.Context, row *db.AgentSession, definition *db.Agent) error {
		var err error
		turn, err = s.send(ctx, row, definition, &agentrun.SessionInput{Text: input.Text, Files: input.Files, Paths: input.Paths})
		return err
	})
	return turn, err
}

func hasInput(input *agent.SessionInput) bool {
	return strings.TrimSpace(input.Text) != "" || len(input.Files)+len(input.Paths) > 0
}

func (s *Service) send(ctx context.Context, row *db.AgentSession, definition *db.Agent, input *agentrun.SessionInput) (agentrun.Turn, error) {
	runtime, err := s.runtime.Get(ctx, row.SessionID)
	if err != nil {
		return agentrun.Turn{}, fmt.Errorf("read agent runtime before send: %w", err)
	}
	if runtime.ActiveTurnID != "" {
		return agentrun.Turn{}, agentrun.ErrBusy
	}
	memory := s.prepareMemory(ctx, row, runtime.LastSeq == 0)
	input.Launch, err = s.launch(ctx, row, definition, runtime.Provider, memory.instructions)
	if err != nil {
		return agentrun.Turn{}, err
	}
	input.Context = memory.reminder
	sent, err := s.runtime.Send(ctx, row.SessionID, input)
	if err != nil {
		return agentrun.Turn{}, fmt.Errorf("open agent session turn: %w", err)
	}
	if sent.Turn.Index == 1 && row.Title == "" {
		row.Title = excerpt(input.Text, 80)
	}
	if err := s.recordEvents(ctx, row, &sent.Session, sent.Events, true); err != nil {
		return agentrun.Turn{}, err
	}
	s.store.AfterCommit(ctx, func() {
		cleanup := context.WithoutCancel(ctx)
		if memory.snapshot != nil {
			s.saveMemory(cleanup, row, memory.snapshot)
		}
		s.runFollowup(cleanup, row.ID, sent.Followup)
	})
	return sent.Turn, nil
}

func (s *Service) launch(ctx context.Context, row *db.AgentSession, definition *db.Agent, provider agentrun.Provider, instructions string) (*agentrun.Launch, error) {
	value, err := agentFromRow(definition)
	if err != nil {
		return nil, err
	}
	skills, err := s.SkillsForLaunch(ctx, row.AgentID)
	if err != nil {
		return nil, err
	}
	servers := make([]agentrun.MCPServer, 0, len(value.Config.MCPConfig.Servers)+1)
	for _, name := range slices.Sorted(maps.Keys(value.Config.MCPConfig.Servers)) {
		server := value.Config.MCPConfig.Servers[name]
		servers = append(servers, agentrun.MCPServer{Name: name, Command: server.Command, Args: server.Args, Env: server.Env, URL: server.URL})
	}
	addr := s.listener.Addr()
	fingerprint, _ := s.listener.Certificate()
	servers = append(servers, agentrun.MCPServer{
		Name: "batonai_memory", Command: s.executable, Args: []string{"mcp", "memory"},
		Env: map[string]string{
			"BATONAI_ENDPOINT": "https://" + addr.String(), "BATONAI_CERT_SHA256": fingerprint,
			"BATONAI_AGENT_SESSION": row.ID, "BATONAI_TOKEN": s.credentials.Sign(row.ID),
		},
	})
	if value.Config.Instructions != "" {
		instructions = value.Config.Instructions + "\n\n" + instructions
	}
	launch := &agentrun.Launch{
		Instructions: instructions, Env: value.Config.CustomEnv, MCPServers: servers, Skills: skills,
		DisabledRuntimeSkills: value.DisabledRuntimeSkills,
		AllowedTools: []string{
			"mcp__batonai_memory__memory_list", "mcp__batonai_memory__memory_read", "mcp__batonai_memory__memory_search",
			"mcp__batonai_memory__memory_write", "mcp__batonai_memory__memory_delete",
		},
	}
	if provider == value.Config.Provider {
		launch.Args = value.Config.CustomArgs
	}
	return launch, nil
}

// Steer adds input to the active turn without sending launch configuration or memory context.
func (s *Service) Steer(ctx context.Context, key agent.SessionKey, turn string, input *agent.SessionInput) (agent.Message, error) {
	if !hasInput(input) {
		return agent.Message{}, errs.ErrInvalidArgument
	}
	row, err := s.readSession(ctx, key)
	if err != nil {
		return agent.Message{}, err
	}
	if _, err := s.activeAgent(ctx, row.AgentID); err != nil {
		return agent.Message{}, err
	}
	message, err := s.runtime.Steer(ctx, row.SessionID, turn, &agentrun.SessionInput{Text: input.Text, Files: input.Files, Paths: input.Paths})
	if err != nil {
		return agent.Message{}, fmt.Errorf("steer agent session turn: %w", err)
	}
	return message, nil
}

// Interrupt records the user's intent and interrupts the provider after commit.
func (s *Service) Interrupt(ctx context.Context, key agent.SessionKey, turn string) error {
	return s.changeSession(ctx, key, func(ctx context.Context, row *db.AgentSession, _ *db.Agent) error {
		followup, err := s.runtime.Interrupt(ctx, row.SessionID, turn, false)
		if err != nil {
			return fmt.Errorf("interrupt agent session turn: %w", err)
		}
		s.store.AfterCommit(ctx, func() { s.runFollowup(context.WithoutCancel(ctx), row.ID, followup) })
		return nil
	})
}

// AnswerInteraction resolves the named interaction and resumes detached work in a managed turn.
func (s *Service) AnswerInteraction(ctx context.Context, key agent.SessionKey, id, status, answer string) error {
	response := agentrun.Response{Status: agentrun.InteractionStatus(status)}
	if err := json.Unmarshal([]byte(answer), &response); err != nil {
		return fmt.Errorf("decode agent session answer: %w: %w", agent.ErrInvalidAnswer, err)
	}
	return s.changeSession(ctx, key, func(ctx context.Context, row *db.AgentSession, definition *db.Agent) error {
		return s.answer(ctx, row, definition, id, response)
	})
}

func (s *Service) answer(ctx context.Context, row *db.AgentSession, definition *db.Agent, id string, response agentrun.Response) error {
	result, err := s.runtime.Answer(ctx, row.SessionID, id, response)
	switch {
	case errors.Is(err, agentrun.ErrInteractionClosed):
		return agent.ErrInteractionNotPending
	case errors.Is(err, agentrun.ErrInvalidResponse):
		return agent.ErrInvalidAnswer
	case err != nil:
		return fmt.Errorf("answer agent session interaction: %w", err)
	}
	runtime, err := s.runtime.Get(ctx, row.SessionID)
	if err != nil {
		return fmt.Errorf("read agent runtime after answer: %w", err)
	}
	if err := s.recordEvents(ctx, row, &runtime, result.Events, len(result.DetachedInteractions) == 0); err != nil {
		return err
	}
	if len(result.DetachedInteractions) > 0 {
		_, err := s.send(ctx, row, definition, detachedInput(result.DetachedInteractions))
		return err
	}
	s.store.AfterCommit(ctx, func() { s.runFollowup(context.WithoutCancel(ctx), row.ID, result.Followup) })
	return nil
}

func detachedInput(interactions []agentrun.SessionInteraction) *agentrun.SessionInput {
	input := &agentrun.SessionInput{}
	var text strings.Builder
	for i := range interactions {
		interaction := &interactions[i]
		input.ResumesInteractions = append(input.ResumesInteractions, interaction.ID)
		switch interaction.Kind {
		case agentrun.InteractionApproval:
			fmt.Fprintf(&text, "The interrupted action was %s. The user chose %s: %s. If approved, retry the action.\n",
				interaction.Request, interaction.Status, interaction.Answer)
		case agentrun.InteractionQuestion:
			fmt.Fprintf(&text, "The interrupted questions were %s. The user's response was %s.\n", interaction.Request, interaction.Answer)
		}
	}
	input.Text = text.String()
	return input
}

func (s *Service) runFollowup(ctx context.Context, id string, followup agentrun.Followup) {
	if followup != nil {
		if err := followup(ctx); err != nil {
			s.logger.ErrorContext(ctx, "deliver agent session command", "agent_session_id", id, "error", err)
		}
	}
}
