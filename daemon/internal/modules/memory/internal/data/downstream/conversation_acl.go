package downstream

import (
	"context"
	"errors"
	"fmt"

	"github.com/chovy-ai/batonai/daemon/internal/infra/store"
	convcontract "github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/memory/contract"
	bizmemory "github.com/chovy-ai/batonai/daemon/internal/modules/memory/internal/biz/memory"
)

// ConversationACL verifies session tokens and registers memory TurnSource and BeforeDelete hooks.
type ConversationACL struct {
	sessions convcontract.Sessions
	store    store.Store
}

var _ bizmemory.SessionAuth = (*ConversationACL)(nil)

// NewConversationACL constructs a ConversationACL around agentconversation.Sessions and store.Store.
func NewConversationACL(sessions convcontract.Sessions, storage store.Store) *ConversationACL {
	return &ConversationACL{sessions: sessions, store: storage}
}

// VerifyToken checks the session token via agentconversation and returns the session's agent ID.
func (a *ConversationACL) VerifyToken(ctx context.Context, sessionID, token string) (string, error) {
	if a.sessions == nil {
		return "", contract.ErrInvalidMemoryToken
	}
	identity, err := a.sessions.VerifyToken(ctx, sessionID, token)
	switch {
	case errors.Is(err, convcontract.ErrInvalidSessionToken), errors.Is(err, convcontract.ErrNotFound):
		return "", fmt.Errorf("%w: %w", contract.ErrInvalidMemoryToken, err)
	case err != nil:
		return "", fmt.Errorf("verify session token: %w", err)
	default:
		return identity.AgentID, nil
	}
}

// RegisterHooks registers SlotMemory TurnSource and BeforeDelete snapshot cleanup on agentconversation.
func (a *ConversationACL) RegisterHooks(manager *bizmemory.Manager) {
	if a.sessions == nil {
		return
	}
	a.sessions.RegisterTurnSource(convcontract.SlotMemory, func(ctx context.Context, in convcontract.TurnInput) (convcontract.TurnPart, error) {
		if in.Session.AgentID == "" {
			return convcontract.TurnPart{}, nil
		}
		instructions, reminder, commit := manager.PrepareContext(ctx, in.Session.AgentID, in.Session.ID, in.FirstTurn, in.Compact)
		part := convcontract.TurnPart{
			Context: reminder,
			Launch:  convcontract.LaunchPart{Instructions: instructions},
		}
		if !in.Compact {
			part.Launch.Tools = []convcontract.LaunchTool{{
				Name: "batonai_memory",
				Args: []string{"mcp", "memory"},
				Tools: []string{
					"mcp__batonai_memory__memory_list",
					"mcp__batonai_memory__memory_read",
					"mcp__batonai_memory__memory_search",
					"mcp__batonai_memory__memory_write",
					"mcp__batonai_memory__memory_delete",
				},
			}}
		}
		if commit != nil {
			part.AfterCommit = func() {
				commit(store.WithoutTx(context.WithoutCancel(ctx)))
			}
		}
		return part, nil
	})
	a.sessions.BeforeDelete(func(ctx context.Context, sess convcontract.Session) error {
		if sess.AgentID == "" || a.store == nil {
			return nil
		}
		agentID, sessionID := sess.AgentID, sess.ID
		a.store.AfterCommit(ctx, func() {
			manager.DeleteSnapshot(store.WithoutTx(context.WithoutCancel(ctx)), agentID, sessionID)
		})
		return nil
	})
}
