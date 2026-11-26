// Package downstream adapts sibling module contracts and filestore for modules/im.
package downstream

import (
	"context"
	"errors"
	"fmt"

	agentcontract "github.com/chovy-ai/batonai/daemon/internal/modules/agent/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/im/contract"
	bizbot "github.com/chovy-ai/batonai/daemon/internal/modules/im/internal/biz/bot"
	bizbridge "github.com/chovy-ai/batonai/daemon/internal/modules/im/internal/biz/bridge"
)

// AgentACL adapts modules/agent/contract services to biz/bot and biz/bridge ports.
type AgentACL struct {
	defs     agentcontract.DefinitionService
	sessions agentcontract.SessionService
}

var (
	_ bizbot.AgentLookup       = (*AgentACL)(nil)
	_ bizbridge.SessionGateway = (*AgentACL)(nil)
)

// NewAgentACL constructs an AgentACL.
func NewAgentACL(defs agentcontract.DefinitionService, sessions agentcontract.SessionService) *AgentACL {
	return &AgentACL{defs: defs, sessions: sessions}
}

// EnsureActiveAgent verifies that the agent exists and is not archived.
func (a *AgentACL) EnsureActiveAgent(ctx context.Context, agentID string) error {
	if agentID == "" {
		return contract.ErrAgentUnavailable
	}
	def, err := a.defs.GetAgent(ctx, agentID)
	if err != nil {
		if errors.Is(err, agentcontract.ErrAgentNotFound) || errors.Is(err, agentcontract.ErrAgentArchived) {
			return fmt.Errorf("%w: %w", contract.ErrAgentUnavailable, err)
		}
		return fmt.Errorf("read agent definition: %w", err)
	}
	if def.ArchivedAt != nil {
		return contract.ErrAgentUnavailable
	}
	return nil
}

// CreateSession creates a new lazy managed session for an agent.
func (a *AgentACL) CreateSession(ctx context.Context, agentID, cwd string) (bizbridge.SessionInfo, error) {
	sess, err := a.sessions.CreateSession(ctx, agentID, cwd)
	if err != nil {
		return bizbridge.SessionInfo{}, fmt.Errorf("create agent session: %w", err)
	}
	return bizbridge.SessionInfo{
		SessionID:    sess.ID,
		AgentID:      sess.AgentID,
		ActiveTurnID: sess.ActiveTurnID,
		LastSeq:      sess.LastSeq,
	}, nil
}

// GetSession reads a managed session's current execution summary.
func (a *AgentACL) GetSession(ctx context.Context, agentID, sessionID string) (bizbridge.SessionInfo, error) {
	sess, err := a.sessions.GetSession(ctx, agentcontract.SessionKey{AgentID: agentID, SessionID: sessionID})
	if err != nil {
		return bizbridge.SessionInfo{}, fmt.Errorf("get agent session: %w", err)
	}
	return bizbridge.SessionInfo{
		SessionID:    sess.ID,
		AgentID:      sess.AgentID,
		ActiveTurnID: sess.ActiveTurnID,
		LastSeq:      sess.LastSeq,
	}, nil
}

// Send submits an inbound IM message to the bound agent session, reporting ErrSessionBusy via busy=true.
func (a *AgentACL) Send(
	ctx context.Context,
	agentID, sessionID, text string,
	files []bizbridge.SessionFileRef,
) (string, bool, error) {
	refs := make([]agentcontract.FileRef, 0, len(files))
	for _, f := range files {
		refs = append(refs, agentcontract.FileRef{
			ID:       f.FileID,
			Name:     f.Name,
			MimeType: f.MimeType,
			Size:     f.Size,
		})
	}
	turn, err := a.sessions.Send(ctx, agentcontract.SessionKey{AgentID: agentID, SessionID: sessionID}, &agentcontract.SessionInput{
		Text:  text,
		Files: refs,
	})
	if err != nil {
		if errors.Is(err, agentcontract.ErrSessionBusy) {
			return "", true, nil
		}
		return "", false, fmt.Errorf("send agent session message: %w", err)
	}
	return turn.ID, false, nil
}

// Interrupt interrupts the active turn on a managed session.
func (a *AgentACL) Interrupt(ctx context.Context, agentID, sessionID, turnID string) error {
	if err := a.sessions.Interrupt(ctx, agentcontract.SessionKey{AgentID: agentID, SessionID: sessionID}, turnID); err != nil {
		return fmt.Errorf("interrupt agent session: %w", err)
	}
	return nil
}

// AnswerInteraction answers a pending approval or question on a managed session.
func (a *AgentACL) AnswerInteraction(ctx context.Context, agentID, sessionID, interactionID, status, answerJSON string) error {
	if err := a.sessions.AnswerInteraction(ctx, agentcontract.SessionKey{AgentID: agentID, SessionID: sessionID}, interactionID, status, answerJSON); err != nil {
		return fmt.Errorf("answer agent interaction: %w", err)
	}
	return nil
}

// ListEvents reads durable session events strictly after afterSeq.
func (a *AgentACL) ListEvents(ctx context.Context, agentID, sessionID string, afterSeq int64, limit int32) ([]bizbridge.SessionEvent, error) {
	page, err := a.sessions.ListEvents(ctx, agentcontract.SessionKey{AgentID: agentID, SessionID: sessionID}, afterSeq, limit)
	if err != nil {
		return nil, fmt.Errorf("list agent session events: %w", err)
	}
	out := make([]bizbridge.SessionEvent, 0, len(page.Events))
	for i := range page.Events {
		ev := &page.Events[i]
		out = append(out, bizbridge.SessionEvent{
			Seq:     ev.Seq,
			TurnID:  ev.TurnID,
			ItemID:  ev.ItemID,
			Type:    ev.Type,
			Payload: ev.Payload,
		})
	}
	return out, nil
}

// ObserveEvents adapts modules/agent post-commit session event notifications to biz/bridge.
func (a *AgentACL) ObserveEvents(fn func(ctx context.Context, agentID, sessionID string, events []bizbridge.SessionEvent)) {
	a.sessions.ObserveEvents(func(ctx context.Context, agentID, sessionID string, events []agentcontract.SessionEvent) {
		out := make([]bizbridge.SessionEvent, 0, len(events))
		for i := range events {
			ev := &events[i]
			out = append(out, bizbridge.SessionEvent{
				Seq:     ev.Seq,
				TurnID:  ev.TurnID,
				ItemID:  ev.ItemID,
				Type:    ev.Type,
				Payload: ev.Payload,
			})
		}
		fn(ctx, agentID, sessionID, out)
	})
}
