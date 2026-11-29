// Package downstream adapts both owner modules without reading their persistence.
package downstream

import (
	"context"
	"errors"
	"fmt"
	"log/slog"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	agent "github.com/chovy-ai/batonai/daemon/internal/modules/agent/contract"
	conversation "github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/delegation/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/delegation/internal/biz/task"
)

// Owners dispatches owner-sensitive operations through each owning module's contract.
type Owners struct {
	runtime       agentrun.Service
	conversations conversation.ConversationService
	queue         conversation.QueueService
	definitions   agent.DefinitionService
	sessions      agent.SessionService
	logger        *slog.Logger
}

// NewOwners constructs stateless downstream adapters.
func NewOwners(rt agentrun.Service, conv conversation.ConversationService, queue conversation.QueueService, defs agent.DefinitionService, sessions agent.SessionService, logger *slog.Logger) *Owners {
	return &Owners{rt, conv, queue, defs, sessions, logger}
}

// State resolves owner routing and availability without rejecting archived children.
func (o *Owners) State(ctx context.Context, rt *contract.Session) (task.OwnerState, error) {
	state := task.OwnerState{Owner: contract.Owner{Kind: rt.Owner.Kind, ID: rt.Owner.ID}}
	switch rt.Owner.Kind {
	case "agentconversation":
		value, err := o.conversations.GetConversation(ctx, rt.Owner.ID, 1)
		if err != nil {
			return state, fmt.Errorf("read conversation owner: %w", err)
		}
		state.Archived = value.Conversation.Archived
		state.CanDelegate = value.Conversation.Side == nil && rt.ParentSessionID == ""
	case "agent":
		value, err := o.sessions.SessionByRuntimeID(ctx, rt.ID)
		if err != nil {
			return state, fmt.Errorf("read agent session owner: %w", err)
		}
		state.Owner.AgentID = value.AgentID
		state.CanDelegate = value.Source == agent.SourceChat
		state.Archived = value.Archived
		def, err := o.definitions.GetAgent(ctx, value.AgentID)
		if err != nil {
			return state, fmt.Errorf("read owner definition: %w", err)
		}
		state.Name = def.Config.Name
		state.Archived = state.Archived || def.ArchivedAt != nil
	default:
		return state, contract.ErrCallerInvalid
	}
	return state, nil
}

// Targets discovers installed providers and active agent definitions.
func (o *Owners) Targets(ctx context.Context) ([]contract.Target, error) {
	targets := make([]contract.Target, 0)
	for _, provider := range []agentrun.Provider{agentrun.ProviderClaude, agentrun.ProviderCodex, agentrun.ProviderAntigravity} {
		models, err := o.runtime.Models(ctx, provider)
		if err != nil {
			o.logger.InfoContext(ctx, "skip unavailable delegation provider", "provider", provider, "error", err)
			continue
		}
		targets = append(targets, contract.Target{Kind: contract.TargetProvider, ID: string(provider), Name: string(provider), Models: models})
	}
	agents, err := o.definitions.ListAgents(ctx, false)
	if err != nil {
		return nil, fmt.Errorf("list delegation agents: %w", err)
	}
	for aIndex := range agents {
		a := agents[aIndex]
		if a.ArchivedAt == nil {
			targets = append(targets, contract.Target{Kind: contract.TargetAgent, ID: a.ID, Name: a.Config.Name, Description: a.Config.Description})
		}
	}
	return targets, nil
}

// Target validates one provider outside transactions or one active agent inside or outside them.
func (o *Owners) Target(ctx context.Context, kind, id string) (contract.Target, error) {
	if kind == contract.TargetAgent {
		a, err := o.definitions.GetAgent(ctx, id)
		if err != nil {
			return contract.Target{}, fmt.Errorf("resolve delegation target: %w: %w", contract.ErrTargetUnavailable, err)
		}
		if a.ArchivedAt != nil {
			return contract.Target{}, contract.ErrTargetUnavailable
		}
		return contract.Target{Kind: kind, ID: id, Name: a.Config.Name, Description: a.Config.Description}, nil
	}
	if kind != contract.TargetProvider {
		return contract.Target{}, contract.ErrTargetUnavailable
	}
	models, err := o.runtime.Models(ctx, agentrun.Provider(id))
	if err != nil {
		return contract.Target{}, fmt.Errorf("resolve delegation provider: %w: %w", contract.ErrTargetUnavailable, err)
	}
	return contract.Target{Kind: kind, ID: id, Name: id, Models: models}, nil
}

