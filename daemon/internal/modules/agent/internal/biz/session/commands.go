package session

import (
	"context"
	"encoding/json"
	"fmt"
	"strings"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agent/contract"
	"github.com/chovy-ai/batonai/shared/errs"
)

type interactionAnswerPayload struct {
	Scope   string              `json:"scope"`
	Answers map[string][]string `json:"answers"`
	Msg     string              `json:"msg"`
}

// Send records user input and dispatches it after committing the turn and memory context.
func (s *AgentSession) Send(ctx context.Context, key contract.SessionKey, input *contract.SessionInput) (contract.Turn, error) {
	if !hasInput(input) {
		return contract.Turn{}, errs.ErrInvalidArgument
	}
	var turn contract.Turn
	err := s.changeSession(ctx, key, func(ctx context.Context, rec *Record, def *contract.Agent) error {
		var err error
		turn, err = s.send(ctx, rec, def, &RuntimeSendInput{Text: input.Text, Files: input.Files, Paths: input.Paths})
		return err
	})
	return turn, err
}

// Steer adds input to the active turn without sending launch configuration or memory context.
func (s *AgentSession) Steer(ctx context.Context, key contract.SessionKey, turn string, input *contract.SessionInput) (contract.Message, error) {
	if !hasInput(input) {
		return contract.Message{}, errs.ErrInvalidArgument
	}
	rec, err := s.repo.Get(ctx, key)
	if err != nil {
		return contract.Message{}, fmt.Errorf("read agent session: %w", err)
	}
	if _, err := s.activeAgent(ctx, rec.AgentID); err != nil {
		return contract.Message{}, err
	}
	message, err := s.runtime.Steer(ctx, rec.RuntimeSessionID, turn, input)
	if err != nil {
		return contract.Message{}, fmt.Errorf("steer agent session turn: %w", err)
	}
	return message, nil
}

// Interrupt records the user's intent and interrupts the provider after commit.
func (s *AgentSession) Interrupt(ctx context.Context, key contract.SessionKey, turn string) error {
	return s.changeSession(ctx, key, func(ctx context.Context, rec *Record, _ *contract.Agent) error {
		followup, err := s.runtime.Interrupt(ctx, rec.RuntimeSessionID, turn)
		if err != nil {
			return fmt.Errorf("interrupt agent session turn: %w", err)
		}
		sessionID := rec.ID
		s.tx.AfterCommit(ctx, func(postCtx context.Context) { s.runFollowup(postCtx, sessionID, followup) })
		return nil
	})
}

// AnswerInteraction resolves the named interaction and resumes detached work in a managed turn.
func (s *AgentSession) AnswerInteraction(ctx context.Context, key contract.SessionKey, id, status, answer string) error {
	var parsed interactionAnswerPayload
	if err := json.Unmarshal([]byte(answer), &parsed); err != nil {
		return fmt.Errorf("decode agent session answer: %w: %w", contract.ErrInvalidAnswer, err)
	}
	return s.changeSession(ctx, key, func(ctx context.Context, rec *Record, def *contract.Agent) error {
		return s.answer(ctx, rec, def, id, status, answer)
	})
}

func (s *AgentSession) send(ctx context.Context, rec *Record, def *contract.Agent, input *RuntimeSendInput) (contract.Turn, error) {
	rt, err := s.runtime.Get(ctx, rec.RuntimeSessionID)
	if err != nil {
		return contract.Turn{}, fmt.Errorf("read agent runtime before send: %w", err)
	}
	if rt.ActiveTurnID != "" {
		return contract.Turn{}, contract.ErrSessionBusy
	}
	instructions, reminder, commitMemory := s.memory.PrepareContext(ctx, rec.AgentID, rec.ID, rt.LastSeq == 0)
	launch, err := s.buildLaunch(ctx, rec, def, rt.Provider, instructions)
	if err != nil {
		return contract.Turn{}, err
	}
	input.Launch = launch
	input.Context = reminder
	sent, err := s.runtime.Send(ctx, rec.RuntimeSessionID, input)
	if err != nil {
		return contract.Turn{}, fmt.Errorf("open agent session turn: %w", err)
	}
	if sent.Turn.Index == 1 && rec.Title == "" {
		rec.Title = excerpt(input.Text, 80)
	}
	if err := s.recordEvents(ctx, rec, &sent.Session, sent.Events, true); err != nil {
		return contract.Turn{}, err
	}
	sessionID := rec.ID
	s.tx.AfterCommit(ctx, func(postCtx context.Context) {
		if commitMemory != nil {
			commitMemory(postCtx)
		}
		s.runFollowup(postCtx, sessionID, sent.Followup)
	})
	return sent.Turn, nil
}

