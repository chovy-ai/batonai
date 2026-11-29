package task

import (
	"context"
	"fmt"
	"math"
	"sort"
	"strings"

	"github.com/chovy-ai/batonai/daemon/internal/modules/delegation/contract"
	"github.com/chovy-ai/batonai/shared/errs"
)

// GetTasks returns only requested cards, without exposing another module's storage.
func (m *Manager) GetTasks(ctx context.Context, ids []string) ([]contract.TaskState, error) {
	out := make([]contract.TaskState, 0, len(ids))
	for idIndex := range ids {
		id := ids[idIndex]
		state, err := m.stateByID(ctx, id)
		if err != nil {
			return nil, err
		}
		out = append(out, state)
	}
	return out, nil
}

func (m *Manager) stateByID(ctx context.Context, id string) (contract.TaskState, error) {
	r, err := m.repo.Task(ctx, id)
	if err != nil {
		return contract.TaskState{}, operationError("read delegated task", err)
	}
	return m.state(ctx, &r)
}

func (m *Manager) state(ctx context.Context, r *Record) (contract.TaskState, error) {
	out := contract.TaskState{TaskID: r.ID, Title: r.Title, Target: contract.Target{Kind: r.TargetKind, ID: r.TargetID, Name: r.TargetID}, Status: contract.Queued, UpdatedAt: r.CreatedAt}
	child, err := m.runtime.Get(ctx, r.ID)
	if err != nil {
		return out, fmt.Errorf("read delegated runtime: %w", err)
	}
	parent, err := m.runtime.Get(ctx, r.ParentID)
	if err != nil {
		return out, fmt.Errorf("read main runtime: %w", err)
	}
	childOwner, err := m.owners.State(ctx, &child)
	if err != nil {
		return out, operationError("read session owner", err)
	}
	out.Owner = childOwner.Owner
	parentOwner, err := m.owners.State(ctx, &parent)
	if err != nil {
		return out, operationError("read session owner", err)
	}
	out.Parent = parentOwner.Owner
	if childOwner.Name != "" && r.TargetKind == contract.TargetAgent {
		out.Target.Name = childOwner.Name
	}
	rounds, err := m.repo.Rounds(ctx, r.ID)
	if err != nil {
		return out, operationError("read assigned rounds", err)
	}
	out.Rounds = int32(min(len(rounds), math.MaxInt32))
	uses, err := m.repo.GrantUses(ctx, r.ID)
	if err != nil {
		return out, operationError("read automatic grant uses", err)
	}
	out.GrantUses = int32(min(len(uses), math.MaxInt32))
	if len(rounds) == 0 {
		return out, nil
	}
	round := rounds[len(rounds)-1]
	out.Status = round.Status
	out.UpdatedAt = round.UpdatedAt
	if round.TurnID == "" {
		return out, nil
	}
	content, err := m.runtime.ReadTurn(ctx, r.ID, round.TurnID)
	if err != nil {
		return out, fmt.Errorf("read delegated task round: %w", err)
	}
	for messageIndex := range content.Messages {
		message := content.Messages[messageIndex]
		if strings.TrimSpace(message.Text) != "" {
			out.LastMessagePreview = preview(message.Text, 160)
		}
	}
	if round.Status != contract.Running {
		return out, nil
	}
	err = m.pendingState(ctx, r.ID, &out, &content)
	return out, err
}

// ListSummaries counts active rounds and user-actionable waits by runtime owner.
func (m *Manager) ListSummaries(ctx context.Context) ([]contract.Summary, error) {
	tasks, err := m.repo.Tasks(ctx)
	if err != nil {
		return nil, operationError("list delegated tasks", err)
	}
	byParent := map[string]*contract.Summary{}
	for taskIndex := range tasks {
		task := tasks[taskIndex]
		state, err := m.state(ctx, &task)
		if err != nil {
			return nil, err
		}
		if !active(state.Status) {
			continue
		}
		key := state.Parent.Kind + ":" + state.Parent.ID
		sum := byParent[key]
		if sum == nil {
			sum = &contract.Summary{Parent: state.Parent}
			byParent[key] = sum
		}
		if state.Status != contract.Queued {
			sum.Running++
		}
		if state.Status == contract.WaitingApproval || state.Status == contract.WaitingAnswer {
			sum.Waiting++
		}
	}
	out := make([]contract.Summary, 0, len(byParent))
	for sumIndex := range byParent {
		sum := byParent[sumIndex]
		out = append(out, *sum)
	}
	sort.Slice(out, func(i, j int) bool { return out[i].Parent.Kind+out[i].Parent.ID < out[j].Parent.Kind+out[j].Parent.ID })
	return out, nil
}