// Create asks the target owner to create its own child and return the runtime ID.
func (o *Owners) Create(ctx context.Context, parent *contract.Session, in *contract.CreateInput) (string, error) {
	if in.Target.Kind == contract.TargetProvider {
		child, err := o.conversations.CreateChild(ctx, &conversation.ChildInput{ParentSessionID: parent.ID, Provider: agentrun.Provider(in.Target.ID), Title: in.Title, Cwd: parent.Cwd, Model: in.Model, ReasoningEffort: in.ReasoningEffort, PermissionMode: parent.Settings.PermissionMode})
		if err != nil {
			return "", fmt.Errorf("create provider child: %w", err)
		}
		return child.SessionID, nil
	}
	child, err := o.sessions.CreateChildSession(ctx, &agent.ChildSessionInput{AgentID: in.Target.ID, ParentSessionID: parent.ID, Title: in.Title, Cwd: parent.Cwd, PermissionMode: parent.Settings.PermissionMode})
	if err != nil {
		return "", fmt.Errorf("create agent child: %w", err)
	}
	return child.RuntimeSessionID, nil
}

// Answer routes the response through the child owner and preserves first-answer-wins semantics.
func (o *Owners) Answer(ctx context.Context, rt *contract.Session, id, status, answer string) error {
	var err error
	switch rt.Owner.Kind {
	case "agentconversation":
		err = o.queue.AnswerInteraction(ctx, rt.Owner.ID, id, agentrun.InteractionStatus(status), answer)
	case "agent":
		var key agent.SessionKey
		key, err = o.key(ctx, rt)
		if err == nil {
			err = o.sessions.AnswerInteraction(ctx, key, id, status, answer)
		}
	default:
		return contract.ErrTaskNotFound
	}
	if errors.Is(err, agentrun.ErrInteractionClosed) || errors.Is(err, agent.ErrInteractionNotPending) {
		return contract.ErrInteractionClosed
	}
	if err != nil {
		return fmt.Errorf("answer delegated interaction: %w", err)
	}
	return nil
}

// Cancel interrupts only the task's current tracked turn.
func (o *Owners) Cancel(ctx context.Context, rt *contract.Session, turn string) error {
	if rt.Owner.Kind == "agentconversation" {
		return operationError("cancel child conversation", o.conversations.CancelChild(ctx, rt.ID, turn))
	}
	key, err := o.key(ctx, rt)
	if err != nil {
		return err
	}
	return operationError("cancel child agent session", o.sessions.CancelChildSession(ctx, key, turn))
}

// UpdateQueue uses the child's owner for revision checks and event projection.
func (o *Owners) UpdateQueue(ctx context.Context, rt *contract.Session, action *contract.QueueAction) error {
	if rt.Owner.Kind == "agentconversation" {
		_, err := o.queue.UpdateQueue(ctx, rt.Owner.ID, action)
		return operationError("update child queue", err)
	}
	key, err := o.key(ctx, rt)
	if err != nil {
		return err
	}
	_, err = o.sessions.UpdateQueue(ctx, key, action)
	return operationError("update child queue", err)
}

// Delete removes the owning row before the runtime parent's cascade can remove its session.
func (o *Owners) Delete(ctx context.Context, rt *contract.Session) error {
	if rt.Owner.Kind == "agentconversation" {
		return operationError("delete child conversation", o.conversations.DeleteChild(ctx, rt.ID))
	}
	key, err := o.key(ctx, rt)
	if err != nil {
		return err
	}
	return operationError("delete child agent session", o.sessions.DeleteChildSession(ctx, key))
}

func (o *Owners) key(ctx context.Context, rt *contract.Session) (agent.SessionKey, error) {
	session, err := o.sessions.SessionByRuntimeID(ctx, rt.ID)
	return agent.SessionKey{AgentID: session.AgentID, SessionID: session.ID}, operationError("resolve agent session owner", err)
}
