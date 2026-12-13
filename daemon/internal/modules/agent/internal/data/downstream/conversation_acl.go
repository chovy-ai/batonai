// Package downstream adapts agentconversation's Sessions contract for the agent module.
package downstream

import (
	"context"
	"fmt"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agent/internal/biz/definition"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agent/internal/biz/launch"
	convcontract "github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
)

// ConversationACL bridges agent launch hooks and held-queue re-dispatch to agentconversation.
type ConversationACL struct {
	sessions convcontract.Sessions
}

var _ definition.HeldDispatcher = (*ConversationACL)(nil)

// NewConversationACL constructs a ConversationACL around agentconversation.Sessions.
func NewConversationACL(sessions convcontract.Sessions) *ConversationACL {
	return &ConversationACL{sessions: sessions}
}

// DispatchHeld asks agentconversation to re-dispatch queued turns held while agentID was archived.
func (a *ConversationACL) DispatchHeld(ctx context.Context, agentID string) error {
	if a.sessions == nil {
		return nil
	}
	if err := a.sessions.DispatchHeld(ctx, agentID); err != nil {
		return fmt.Errorf("dispatch held sessions for agent %q: %w", agentID, err)
	}
	return nil
}

// RegisterHooks registers the agent creation hook and SlotDefinition turn source on agentconversation.
func (a *ConversationACL) RegisterHooks(provider *launch.Provider) {
	if a.sessions == nil {
		return
	}
	a.sessions.RegisterCreation(func(ctx context.Context, in convcontract.CreationInput) (convcontract.CreationResult, error) {
		res, err := provider.OnCreate(ctx, launch.CreateInput{
			Main:     in.Kind == convcontract.KindMain,
			AgentID:  in.AgentID,
			Provider: in.Provider,
		})
		if err != nil {
			return convcontract.CreationResult{}, fmt.Errorf("resolve agent creation: %w", err)
		}
		return convcontract.CreationResult{AgentID: res.AgentID, Home: res.Home}, nil
	})
	a.sessions.RegisterTurnSource(convcontract.SlotDefinition, func(ctx context.Context, in convcontract.TurnInput) (convcontract.TurnPart, error) {
		part, err := provider.PrepareTurn(ctx, launch.TurnInput{
			AgentID:   in.Session.AgentID,
			Provider:  in.Session.Provider,
			Home:      in.Session.Home,
			FirstTurn: in.FirstTurn,
		})
		if err != nil {
			return convcontract.TurnPart{}, fmt.Errorf("prepare agent definition turn: %w", err)
		}
		return toConvTurnPart(&part), nil
	})
}

func toConvTurnPart(part *launch.TurnPart) convcontract.TurnPart {
	out := convcontract.TurnPart{
		Hold: part.Hold,
		Launch: convcontract.LaunchPart{
			Instructions:          part.Instructions,
			DisabledRuntimeSkills: part.DisabledRuntimeSkills,
			Env:                   part.Env,
			Args:                  part.Args,
		},
	}
	if len(part.Skills) > 0 {
		out.Launch.Skills = make([]convcontract.Skill, 0, len(part.Skills))
		for i := range part.Skills {
			s := &part.Skills[i]
			files := make([]agentrun.SkillFile, 0, len(s.Files))
			for _, f := range s.Files {
				files = append(files, agentrun.SkillFile{Path: f.Path, Content: f.Content})
			}
			out.Launch.Skills = append(out.Launch.Skills, convcontract.Skill{
				Name:        s.Name,
				Description: s.Description,
				Content:     s.Content,
				Files:       files,
			})
		}
	}
	if len(part.MCPServers) > 0 {
		out.Launch.MCPServers = make([]convcontract.MCPServer, 0, len(part.MCPServers))
		for _, srv := range part.MCPServers {
			out.Launch.MCPServers = append(out.Launch.MCPServers, convcontract.MCPServer{
				Name:    srv.Name,
				Command: srv.Command,
				Args:    srv.Args,
				Env:     srv.Env,
				URL:     srv.URL,
			})
		}
	}
	return out
}
