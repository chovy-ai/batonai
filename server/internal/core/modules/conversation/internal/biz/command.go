package biz

import (
	"cmp"
	"context"
	"encoding/json"
	"errors"
	"fmt"

	"github.com/chovy-ai/batonai/server/internal/core/modules/conversation/contract"
)

// CommandRecord is a command to insert. The repository fills workspace, session, sandbox and seq
// from the locked session row (docs/domains/cloud-agent-design.md 7.1, 7.2).
type CommandRecord struct {
	ID              string
	Kind            string
	TurnID          string
	NativeSessionID string
	Payload         string
}

// InterruptResult tells whether an interrupt settled a turn that never reached the sandbox
// (no claim yet) or wrote an interrupt command for a claimed turn.
type InterruptResult struct {
	Turn    contract.Turn
	Settled bool
	LastSeq int64
}

// Command payloads are JSON whose field names match proto/batonai/executor/v1 so the sandbox can
// decode them with protojson. native_session_id is never repeated inside a payload: the sandbox
// takes it from the command.

// LaunchPayload mirrors executor.v1.LaunchConfig (only the fields phase 1 sets).
type LaunchPayload struct {
	Instructions           string `json:"instructions,omitempty"`
	DisableNativeSubagents bool   `json:"disable_native_subagents,omitempty"`
}

// OpenSpecPayload mirrors executor.v1.OpenSpec.
type OpenSpecPayload struct {
	Provider        string         `json:"provider,omitempty"`
	Cwd             string         `json:"cwd,omitempty"`
	Home            string         `json:"home,omitempty"`
	Model           string         `json:"model,omitempty"`
	ReasoningEffort string         `json:"reasoning_effort,omitempty"`
	PermissionMode  string         `json:"permission_mode,omitempty"`
	NativeRef       string         `json:"native_ref,omitempty"`
	Launch          *LaunchPayload `json:"launch,omitempty"`
}

// OpenPayload mirrors executor.v1.OpenRequest without native_session_id.
type OpenPayload struct {
	ConversationID string          `json:"conversation_id"`
	Spec           OpenSpecPayload `json:"spec"`
}

// TurnInputPayload mirrors executor.v1.TurnInput.
type TurnInputPayload struct {
	Text            string         `json:"text,omitempty"`
	Launch          *LaunchPayload `json:"launch,omitempty"`
	Compact         bool           `json:"compact,omitempty"`
	Model           string         `json:"model,omitempty"`
	ReasoningEffort string         `json:"reasoning_effort,omitempty"`
	Speed           string         `json:"speed,omitempty"`
}

// SendPayload mirrors executor.v1.SendRequest without native_session_id.
type SendPayload struct {
	TurnID string           `json:"turn_id"`
	Input  TurnInputPayload `json:"input"`
}

// TurnCommandPayload is the payload of a turn command: Open (idempotent) then Send, after closing
// the native session this turn retired, if any.
type TurnCommandPayload struct {
	CloseNativeSessionID string      `json:"close_native_session_id,omitempty"`
	Open                 OpenPayload `json:"open"`
	Send                 SendPayload `json:"send"`
}

// SteerPayload mirrors executor.v1.SteerRequest without native_session_id.
type SteerPayload struct {
	MessageID string           `json:"message_id"`
	Input     TurnInputPayload `json:"input"`
}

// AnswerValuesPayload mirrors executor.v1.AnswerValues.
type AnswerValuesPayload struct {
	Values []string `json:"values"`
}

// InteractionResponsePayload mirrors executor.v1.InteractionResponsePayload.
type InteractionResponsePayload struct {
	Status  string                         `json:"status"`
	Scope   string                         `json:"scope,omitempty"`
	Answers map[string]AnswerValuesPayload `json:"answers,omitempty"`
	Msg     string                         `json:"msg,omitempty"`
}

// RespondPayload mirrors executor.v1.RespondRequest without native_session_id.
type RespondPayload struct {
	InteractionID string                     `json:"interaction_id"`
	Response      InteractionResponsePayload `json:"response"`
}

// InterruptPayload mirrors executor.v1.InterruptRequest without native_session_id.
type InterruptPayload struct {
	TurnID string `json:"turn_id"`
}

// StopBackgroundTasksPayload mirrors executor.v1.StopBackgroundTasksRequest without native_session_id.
type StopBackgroundTasksPayload struct {
	TaskRefs []string `json:"task_refs,omitempty"`
}

// EncodePayload marshals a command payload.
func EncodePayload(v any) (string, error) {
	raw, err := json.Marshal(v)
	if err != nil {
		return "", fmt.Errorf("encode command payload: %w", err)
	}
	return string(raw), nil
}

