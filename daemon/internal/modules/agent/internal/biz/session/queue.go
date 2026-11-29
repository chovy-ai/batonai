package session

import (
	"context"
	"encoding/json"
	"fmt"
	"strings"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agent/contract"
	"github.com/chovy-ai/batonai/shared/errs"
)

// TurnPreparation is the agent-owned launch snapshot for one queued input.
type TurnPreparation struct {
	Hold     bool
	Settings contract.SettingsPatch
	Launch   *RuntimeLaunch
	Context  string
}

type submitItem struct {
	Text           string             `json:"text"`
	Files          []contract.FileRef `json:"files"`
	Paths          []contract.PathRef `json:"paths"`
	Kind           string             `json:"kind,omitempty"`
	PermissionMode string             `json:"permission_mode,omitempty"`
}

// PrepareTurn resolves current definition, local memory and permissions only when dispatching.
func (s *AgentSession) PrepareTurn(ctx context.Context, rt *RuntimeSession, request *contract.TurnRequest) (TurnPreparation, error) {
	rec, err := s.repo.GetByID(ctx, rt.OwnerID)
	if err != nil {
		return TurnPreparation{}, fmt.Errorf("read agent session for preparation: %w", err)
	}
	def, err := s.agents.GetAgent(ctx, rec.AgentID)
	if err != nil {
		return TurnPreparation{}, fmt.Errorf("read agent for preparation: %w", err)
	}
	if (rec.Archived || def.ArchivedAt != nil) && string(request.Trigger) != "resume" {
		return TurnPreparation{Hold: true}, nil
	}
	var item submitItem
	if err := json.Unmarshal(request.Submission.Item, &item); err != nil {
		return TurnPreparation{}, fmt.Errorf("decode agent queued input: %w", err)
	}
	page, err := s.runtime.ListTurns(ctx, rt.ID, 0, 1)
	if err != nil {
		return TurnPreparation{}, fmt.Errorf("read agent memory generation: %w", err)
	}
	instructions, reminder, commit := s.memory.PrepareContext(ctx, rec.AgentID, rec.ID, len(page.Turns) == 0)
	launch, err := s.buildLaunch(ctx, &rec, &def, rt.Provider, instructions)
	if err != nil {
		return TurnPreparation{}, err
	}
	out := TurnPreparation{Launch: launch, Context: reminder}
	if item.PermissionMode != "" {
		mode := item.PermissionMode
		out.Settings.PermissionMode = &mode
	}
	if commit != nil {
		s.tx.AfterCommit(ctx, commit)
	}
	return out, nil
}

// Submit validates user input and durably queues it. Provider work starts after commit.
func (s *AgentSession) Submit(ctx context.Context, key contract.SessionKey, raw json.RawMessage, requestID string) (contract.SubmitResult, error) {
	var item submitItem
	if err := json.Unmarshal(raw, &item); err != nil {
		return contract.SubmitResult{}, fmt.Errorf("decode agent submission: %w: %w", errs.ErrInvalidArgument, err)
	}
	if item.Kind != "" || (strings.TrimSpace(item.Text) == "" && len(item.Files)+len(item.Paths) == 0) {
		return contract.SubmitResult{}, errs.ErrInvalidArgument
	}
	var result contract.SubmitResult
	err := s.changeSession(ctx, key, func(ctx context.Context, rec *Record, _ *contract.Agent) error {
		if rec.Archived {
			return contract.ErrAgentArchived
		}
		var err error
		result, err = s.submit(ctx, rec, &contract.RuntimeSubmitInput{Item: raw, RequestID: requestID})
		return err
	})
	return result, err
}

func (s *AgentSession) submit(ctx context.Context, rec *Record, input *contract.RuntimeSubmitInput) (contract.SubmitResult, error) {
	result, err := s.runtime.Submit(ctx, rec.RuntimeSessionID, input)
	if err != nil {
		return result, fmt.Errorf("submit agent session input: %w", err)
	}
	rt, err := s.runtime.Get(ctx, rec.RuntimeSessionID)
	if err != nil {
		return result, fmt.Errorf("read submitted agent runtime: %w", err)
	}
	if err := s.recordEvents(ctx, rec, &rt, result.Events, true); err != nil {
		return result, err
	}
	followup := Followup(result.Followup)
	s.tx.AfterCommit(ctx, func(post context.Context) { s.runFollowup(post, rec.ID, followup) })
	return result, nil
}

// GetQueue reads a consistent queue snapshot after checking the owner.
func (s *AgentSession) GetQueue(ctx context.Context, key contract.SessionKey) (contract.QueueContent, error) {
	rec, err := s.repo.Get(ctx, key)
	if err != nil {
		return contract.QueueContent{}, fmt.Errorf("read queued agent session: %w", err)
	}
	result, err := s.runtime.GetQueue(ctx, rec.RuntimeSessionID)
	if err != nil {
		return result, fmt.Errorf("read agent queue: %w", err)
	}
	return result, nil
}

// UpdateQueue applies the user's revision-checked operation and publishes its changes.
func (s *AgentSession) UpdateQueue(ctx context.Context, key contract.SessionKey, action *contract.QueueAction) (contract.QueueResult, error) {
	var result contract.QueueResult
	err := s.changeAvailableSession(ctx, key, action.Type == "remove", func(ctx context.Context, rec *Record, _ *contract.Agent) error {
		if rec.Archived {
			return contract.ErrAgentArchived
		}
		if action.Type == "replace" {
			var item submitItem
			if json.Unmarshal([]byte(action.Item), &item) != nil || item.Kind != "" {
				return errs.ErrInvalidArgument
			}
		}
		var err error
		result, err = s.runtime.UpdateQueue(ctx, rec.RuntimeSessionID, action)
		if err != nil {
			return fmt.Errorf("update agent queue: %w", err)
		}
		rt, err := s.runtime.Get(ctx, rec.RuntimeSessionID)
		if err != nil {
			return fmt.Errorf("read agent queue runtime: %w", err)
		}
		if err := s.recordEvents(ctx, rec, &rt, result.Events, true); err != nil {
			return err
		}
		s.tx.AfterCommit(ctx, func(post context.Context) { s.runFollowup(post, rec.ID, Followup(result.Followup)) })
		return nil
	})
	return result, err
}

// GetSnapshot reads summary, transcript and queue at the same durable cursor.
func (s *AgentSession) GetSnapshot(ctx context.Context, key contract.SessionKey, limit int32) (contract.SessionSnapshot, error) {
	var out contract.SessionSnapshot
	err := s.tx.InReadTx(ctx, func(ctx context.Context) error {
		rec, err := s.repo.Get(ctx, key)
		if err != nil {
			return fmt.Errorf("read agent snapshot owner: %w", err)
		}
		out.Session, err = s.readSummary(ctx, &rec)
		if err != nil {
			return err
		}
		out.LastSeq = out.Session.LastSeq
		if limit <= 0 {
			limit = 20
		}
		out.Turns, err = s.runtime.ListTurns(ctx, rec.RuntimeSessionID, 0, limit)
		if err != nil {
			return fmt.Errorf("read agent snapshot turns: %w", err)
		}
		out.Queue, err = s.runtime.GetQueue(ctx, rec.RuntimeSessionID)
		if err != nil {
			return fmt.Errorf("read agent snapshot queue: %w", err)
		}
		return nil
	})
	if err != nil {
		return out, fmt.Errorf("read agent session snapshot: %w", err)
	}
	return out, nil
}
