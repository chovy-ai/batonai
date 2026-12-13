package delegation

import (
	"context"
	"encoding/json"
	"fmt"

	"github.com/chovy-ai/batonai/daemon/internal/modules/delegation/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/delegation/internal/biz/grant"
	"github.com/chovy-ai/batonai/daemon/internal/modules/delegation/internal/biz/tree"
	"github.com/chovy-ai/batonai/shared/errs"
)

// AnswerApproval records a user's approval/decline on a child interaction and optionally saves a root_session grant.
func (m *Manager) AnswerApproval(ctx context.Context, taskID, interactionID, status, scope string) error {
	if (status != "approved" && status != "declined") || !grant.ValidScope(scope) {
		return errs.ErrInvalidArgument
	}
	err := m.tx.InTx(ctx, func(ctx context.Context) error {
		child, ok, err := m.sessions.Get(ctx, taskID)
		if err != nil {
			return fmt.Errorf("read child for approval: %w", err)
		}
		if !ok || child.ParentSessionID == "" {
			return contract.ErrTaskNotFound
		}
		interaction, err := m.findPendingInteraction(ctx, taskID, interactionID)
		if err != nil {
			return err
		}
		if interaction.Kind != "approval" {
			return errs.ErrInvalidArgument
		}
		answerJSON, err := encodeApprovalAnswer(scope)
		if err != nil {
			return err
		}
		if err := m.sessions.AnswerInteraction(ctx, taskID, interactionID, status, answerJSON); err != nil {
			return fmt.Errorf("answer child approval: %w", err)
		}
		if err := m.saveRootGrantIfRequested(ctx, &child, &interaction, status, scope); err != nil {
			return err
		}
		return m.publishChild(ctx, taskID)
	})
	if err != nil {
		return fmt.Errorf("answer delegation approval: %w", err)
	}
	return nil
}

func encodeApprovalAnswer(scope string) (string, error) {
	providerScope := scope
	if providerScope == contract.ScopeRootSession {
		providerScope = contract.ScopeOnce
	}
	raw, err := json.Marshal(struct {
		Scope string `json:"scope,omitempty"`
	}{Scope: providerScope})
	if err != nil {
		return "", fmt.Errorf("encode approval answer: %w", err)
	}
	return string(raw), nil
}

func (m *Manager) saveRootGrantIfRequested(ctx context.Context, child *SessionInfo, interaction *contract.Interaction, status, scope string) error {
	if status != "approved" || scope != contract.ScopeRootSession {
		return nil
	}
	action, pattern, ok := grant.ApprovalClass(interaction.Request)
	if !ok {
		return nil
	}
	rootID := tree.RootOf(child.ID, child.RootSessionID)
	if err := m.repo.InsertGrant(ctx, grant.Rule{RootSessionID: rootID, Action: action, Pattern: pattern}); err != nil {
		return fmt.Errorf("save root grant: %w", err)
	}
	return m.applyTreeGrants(ctx, rootID)
}

func (m *Manager) applyGrant(ctx context.Context, child *SessionInfo, interaction *contract.Interaction) error {
	action, pattern, ok := grant.ApprovalClass(interaction.Request)
	if !ok {
		return nil
	}
	rootID := tree.RootOf(child.ID, child.RootSessionID)
	rules, err := m.repo.ListGrantsByRoot(ctx, rootID)
	if err != nil {
		return fmt.Errorf("read root grants: %w", err)
	}
	if !grant.Matches(rules, action, pattern) {
		return nil
	}
	if err := m.sessions.AnswerInteraction(ctx, child.ID, interaction.ID, "approved", `{"scope":"once"}`); err != nil {
		return fmt.Errorf("auto-approve child interaction: %w", err)
	}
	use := contract.GrantUse{
		InteractionID: interaction.ID,
		Action:        action,
		Pattern:       pattern,
		CreatedAt:     m.clock.Now(),
	}
	if err := m.repo.InsertGrantUse(ctx, child.ID, use); err != nil {
		return fmt.Errorf("record delegation grant use: %w", err)
	}
	return nil
}

func (m *Manager) applyTreeGrants(ctx context.Context, rootID string) error {
	descendants, err := m.listTreeChildren(ctx, rootID)
	if err != nil {
		return err
	}
	for i := range descendants {
		child := &descendants[i]
		pending, err := m.sessions.ListInteractions(ctx, child.ID, true)
		if err != nil {
			return fmt.Errorf("list pending interactions for tree grant: %w", err)
		}
		changed := false
		for j := range pending {
			if pending[j].Kind != "approval" {
				continue
			}
			if err := m.applyGrant(ctx, child, &pending[j]); err != nil {
				return err
			}
			changed = true
		}
		if changed {
			if err := m.publishChild(ctx, child.ID); err != nil {
				return err
			}
		}
	}
	return nil
}

func (m *Manager) listTreeChildren(ctx context.Context, rootID string) ([]SessionInfo, error) {
	depth1, err := m.sessions.ChildSessions(ctx, rootID)
	if err != nil {
		return nil, fmt.Errorf("list depth-1 children: %w", err)
	}
	out := make([]SessionInfo, 0, len(depth1))
	out = append(out, depth1...)
	for i := range depth1 {
		depth2, err := m.sessions.ChildSessions(ctx, depth1[i].ID)
		if err != nil {
			return nil, fmt.Errorf("list depth-2 children: %w", err)
		}
		out = append(out, depth2...)
	}
	return out, nil
}