// CreateTurnCommand writes the running turn's command with its payload fixed now: native session
// choice, handoff context and launch configuration (§7.1, §7.6). It is idempotent per turn.
func (m *Manager) CreateTurnCommand(ctx context.Context, conversationID, turnID string) (string, error) {
	sess, err := m.store.GetSession(ctx, conversationID)
	if err != nil {
		if errors.Is(err, ErrRecordNotFound) {
			return "", nil
		}
		return "", fmt.Errorf("load session for turn command: %w", err)
	}
	turn, err := m.store.GetTurn(ctx, turnID)
	if err != nil {
		if errors.Is(err, ErrRecordNotFound) {
			return "", nil
		}
		return "", fmt.Errorf("load turn for turn command: %w", err)
	}
	if turn.Status != contract.TurnStatusRunning {
		return "", nil
	}
	nativeID, nativeRef, retiredID, handoff, err := m.resolveTurnNative(ctx, &sess, &turn)
	if err != nil {
		return "", err
	}
	// Per-message overrides come from the turn's submission; the session holds the defaults.
	input := TurnInputPayload{Model: sess.Model, ReasoningEffort: sess.ReasoningEffort, Speed: sess.Speed}
	sub, found, err := m.store.GetTurnSubmission(ctx, turn.ID)
	if err != nil {
		return "", fmt.Errorf("load turn submission: %w", err)
	}
	if found {
		input.Text = sub.Text
		input.Compact = sub.Compact
		input.Model = cmp.Or(sub.Model, input.Model)
		input.ReasoningEffort = cmp.Or(sub.Effort, input.ReasoningEffort)
		input.Speed = cmp.Or(sub.Speed, input.Speed)
	} else {
		input.Text = m.latestUserPrompt(ctx, sess.ID)
	}
	if handoff != "" {
		input.Text = handoff + "\n" + input.Text
	}
	launch := &LaunchPayload{Instructions: contract.RouterInstructions, DisableNativeSubagents: true}
	input.Launch = launch
	payload, err := EncodePayload(TurnCommandPayload{
		CloseNativeSessionID: retiredID,
		Open: OpenPayload{
			ConversationID: sess.ID,
			Spec: OpenSpecPayload{
				Provider:        sess.Provider,
				Cwd:             sess.Cwd,
				Model:           sess.Model,
				ReasoningEffort: sess.ReasoningEffort,
				PermissionMode:  sess.PermissionMode,
				NativeRef:       nativeRef,
				Launch:          launch,
			},
		},
		Send: SendPayload{TurnID: turn.ID, Input: input},
	})
	if err != nil {
		return "", err
	}
	cmdID, err := m.ids.NewID()
	if err != nil {
		return "", fmt.Errorf("generate command id: %w", err)
	}
	created, err := m.store.CreateTurnCommand(ctx, sess.ID, &CommandRecord{
		ID:              cmdID,
		Kind:            contract.CommandKindTurn,
		TurnID:          turn.ID,
		NativeSessionID: nativeID,
		Payload:         payload,
	}, m.clock.Now().UTC())
	if err != nil {
		return "", fmt.Errorf("write turn command: %w", err)
	}
	if !created {
		m.logger.DebugContext(ctx, "turn command already written or turn ended", "conversation_id", sess.ID, "turn_id", turn.ID)
	}
	return sess.SandboxID, nil
}

// ListPendingCommands returns commands for sandboxID that the sandbox has not acknowledged.
func (m *Manager) ListPendingCommands(ctx context.Context, sandboxID string, limit int) ([]contract.Command, error) {
	if sandboxID == "" {
		return nil, fmt.Errorf("list pending commands: %w", contract.ErrInvalidArgument)
	}
	if limit <= 0 || limit > maxCommandBatch {
		limit = maxCommandBatch
	}
	cmds, err := m.store.ListPendingCommands(ctx, sandboxID, limit)
	if err != nil {
		return nil, fmt.Errorf("list pending commands: %w", err)
	}
	return cmds, nil
}

// MarkCommandsDelivered records that the sandbox stored these commands in its local queue.
func (m *Manager) MarkCommandsDelivered(ctx context.Context, sandboxID string, ids []string) error {
	if sandboxID == "" {
		return fmt.Errorf("mark commands delivered: %w", contract.ErrInvalidArgument)
	}
	if len(ids) == 0 {
		return nil
	}
	if err := m.store.MarkCommandsDelivered(ctx, sandboxID, ids, m.clock.Now().UTC()); err != nil {
		return fmt.Errorf("mark commands delivered: %w", err)
	}
	return nil
}

// ClaimCommand claims a turn command before the sandbox runs it (C23).
func (m *Manager) ClaimCommand(ctx context.Context, sandboxID, commandID, instanceID string) (string, error) {
	if sandboxID == "" || commandID == "" || instanceID == "" {
		return "", fmt.Errorf("claim command: %w", contract.ErrInvalidArgument)
	}
	res, err := m.store.ClaimCommand(ctx, sandboxID, commandID, instanceID, m.clock.Now().UTC())
	if err != nil {
		if errors.Is(err, ErrRecordNotFound) {
			return "", fmt.Errorf("claim command: %w", contract.ErrCommandNotFound.With("command_id", commandID))
		}
		return "", fmt.Errorf("claim command: %w", err)
	}
	return res, nil
}

// maxCommandBatch bounds one push or pull.
const maxCommandBatch = 100
