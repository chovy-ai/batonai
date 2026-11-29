package task

import (
	"context"
	"encoding/json"
	"fmt"
	"strings"

	"github.com/chovy-ai/batonai/daemon/internal/modules/delegation/contract"
	"github.com/chovy-ai/batonai/shared/errs"
)

// ApprovalClass conservatively normalizes provider approval payloads; shell composition never matches.
func ApprovalClass(interaction *contract.Interaction) (string, string, bool) {
	var approval contract.Approval
	if json.Unmarshal(interaction.Request, &approval) != nil {
		return "", "", false
	}
	tool := strings.ToLower(approval.Tool)
	switch tool {
	case "bash", "command", "run_command", "execute_command", "terminal":
		command := approval.Command
		if command == "" {
			var input struct {
				Command     string `json:"command"`
				CommandLine string `json:"CommandLine"`
			}
			if json.Unmarshal(approval.Input, &input) != nil {
				return "", "", false
			}
			command = input.Command
			if command == "" {
				command = input.CommandLine
			}
		}
		if strings.ContainsAny(command, "|&;()`$<>\r\n") {
			return "", "", false
		}
		words := strings.Fields(command)
		if len(words) == 0 {
			return "", "", false
		}
		return "command", strings.Join(words[:min(2, len(words))], " "), true
	case "file_change", "edit", "write", "multiedit", "apply_patch", "replace_file_content", "multi_replace_file_content", "write_to_file":
		return "file_change", "", true
	default:
		if approval.Tool == "" || tool == "exitplanmode" {
			return "", "", false
		}
		return "tool", approval.Tool, true
	}
}

func (m *Manager) applyGrant(ctx context.Context, task *Record, interaction *contract.Interaction) error {
	action, pattern, ok := ApprovalClass(interaction)
	if !ok {
		return nil
	}
	grants, err := m.repo.Grants(ctx, task.ParentID)
	if err != nil {
		return operationError("read parent grants", err)
	}
	allowed := false
	for grantIndex := range grants {
		grant := grants[grantIndex]
		allowed = allowed || (grant.Action == action && grant.Pattern == pattern)
	}
	if !allowed {
		return nil
	}
	child, err := m.runtime.Get(ctx, task.ID)
	if err != nil {
		return operationError("read runtime session", err)
	}
	if err := m.owners.Answer(ctx, &child, interaction.ID, "approved", `{"scope":"once"}`); err != nil {
		return operationError("answer child interaction", err)
	}
	return operationError("record automatic grant use", m.repo.SaveGrantUse(ctx, task.ID, contract.GrantUse{InteractionID: interaction.ID, Action: action, Pattern: pattern, CreatedAt: m.clock.Now()}))
}

// AnswerApproval lets only the user create a grant or approve a pending child action.
func (m *Manager) AnswerApproval(ctx context.Context, id, interactionID, status, scope string) error {
	if (status != "approved" && status != "declined") || (scope != "once" && scope != "session" && scope != "parent_session") {
		return errs.ErrInvalidArgument
	}
	err := m.tx.InTx(ctx, func(ctx context.Context) error { return m.answerApproval(ctx, id, interactionID, status, scope) })
	return operationError("answer child approval", err)
}

func (m *Manager) answerApproval(ctx context.Context, id, interactionID, status, scope string) error {
	task, err := m.repo.Task(ctx, id)
	if err != nil {
		return fmt.Errorf("read approval task: %w", err)
	}
	child, interaction, err := m.findInteraction(ctx, &task, interactionID)
	if err != nil {
		return err
	}
	if interaction.Status != "pending" {
		return contract.ErrInteractionClosed
	}
	if interaction.Kind != "approval" {
		return errs.ErrInvalidArgument
	}
	runtimeScope, err := m.approvalScope(ctx, &task, &interaction, status, scope)
	if err != nil {
		return err
	}
	answer, err := json.Marshal(struct {
		Scope string `json:"scope"`
	}{runtimeScope})
	if err != nil {
		return fmt.Errorf("encode approval scope: %w", err)
	}
	if err := m.owners.Answer(ctx, &child, interactionID, status, string(answer)); err != nil {
		return fmt.Errorf("answer original child approval: %w", err)
	}
	if scope == "parent_session" && status == "approved" {
		return m.applySiblingGrants(ctx, task.ParentID)
	}
	return m.publish(ctx, &task)
}

func (m *Manager) approvalScope(ctx context.Context, task *Record, interaction *contract.Interaction, status, scope string) (string, error) {
	if scope != "parent_session" {
		return scope, nil
	}
	if status != "approved" {
		return "once", nil
	}
	action, pattern, ok := ApprovalClass(interaction)
	if !ok {
		return "", errs.ErrInvalidArgument
	}
	err := m.repo.SaveGrant(ctx, Grant{ParentID: task.ParentID, Action: action, Pattern: pattern, CreatedAt: m.clock.Now()})
	return "session", operationError("save parent approval grant", err)
}

func (m *Manager) applySiblingGrants(ctx context.Context, parent string) error {
	tasks, err := m.repo.Tasks(ctx)
	if err != nil {
		return fmt.Errorf("list siblings for approval: %w", err)
	}
	for i := range tasks {
		task := &tasks[i]
		if task.ParentID != parent {
			continue
		}
		if err := m.routePending(ctx, task); err != nil {
			return err
		}
		if err := m.publish(ctx, task); err != nil {
			return err
		}
	}
	return nil
}
