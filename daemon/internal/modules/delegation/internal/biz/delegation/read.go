package delegation

import (
	"context"
	"fmt"
	"math"
	"slices"
	"sort"
	"strings"
	"unicode/utf8"

	"github.com/chovy-ai/batonai/daemon/internal/modules/delegation/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/delegation/internal/biz/task"
	"github.com/chovy-ai/batonai/daemon/internal/modules/delegation/internal/biz/tree"
	"github.com/chovy-ai/batonai/shared/errs"
)

// GetTasks returns committed TaskState cards for the requested child session IDs.
func (m *Manager) GetTasks(ctx context.Context, taskIDs []string) ([]contract.TaskState, error) {
	if len(taskIDs) == 0 {
		return nil, nil
	}
	var out []contract.TaskState
	err := m.tx.InReadTx(ctx, func(ctx context.Context) error {
		sessions, err := m.sessions.GetMany(ctx, taskIDs)
		if err != nil {
			return fmt.Errorf("read delegated sessions: %w", err)
		}
		out = make([]contract.TaskState, 0, len(sessions))
		for i := range sessions {
			if sessions[i].ParentSessionID == "" {
				continue
			}
			state, err := m.buildTaskState(ctx, &sessions[i])
			if err != nil {
				return err
			}
			out = append(out, state)
		}
		return nil
	})
	if err != nil {
		return nil, fmt.Errorf("get delegation tasks: %w", err)
	}
	return out, nil
}

// ListSummaries aggregates active and user-actionable waiting counts per root session across all depths.
func (m *Manager) ListSummaries(ctx context.Context) ([]contract.Summary, error) {
	var out []contract.Summary
	err := m.tx.InReadTx(ctx, func(ctx context.Context) error {
		ids, err := m.repo.ListTrackedChildIDs(ctx)
		if err != nil {
			return fmt.Errorf("list tracked child sessions: %w", err)
		}
		if len(ids) == 0 {
			return nil
		}
		sessions, err := m.sessions.GetMany(ctx, ids)
		if err != nil {
			return fmt.Errorf("read tracked child sessions: %w", err)
		}
		byRoot := map[string]*contract.Summary{}
		for i := range sessions {
			if err := m.accumulateSummary(ctx, byRoot, &sessions[i]); err != nil {
				return err
			}
		}
		out = make([]contract.Summary, 0, len(byRoot))
		for _, sum := range byRoot {
			out = append(out, *sum)
		}
		sort.Slice(out, func(i, j int) bool { return out[i].Parent.ID < out[j].Parent.ID })
		return nil
	})
	if err != nil {
		return nil, fmt.Errorf("list delegation summaries: %w", err)
	}
	return out, nil
}

func (m *Manager) accumulateSummary(ctx context.Context, byRoot map[string]*contract.Summary, s *SessionInfo) error {
	if s.ParentSessionID == "" {
		return nil
	}
	state, err := m.buildTaskState(ctx, s)
	if err != nil {
		return err
	}
	if !task.IsActive(state.Status) {
		return nil
	}
	rootID := tree.RootOf(s.ID, s.RootSessionID)
	sum := byRoot[rootID]
	if sum == nil {
		sum = &contract.Summary{Parent: contract.Owner{ID: rootID}}
		byRoot[rootID] = sum
	}
	if state.Status != contract.Queued {
		sum.Running++
	}
	if state.Status == contract.WaitingApproval || state.Status == contract.WaitingAnswer {
		sum.Waiting++
	}
	return nil
}

// Read returns one assigned round's conclusion, ordered steps, or one bounded step detail.
func (m *Manager) Read(ctx context.Context, caller contract.Caller, in contract.ReadInput) (contract.ReadResult, error) {
	parent, err := m.authenticateCaller(ctx, caller, true)
	if err != nil {
		return contract.ReadResult{}, err
	}
	child, err := m.ownedChild(ctx, parent.ID, in.TaskID)
	if err != nil {
		return contract.ReadResult{}, err
	}
	state, err := m.buildTaskState(ctx, &child)
	if err != nil {
		return contract.ReadResult{}, err
	}
	out := contract.ReadResult{Task: state}
	rounds, err := m.repo.ListRoundsByChild(ctx, child.ID)
	if err != nil {
		return out, fmt.Errorf("read child rounds: %w", err)
	}
	assigned := task.AssignedRounds(rounds)
	if len(assigned) == 0 {
		return out, nil
	}
	idx := len(assigned) - 1
	if in.Round > 0 {
		idx = int(in.Round) - 1
	}
	if idx < 0 || idx >= len(assigned) {
		return out, errs.ErrInvalidArgument
	}
	selected := assigned[idx]
	if selected.TurnID == "" {
		return out, nil
	}
	switch in.View {
	case "", "result", "summary":
		res, err := m.sessions.ReadResult(ctx, child.ID, selected.TurnID)
		if err != nil {
			return out, fmt.Errorf("read delegated result: %w", err)
		}
		out.Result = &res
		return out, nil
	case "steps":
		page, err := m.sessions.ListSteps(ctx, child.ID, selected.TurnID, in.After, 50)
		if err != nil {
			return out, fmt.Errorf("list delegated steps: %w", err)
		}
		out.Steps = &page
		return out, nil
	case "step":
		detail, err := m.sessions.ReadStep(ctx, child.ID, in.StepID)
		if err != nil {
			return out, fmt.Errorf("read delegated step: %w", err)
		}
		out.Step = &detail
		return out, nil
	default:
		return out, errs.ErrInvalidArgument
	}
}