func (s *AgentSession) buildLaunch(
	ctx context.Context,
	rec *Record,
	def *contract.Agent,
	provider contract.Provider,
	memoryInstructions string,
) (*RuntimeLaunch, error) {
	skills, err := s.skills.SkillsForLaunch(ctx, rec.AgentID)
	if err != nil {
		return nil, fmt.Errorf("load launch skills: %w", err)
	}
	instructions := memoryInstructions
	if def.Config.Instructions != "" {
		instructions = def.Config.Instructions + "\n\n" + instructions
	}
	launch := &RuntimeLaunch{
		AgentSessionID:        rec.ID,
		Instructions:          instructions,
		Env:                   def.Config.CustomEnv,
		MCPServers:            def.Config.MCPConfig.Servers,
		Skills:                skills,
		DisabledRuntimeSkills: def.DisabledRuntimeSkills,
	}
	if provider == def.Config.Provider {
		launch.Args = def.Config.CustomArgs
	}
	return launch, nil
}

func (s *AgentSession) answer(
	ctx context.Context,
	rec *Record,
	def *contract.Agent,
	id, status, answer string,
) error {
	result, err := s.runtime.Answer(ctx, rec.RuntimeSessionID, id, status, answer)
	if err != nil {
		return fmt.Errorf("answer agent session interaction: %w", err)
	}
	rt, err := s.runtime.Get(ctx, rec.RuntimeSessionID)
	if err != nil {
		return fmt.Errorf("read agent runtime after answer: %w", err)
	}
	if err := s.recordEvents(ctx, rec, &rt, result.Events, len(result.DetachedInteractions) == 0); err != nil {
		return err
	}
	if len(result.DetachedInteractions) > 0 {
		_, err := s.send(ctx, rec, def, detachedInput(result.DetachedInteractions))
		return err
	}
	sessionID := rec.ID
	s.tx.AfterCommit(ctx, func(postCtx context.Context) { s.runFollowup(postCtx, sessionID, result.Followup) })
	return nil
}

func (s *AgentSession) runFollowup(ctx context.Context, id string, followup Followup) {
	if followup != nil {
		if err := followup(ctx); err != nil {
			s.logger.ErrorContext(ctx, "deliver agent session command", "agent_session_id", id, "error", err)
		}
	}
}

func hasInput(input *contract.SessionInput) bool {
	return input != nil && (strings.TrimSpace(input.Text) != "" || len(input.Files)+len(input.Paths) > 0)
}

func detachedInput(interactions []DetachedInteraction) *RuntimeSendInput {
	input := &RuntimeSendInput{}
	var text strings.Builder
	for i := range interactions {
		interaction := &interactions[i]
		input.ResumesInteractions = append(input.ResumesInteractions, interaction.ID)
		switch interaction.Kind {
		case contract.InteractionApproval:
			fmt.Fprintf(&text, "The interrupted action was %s. The user chose %s: %s. If approved, retry the action.\n",
				interaction.Request, interaction.Status, interaction.Answer)
		case contract.InteractionQuestion:
			fmt.Fprintf(&text, "The interrupted questions were %s. The user's response was %s.\n", interaction.Request, interaction.Answer)
		}
	}
	input.Text = text.String()
	return input
}
