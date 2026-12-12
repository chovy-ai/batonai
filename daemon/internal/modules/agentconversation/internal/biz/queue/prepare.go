package queue

import (
	"context"
	"encoding/json"
	"fmt"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/conversation"
)

// prepareTurn reads conversation-owned context using the supplied current session.
// It never writes storage or calls the provider; queue dispatch applies settings separately.
func (q *SubmissionQueue) prepareTurn(ctx context.Context, row *conversation.Record, session *conversation.RuntimeSession, item *contract.SubmitItem) (RuntimeSendInput, error) {
	input := RuntimeSendInput{
		Text: item.Text, Files: item.Files, Paths: item.Paths, Kind: item.Kind,
		ObserveWorkspace: true, Launch: conversation.LaunchFor(row, session),
	}
	q.applyMemoryTurn(ctx, row, session, &input)
	var err error
	input.ReferencePrefix, err = conversation.SideReferencePrefix(row)
	if err != nil {
		return RuntimeSendInput{}, fmt.Errorf("build side reference prefix: %w", err)
	}
	input.PromptPrefix, err = q.conv.ReferencePrefix(ctx, item.References)
	if err != nil {
		return RuntimeSendInput{}, fmt.Errorf("build conversation reference prefix: %w", err)
	}
	return input, nil
}

func (q *SubmissionQueue) applyMemoryTurn(
	ctx context.Context,
	row *conversation.Record,
	session *conversation.RuntimeSession,
	input *RuntimeSendInput,
) {
	if q.memory == nil || (session.ParentSessionID == "" && row.Kind != "assistant") {
		return
	}
	page, err := q.runtime.ListTurns(ctx, session.ID, 0, 1)
	first := err == nil && len(page.Turns) == 0
	var mem MemoryTurn
	if session.ParentSessionID != "" {
		mem = q.memory.PrepareWorkerTurn(ctx, session.ID, session.Cwd, first)
	} else {
		mem = q.memory.PrepareAssistantTurn(ctx, session.ID, session.Cwd, first)
	}
	if mem.Attached {
		input.Launch.MemoryAttached = true
		input.Launch.MemoryDirs = mem.WritableDirs
		if mem.Instructions != "" {
			if input.Launch.BaseInstructions != "" {
				input.Launch.BaseInstructions += "\n\n"
			}
			input.Launch.BaseInstructions += mem.Instructions
		}
		input.Context = mem.Reminder
	}
	if mem.Commit != nil {
		q.tx.AfterCommit(ctx, mem.Commit)
	}
}

// TurnPreparation describes read-only owner preparation for the runtime adapter.
type TurnPreparation struct {
	Hold     bool
	Settings contract.SettingsPatch
	Events   []conversation.RuntimeAppendEvent
	Input    RuntimeSendInput
}

// PrepareTurn reads owner context using the current session supplied by agentrun.
func (q *SubmissionQueue) PrepareTurn(ctx context.Context, session *conversation.RuntimeSession, request *contract.TurnRequest) (TurnPreparation, error) {
	var out TurnPreparation
	row, err := q.conv.ReadRecord(ctx, session.OwnerID)
	if err != nil {
		return out, fmt.Errorf("prepare conversation turn: %w", err)
	}
	if row.Archived && string(request.Trigger) != "resume" {
		out.Hold = true
		return out, nil
	}
	item, err := decodeItem(string(request.Submission.Item))
	if err != nil {
		return out, fmt.Errorf("prepare conversation turn: %w", err)
	}
	patch, err := itemPatch(&item)
	if err != nil {
		return out, fmt.Errorf("prepare conversation turn: %w", err)
	}
	next, err := conversation.MergeSettings(session.Settings, patch)
	if err != nil {
		return out, fmt.Errorf("prepare conversation turn: %w", err)
	}
	changes := map[string]string{}
	if next.Model != session.Settings.Model {
		changes["model"] = next.Model
	}
	if next.ReasoningEffort != session.Settings.ReasoningEffort {
		changes["reasoning_effort"] = next.ReasoningEffort
	}
	if next.ServiceTier != session.Settings.ServiceTier {
		changes["service_tier"] = next.ServiceTier
	}
	if next.PermissionMode != session.Settings.PermissionMode {
		changes["permission_mode"] = string(next.PermissionMode)
	}
	if len(changes) > 0 {
		payload, err := json.Marshal(struct {
			Settings map[string]string `json:"settings"`
		}{changes})
		if err != nil {
			return out, fmt.Errorf("encode prepared settings: %w", err)
		}
		out.Events = []conversation.RuntimeAppendEvent{{Type: contract.EventConversationUpdated, Payload: payload}}
	}
	out.Settings = patch
	out.Input, err = q.prepareTurn(ctx, &row, session, &item)
	return out, err
}