// ListGrantUses returns automatic approval annotations for one child task.
func (m *Manager) ListGrantUses(ctx context.Context, taskID string) ([]contract.GrantUse, error) {
	child, ok, err := m.sessions.Get(ctx, taskID)
	if err != nil {
		return nil, fmt.Errorf("read task for grant uses: %w", err)
	}
	if !ok || child.ParentSessionID == "" {
		return nil, contract.ErrTaskNotFound
	}
	uses, err := m.repo.ListGrantUsesByChild(ctx, taskID)
	if err != nil {
		return nil, fmt.Errorf("read delegation grant uses: %w", err)
	}
	return uses, nil
}

func (m *Manager) getTaskByID(ctx context.Context, childID string) (contract.TaskState, error) {
	var state contract.TaskState
	err := m.tx.InReadTx(ctx, func(ctx context.Context) error {
		child, ok, err := m.sessions.Get(ctx, childID)
		if err != nil {
			return fmt.Errorf("read child session: %w", err)
		}
		if !ok {
			return contract.ErrTaskNotFound
		}
		state, err = m.buildTaskState(ctx, &child)
		return err
	})
	if err != nil {
		return contract.TaskState{}, fmt.Errorf("read delegation task: %w", err)
	}
	return state, nil
}

func (m *Manager) publishChild(ctx context.Context, childID string) error {
	child, ok, err := m.sessions.Get(ctx, childID)
	if err != nil {
		return fmt.Errorf("read child for publish: %w", err)
	}
	if !ok || child.ParentSessionID == "" {
		return nil
	}
	state, err := m.buildTaskState(ctx, &child)
	if err != nil {
		return err
	}
	m.tx.AfterCommit(ctx, func(postCtx context.Context) {
		if m.publisher != nil {
			m.publisher.Publish(postCtx, &state)
		}
	})
	return nil
}

func (m *Manager) buildTaskState(ctx context.Context, child *SessionInfo) (contract.TaskState, error) {
	rounds, err := m.repo.ListRoundsByChild(ctx, child.ID)
	if err != nil {
		return contract.TaskState{}, fmt.Errorf("read child rounds: %w", err)
	}
	uses, err := m.repo.ListGrantUsesByChild(ctx, child.ID)
	if err != nil {
		return contract.TaskState{}, fmt.Errorf("read child grant uses: %w", err)
	}
	target := m.targetOf(ctx, child)
	runningChildren, err := m.countRunningChildren(ctx, child.ID)
	if err != nil {
		return contract.TaskState{}, err
	}
	state := contract.TaskState{
		TaskID:          child.ID,
		Parent:          contract.Owner{ID: child.ParentSessionID},
		Owner:           contract.Owner{ID: child.ID, AgentID: child.AgentID},
		Target:          target,
		Title:           child.Title,
		Status:          contract.Queued,
		Rounds:          clampInt32(len(task.AssignedRounds(rounds))),
		Depth:           clampInt32(child.Depth),
		RootSessionID:   tree.RootOf(child.ID, child.RootSessionID),
		RunningChildren: runningChildren,
		GrantUses:       clampInt32(len(uses)),
		UpdatedAt:       child.CreatedAt,
	}
	latest, ok := task.LatestRound(rounds)
	if !ok {
		return state, nil
	}
	snap, turnInfo, err := m.roundSnapshotWithTurn(ctx, child.ID, &latest)
	if err != nil {
		return contract.TaskState{}, err
	}
	state.Status = task.DeriveStatus(&latest, snap)
	if turnInfo != nil {
		if !turnInfo.UpdatedAt.IsZero() {
			state.UpdatedAt = turnInfo.UpdatedAt
		}
		if strings.TrimSpace(turnInfo.FirstMsgText) != "" {
			state.LastMessagePreview = previewText(turnInfo.FirstMsgText, 160)
		}
	}
	if state.Status == contract.Running {
		if err := m.applyPendingInteraction(ctx, child.ID, &state); err != nil {
			return contract.TaskState{}, err
		}
	}
	return state, nil
}

