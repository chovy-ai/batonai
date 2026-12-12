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
	return s.changeAvailableSession(ctx, key, true, func(ctx context.Context, rec *Record, _ *contract.Agent) error {
		followup, err := s.runtime.Interrupt(ctx, rec.RuntimeSessionID, turn)
		if err != nil {
			return fmt.Errorf("interrupt agent session turn: %w", err)
		}
		held, err := s.runtime.HoldQueue(ctx, rec.RuntimeSessionID)
		if err != nil {
			return fmt.Errorf("pause interrupted agent queue: %w", err)
		}
		rt, err := s.runtime.Get(ctx, rec.RuntimeSessionID)
		if err != nil {
			return fmt.Errorf("read interrupted agent runtime: %w", err)
		}
		if err := s.recordEvents(ctx, rec, &rt, held.Events, true); err != nil {
			return err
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
	return s.changeAvailableSession(ctx, key, true, func(ctx context.Context, rec *Record, def *contract.Agent) error {
		return s.answer(ctx, rec, def, id, status, answer)
	})
}

func (s *AgentSession) buildLaunch(
	ctx context.Context,
	rec *Record,
	def *contract.Agent,
	provider contract.Provider,
	mem MemoryTurn,
) (*RuntimeLaunch, error) {
	skills, err := s.skills.SkillsForLaunch(ctx, rec.AgentID)
	if err != nil {
		return nil, fmt.Errorf("load launch skills: %w", err)
	}
	instructions := mem.Instructions
	if def.Config.Instructions != "" {
		if instructions != "" {
			instructions = def.Config.Instructions + "\n\n" + instructions
		} else {
			instructions = def.Config.Instructions
		}
	}
	launch := &RuntimeLaunch{
		AgentSessionID:        rec.ID,
		RuntimeSessionID:      rec.RuntimeSessionID,
		Delegation:            rec.Source == contract.SourceChat,
		Instructions:          instructions,
		MemoryAttached:        mem.Attached,
		MemoryDirs:            mem.WritableDirs,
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
	_ *contract.Agent,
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
		raw, err := json.Marshal(submitItem{Text: result.ResumeText})
		if err != nil {
			return fmt.Errorf("encode resumed input: %w", err)
		}
		input := &contract.RuntimeSubmitInput{Item: raw}
		for _, interaction := range result.DetachedInteractions {
			input.Resumes = append(input.Resumes, interaction.ID)
		}
		_, err = s.submit(ctx, rec, input)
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
