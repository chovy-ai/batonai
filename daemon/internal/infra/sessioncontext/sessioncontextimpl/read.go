package sessioncontextimpl

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"slices"
	"strings"
	"unicode/utf8"

	"github.com/chovy-ai/batonai/daemon/internal/infra/agentrun"
	"github.com/chovy-ai/batonai/daemon/internal/infra/sessioncontext"
)

func (s *Service) readTurn(ctx context.Context, id, turnID string) (agentrun.TurnContent, error) {
	content, err := s.sessions.ReadTurn(ctx, id, turnID)
	if errors.Is(err, sql.ErrNoRows) {
		return content, sessioncontext.ErrTurnNotFound
	}
	if err != nil {
		return content, fmt.Errorf("read session context turn: %w", err)
	}
	return content, nil
}

// ReadResult returns the last nonempty assistant message of the specified turn.
func (s *Service) ReadResult(ctx context.Context, id, turnID string) (sessioncontext.Result, error) {
	content, err := s.readTurn(ctx, id, turnID)
	if err != nil {
		return sessioncontext.Result{}, err
	}
	out := sessioncontext.Result{Status: content.Turn.Status, Error: content.Turn.Reason}
	for i := range slices.Backward(content.Messages) {
		message := content.Messages[i]
		if message.Role == agentrun.RoleAssistant && strings.TrimSpace(message.Text) != "" {
			out.Text = bounded(message.Text, sessioncontext.MaxResultBytes)
			break
		}
	}
	return out, nil
}

type recordedStep struct {
	item agentrun.Item
	seq  int64
}

func steps(events []agentrun.SessionEvent) ([]recordedStep, error) {
	out := []recordedStep{}
	positions := map[string]int{}
	for i := range events {
		event := &events[i]
		switch event.Type {
		case string(agentrun.EventItemDelta):
			if err := appendStepDelta(out, positions, event); err != nil {
				return nil, err
			}
		case string(agentrun.EventItemStarted), string(agentrun.EventItemUpdated), string(agentrun.EventItemCompleted):
			var item agentrun.Item
			if err := json.Unmarshal(event.Payload, &item); err != nil {
				return nil, fmt.Errorf("decode session step: %w", err)
			}
			if item.ParentItemID != "" || (item.Kind != agentrun.ItemCommand && item.Kind != agentrun.ItemFileChange && item.Kind != agentrun.ItemToolCall) {
				continue
			}
			step := recordedStep{item: item, seq: event.Seq}
			if position, found := positions[item.ID]; found {
				out[position] = step
			} else {
				positions[item.ID] = len(out)
				out = append(out, step)
			}
		}
	}
	return out, nil
}

func appendStepDelta(steps []recordedStep, positions map[string]int, event *agentrun.SessionEvent) error {
	position, found := positions[event.ItemID]
	if !found {
		return nil
	}
	var delta agentrun.Delta
	if err := json.Unmarshal(event.Payload, &delta); err != nil {
		return fmt.Errorf("decode session step delta: %w", err)
	}
	if delta.Field == agentrun.DeltaOutput {
		steps[position].item.Output += delta.Text
	}
	return nil
}

func stepSummary(item *agentrun.Item) sessioncontext.Step {
	out := sessioncontext.Step{ID: item.ID, Kind: item.Kind, Status: item.Status, Command: item.Command, ExitCode: item.ExitCode, Tool: item.Tool}
	if item.Changes != nil {
		for _, change := range *item.Changes {
			out.Paths = append(out.Paths, change.Path)
		}
	}
	return out
}