func (m *Manager) applyPendingInteraction(ctx context.Context, childID string, state *contract.TaskState) error {
	pending, err := m.sessions.ListInteractions(ctx, childID, true)
	if err != nil {
		return fmt.Errorf("list pending child interactions: %w", err)
	}
	if len(pending) == 0 {
		return nil
	}
	first := pending[0]
	state.Interaction = &first
	if first.Kind == "approval" {
		state.Status = contract.WaitingApproval
		return nil
	}
	state.Status = contract.WaitingAnswer
	q, ok, err := m.repo.GetQuestion(ctx, childID, first.ID)
	if err != nil {
		return fmt.Errorf("read routed question: %w", err)
	}
	if ok {
		state.Question = &contract.Question{Route: q.Route, Note: q.Note, AnsweredBy: q.AnsweredBy}
		if q.Route == contract.RouteParent {
			state.Status = contract.WaitingParent
		}
	}
	return nil
}

func (m *Manager) countRunningChildren(ctx context.Context, sessionID string) (int32, error) {
	children, err := m.sessions.ChildSessions(ctx, sessionID)
	if err != nil {
		return 0, fmt.Errorf("list children for count: %w", err)
	}
	var count int32
	for i := range children {
		if children[i].RunningTurnID != "" {
			count++
		}
	}
	return count, nil
}

func (m *Manager) targetOf(ctx context.Context, child *SessionInfo) contract.Target {
	if child.AgentID != "" {
		spec, ok, err := m.agents.GetAgent(ctx, child.AgentID)
		if err == nil && ok {
			return contract.Target{Kind: contract.TargetAgent, ID: spec.ID, Name: spec.Name, Description: spec.Description}
		}
		return contract.Target{Kind: contract.TargetAgent, ID: child.AgentID, Name: child.AgentID}
	}
	return contract.Target{Kind: contract.TargetProvider, ID: child.Provider, Name: child.Provider}
}

func (m *Manager) roundSnapshot(ctx context.Context, childID string, r *task.Round) (task.TurnSnapshot, error) {
	snap, _, err := m.roundSnapshotWithTurn(ctx, childID, r)
	return snap, err
}

func (m *Manager) roundSnapshotWithTurn(ctx context.Context, childID string, r *task.Round) (task.TurnSnapshot, *TurnInfo, error) {
	if r.TurnID != "" {
		turnInfo, ok, err := m.findTurnByID(ctx, childID, r.TurnID)
		if err != nil {
			return task.TurnSnapshot{}, nil, err
		}
		if ok {
			return task.TurnSnapshot{
				HasTurn:    true,
				TurnStatus: turnInfo.Status,
				ReasonCode: turnInfo.ReasonCode,
			}, &turnInfo, nil
		}
	}
	queuedIDs, _, err := m.sessions.QueuedSubmissionIDs(ctx, childID)
	if err != nil {
		return task.TurnSnapshot{}, nil, fmt.Errorf("read child queue: %w", err)
	}
	inQueue := slices.Contains(queuedIDs, r.ActiveSubmissionID())
	return task.TurnSnapshot{HasTurn: false, InQueue: inQueue}, nil, nil
}

func (m *Manager) findTurnByID(ctx context.Context, sessionID, turnID string) (TurnInfo, bool, error) {
	var before int64
	for {
		turns, hasOlder, err := m.sessions.ListTurns(ctx, sessionID, before, 100)
		if err != nil {
			return TurnInfo{}, false, fmt.Errorf("list turns for lookup: %w", err)
		}
		for i := range turns {
			if turns[i].ID == turnID {
				return turns[i], true, nil
			}
			if before == 0 || turns[i].Index < before {
				before = turns[i].Index
			}
		}
		if !hasOlder || len(turns) == 0 {
			return TurnInfo{}, false, nil
		}
	}
}

func previewText(text string, maxRunes int) string {
	text = strings.Join(strings.Fields(text), " ")
	if utf8.RuneCountInString(text) <= maxRunes {
		return text
	}
	runes := []rune(text)
	return string(runes[:maxRunes])
}

func clampInt32(n int) int32 {
	if n <= 0 {
		return 0
	}
	if n > math.MaxInt32 {
		return math.MaxInt32
	}
	return int32(n)
}