func active(status string) bool {
	return status == contract.Queued || status == contract.Running || status == contract.WaitingApproval || status == contract.WaitingAnswer || status == contract.WaitingParent
}

// Read returns one assigned round's conclusion or bounded provider-neutral steps.
func (m *Manager) Read(ctx context.Context, caller contract.Caller, in contract.ReadInput) (contract.ReadResult, error) {
	parent, err := m.caller(ctx, caller, false)
	if err != nil {
		return contract.ReadResult{}, err
	}
	task, err := m.owned(ctx, parent.ID, in.TaskID)
	if err != nil {
		return contract.ReadResult{}, err
	}
	state, err := m.state(ctx, &task)
	if err != nil {
		return contract.ReadResult{}, err
	}
	out := contract.ReadResult{Task: state}
	rounds, err := m.repo.Rounds(ctx, task.ID)
	if err != nil {
		return out, operationError("read assigned rounds", err)
	}
	if len(rounds) == 0 {
		return out, nil
	}
	index := len(rounds) - 1
	if in.Round > 0 {
		index = int(in.Round) - 1
	}
	if index < 0 || index >= len(rounds) {
		return out, errs.ErrInvalidArgument
	}
	round := rounds[index]
	if round.TurnID == "" {
		return out, nil
	}
	switch in.View {
	case "", "summary":
		value, err := m.context.ReadResult(ctx, task.ID, round.TurnID)
		out.Result = &value
		return out, operationError("read task conclusion", err)
	case "steps":
		value, err := m.context.ListSteps(ctx, task.ID, round.TurnID, in.After, 50)
		out.Steps = &value
		return out, operationError("read task steps", err)
	case "step":
		value, err := m.context.ReadStep(ctx, task.ID, in.StepID)
		out.Step = &value
		return out, operationError("read task step", err)
	default:
		return out, errs.ErrInvalidArgument
	}
}

// ListGrantUses records only automatic uses, excluding a user's original click.
func (m *Manager) ListGrantUses(ctx context.Context, id string) ([]contract.GrantUse, error) {
	if _, err := m.repo.Task(ctx, id); err != nil {
		return nil, operationError("read delegated task", err)
	}
	out, err := m.repo.GrantUses(ctx, id)
	return out, operationError("read automatic grant uses", err)
}

func (m *Manager) publish(ctx context.Context, task *Record) error {
	state, err := m.state(ctx, task)
	if err != nil {
		return err
	}
	m.tx.AfterCommit(ctx, func(post context.Context) { m.publisher.Publish(post, &state) })
	return nil
}

func (m *Manager) pendingState(ctx context.Context, id string, out *contract.TaskState, content *contract.TurnContent) error {
	sort.SliceStable(content.Interactions, func(i, j int) bool {
		return content.Interactions[i].CreatedAt.Before(content.Interactions[j].CreatedAt)
	})
	for i := range content.Interactions {
		interaction := &content.Interactions[i]
		if interaction.Status != "pending" {
			continue
		}
		out.Interaction = interaction
		break
	}
	if out.Interaction == nil {
		return nil
	}
	if out.Interaction.Kind == "approval" {
		out.Status = contract.WaitingApproval
		return nil
	}
	out.Status = contract.WaitingAnswer
	questions, err := m.repo.Questions(ctx, id)
	if err != nil {
		return operationError("read routed questions", err)
	}
	for qIndex := range questions {
		q := questions[qIndex]
		if q.InteractionID == out.Interaction.ID {
			out.Question = &contract.Question{Route: q.Route, Note: q.Note, AnsweredBy: q.AnsweredBy}
			if q.Route == contract.RouteParent {
				out.Status = contract.WaitingParent
			}
			break
		}
	}
	return nil
}