// ListSteps returns ordered top-level steps without their output.
func (s *Service) ListSteps(ctx context.Context, id, turnID, after string, limit int32) (sessioncontext.StepPage, error) {
	content, err := s.readTurn(ctx, id, turnID)
	if err != nil {
		return sessioncontext.StepPage{}, err
	}
	records, err := steps(content.Events)
	if err != nil {
		return sessioncontext.StepPage{}, err
	}
	if limit <= 0 || limit > sessioncontext.MaxSteps {
		limit = sessioncontext.MaxSteps
	}
	start := 0
	if after != "" {
		found := false
		for i := range records {
			if records[i].item.ID == after {
				start, found = i+1, true
				break
			}
		}
		if !found {
			return sessioncontext.StepPage{}, sessioncontext.ErrStepNotFound
		}
	}
	end := min(len(records), start+int(limit))
	out := sessioncontext.StepPage{Steps: []sessioncontext.Step{}}
	for i := start; i < end; i++ {
		record := &records[i]
		out.Steps = append(out.Steps, stepSummary(&record.item))
	}
	if end < len(records) {
		out.NextAfter = records[end-1].item.ID
	}
	return out, nil
}

func (s *Service) stepTurn(ctx context.Context, id, itemID string) (string, error) {
	var cursor int64
	for {
		page, err := s.sessions.ListEvents(ctx, id, cursor, 500)
		if errors.Is(err, sql.ErrNoRows) {
			return "", sessioncontext.ErrStepNotFound
		}
		if err != nil {
			return "", fmt.Errorf("find session step: %w", err)
		}
		for i := range page.Events {
			event := &page.Events[i]
			if event.ItemID == itemID && event.TurnID != "" {
				return event.TurnID, nil
			}
		}
		if len(page.Events) == 0 {
			return "", sessioncontext.ErrStepNotFound
		}
		next := page.Events[len(page.Events)-1].Seq
		if next <= cursor || next >= page.LastSeq {
			return "", sessioncontext.ErrStepNotFound
		}
		cursor = next
	}
}

// ReadStep resolves a locator within this session and returns bounded detail.
func (s *Service) ReadStep(ctx context.Context, id, itemID string) (sessioncontext.StepDetail, error) {
	turnID, err := s.stepTurn(ctx, id, itemID)
	if err != nil {
		return sessioncontext.StepDetail{}, err
	}
	content, err := s.readTurn(ctx, id, turnID)
	if err != nil {
		return sessioncontext.StepDetail{}, err
	}
	records, err := steps(content.Events)
	if err != nil {
		return sessioncontext.StepDetail{}, err
	}
	for i := range records {
		record := &records[i]
		if record.item.ID != itemID {
			continue
		}
		return s.stepDetail(ctx, id, record)
	}
	return sessioncontext.StepDetail{}, sessioncontext.ErrStepNotFound
}

func (s *Service) stepDetail(ctx context.Context, id string, record *recordedStep) (sessioncontext.StepDetail, error) {
	item := record.item
	out := sessioncontext.StepDetail{Step: stepSummary(&item), Output: bounded(item.Output, sessioncontext.MaxDetailBytes), Input: bounded(string(item.Input), sessioncontext.MaxDetailBytes), Result: bounded(string(item.Result), sessioncontext.MaxDetailBytes)}
	if item.Changes != nil {
		for i := range *item.Changes {
			change, err := s.sessions.ReadChange(ctx, id, record.seq, int32(i))
			if err != nil {
				return out, fmt.Errorf("read session step change: %w", err)
			}
			change.Diff = bounded(change.Diff, sessioncontext.MaxDetailBytes)
			out.Changes = append(out.Changes, change)
		}
	}
	return out, nil
}

func bounded(text string, limit int) string {
	if len(text) <= limit {
		return text
	}
	// Leave room for the omission marker and preserve complete UTF-8 code points.
	half := (limit - 80) / 2
	head, tail := half, len(text)-half
	for head > 0 && !utf8.RuneStart(text[head]) {
		head--
	}
	for tail < len(text) && !utf8.RuneStart(text[tail]) {
		tail++
	}
	return fmt.Sprintf("%s\n… [%d bytes omitted] …\n%s", text[:head], tail-head, text[tail:])
}
