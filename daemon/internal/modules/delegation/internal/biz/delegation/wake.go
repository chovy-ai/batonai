package delegation

import (
	"context"
	"fmt"
	"slices"

	"github.com/chovy-ai/batonai/daemon/internal/modules/delegation/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/delegation/internal/biz/report"
	"github.com/chovy-ai/batonai/daemon/internal/modules/delegation/internal/biz/task"
	"github.com/chovy-ai/batonai/daemon/internal/modules/delegation/internal/biz/tree"
)

const errDaemonRestartedCode = 202014

type reportableRound struct {
	child  SessionInfo
	rounds []task.Round
	round  task.Round
	status string
}

func (m *Manager) wakeParent(ctx context.Context, parentID string) error {
	parentState, ok, err := m.sessions.State(ctx, parentID)
	if err != nil {
		return fmt.Errorf("read parent state for wake: %w", err)
	}
	if !ok || parentState.RootArchived {
		return nil
	}
	canWake, err := m.prepareWakeRecipient(ctx, &parentState)
	if err != nil || !canWake {
		return err
	}
	children, err := m.sessions.ChildSessions(ctx, parentID)
	if err != nil {
		return fmt.Errorf("list direct children for wake: %w", err)
	}
	queuedParentIDs, _, err := m.sessions.QueuedSubmissionIDs(ctx, parentID)
	if err != nil {
		return fmt.Errorf("read parent queue for wake: %w", err)
	}
	ready, wakeID, otherActive, err := m.collectWakeBatch(ctx, children, queuedParentIDs)
	if err != nil || len(ready) == 0 {
		return err
	}
	entries, err := m.buildReportEntries(ctx, ready)
	if err != nil {
		return err
	}
	body := report.FormatWakeContext(parentState.Depth, entries, otherActive)
	spec := &SendSpec{
		Kind:    "delegation",
		Text:    "子任务已完成",
		Context: body,
	}
	subID, turnID, err := m.deliverWake(ctx, &parentState, wakeID, spec)
	if err != nil {
		return err
	}
	reportedNow := turnID != ""
	for i := range ready {
		r := ready[i].round
		r.WakeSubmissionID = subID
		if reportedNow {
			r.Reported = true
		}
		if err := m.repo.UpdateRound(ctx, &r); err != nil {
			return fmt.Errorf("record wake on round: %w", err)
		}
	}
	if reportedNow && parentState.Depth == tree.DepthChild {
		if err := m.ensureWokenRound(ctx, parentID, subID, turnID); err != nil {
			return err
		}
		return m.publishChild(ctx, parentID)
	}
	return nil
}

func (m *Manager) prepareWakeRecipient(ctx context.Context, parentState *SessionState) (bool, error) {
	if parentState.Depth != tree.DepthChild {
		return true, nil
	}
	parentRounds, err := m.repo.ListRoundsByChild(ctx, parentState.SessionID)
	if err != nil {
		return false, fmt.Errorf("read depth-1 parent rounds: %w", err)
	}
	if task.IsCancelledTask(parentRounds) {
		return false, nil
	}
	if parentState.QueuePaused {
		if err := m.sessions.ResumeQueue(ctx, parentState.SessionID); err != nil {
			return false, fmt.Errorf("resume depth-1 parent queue: %w", err)
		}
	}
	return true, nil
}

func (m *Manager) collectWakeBatch(
	ctx context.Context,
	children []SessionInfo,
	queuedParentIDs []string,
) (ready []reportableRound, pendingWakeID string, otherActive []report.ChildBrief, err error) {
	for i := range children {
		childReady, wakeID, activeBrief, err := m.collectChildWakeRounds(ctx, &children[i], queuedParentIDs)
		if err != nil {
			return nil, "", nil, err
		}
		ready = append(ready, childReady...)
		if pendingWakeID == "" && wakeID != "" {
			pendingWakeID = wakeID
		}
		if activeBrief != nil {
			otherActive = append(otherActive, *activeBrief)
		}
	}
	return ready, pendingWakeID, otherActive, nil
}

func (m *Manager) collectChildWakeRounds(
	ctx context.Context,
	child *SessionInfo,
	queuedParentIDs []string,
) (ready []reportableRound, pendingWakeID string, activeBrief *report.ChildBrief, err error) {
	rounds, err := m.repo.ListRoundsByChild(ctx, child.ID)
	if err != nil {
		return nil, "", nil, fmt.Errorf("read child rounds for wake: %w", err)
	}
	for j := range rounds {
		r := rounds[j]
		if r.Reported || r.Cancelled {
			continue
		}
		snap, err := m.roundSnapshot(ctx, child.ID, &r)
		if err != nil {
			return nil, "", nil, err
		}
		status := task.DeriveStatus(&r, snap)
		if !task.IsTerminal(status) || status == contract.Cancelled {
			continue
		}
		if pendingWakeID == "" && r.WakeSubmissionID != "" && slices.Contains(queuedParentIDs, r.WakeSubmissionID) {
			pendingWakeID = r.WakeSubmissionID
		}
		ready = append(ready, reportableRound{child: *child, rounds: rounds, round: r, status: status})
	}
	if len(ready) > 0 {
		return ready, pendingWakeID, nil, nil
	}
	state, err := m.buildTaskState(ctx, child)
	if err != nil {
		return nil, "", nil, err
	}
	if task.IsActive(state.Status) {
		brief := report.ChildBrief{ID: child.ID, Title: child.Title, Status: state.Status}
		return nil, "", &brief, nil
	}
	return nil, "", nil, nil
}

func (m *Manager) buildReportEntries(ctx context.Context, ready []reportableRound) ([]report.Entry, error) {
	entries := make([]report.Entry, 0, len(ready))
	for i := range ready {
		item := &ready[i]
		entry := report.Entry{
			ChildID:            item.child.ID,
			Title:              item.child.Title,
			Round:              item.round.Number,
			AssignedRoundIndex: task.AssignedIndex(item.rounds, item.round.Number),
			Origin:             item.round.Origin,
			Status:             item.status,
		}
		if item.round.TurnID != "" {
			res, err := m.sessions.ReadResult(ctx, item.child.ID, item.round.TurnID)
			if err != nil {
				return nil, fmt.Errorf("read finished round result: %w", err)
			}
			entry.ResultText = res.Text
			if res.Error != nil {
				entry.ErrorMsg = res.Error.Msg
			}
		}
		subChildren, err := m.activeChildBriefs(ctx, item.child.ID)
		if err != nil {
			return nil, err
		}
		entry.OutstandingChildren = subChildren
		entries = append(entries, entry)
	}
	return entries, nil
}

func (m *Manager) activeChildBriefs(ctx context.Context, parentID string) ([]report.ChildBrief, error) {
	children, err := m.sessions.ChildSessions(ctx, parentID)
	if err != nil {
		return nil, fmt.Errorf("list sub-children for report: %w", err)
	}
	var out []report.ChildBrief
	for i := range children {
		state, err := m.buildTaskState(ctx, &children[i])
		if err != nil {
			return nil, err
		}
		if task.IsActive(state.Status) {
			out = append(out, report.ChildBrief{ID: children[i].ID, Title: children[i].Title, Status: state.Status})
		}
	}
	return out, nil
}

func (m *Manager) deliverWake(ctx context.Context, parent *SessionState, wakeID string, spec *SendSpec) (submissionID, turnID string, err error) {
	if wakeID != "" {
		amended, err := m.sessions.Amend(ctx, parent.SessionID, wakeID, spec)
		if err != nil {
			return "", "", fmt.Errorf("amend pending wake: %w", err)
		}
		if amended {
			return wakeID, "", nil
		}
	}
	if report.ShouldHoldForRestart(parent.Depth, parent.InterruptedByRestart) {
		spec.HoldForRestart = true
	}
	sent, err := m.sessions.Send(ctx, parent.SessionID, spec)
	if err != nil {
		return "", "", fmt.Errorf("send parent wake: %w", err)
	}
	return sent.SubmissionID, sent.TurnID, nil
}

func (m *Manager) attachUnreportedGrandchildren(ctx context.Context, depth1ID string) (string, error) {
	children, err := m.sessions.ChildSessions(ctx, depth1ID)
	if err != nil {
		return "", fmt.Errorf("list grandchildren for send attach: %w", err)
	}
	ready, _, _, err := m.collectWakeBatch(ctx, children, nil)
	if err != nil || len(ready) == 0 {
		return "", err
	}
	entries, err := m.buildReportEntries(ctx, ready)
	if err != nil {
		return "", err
	}
	for i := range ready {
		r := ready[i].round
		r.Reported = true
		r.WakeSubmissionID = ""
		if err := m.repo.UpdateRound(ctx, &r); err != nil {
			return "", fmt.Errorf("mark attached grandchild round reported: %w", err)
		}
	}
	return report.FormatAttachedContext(entries), nil
}

func (m *Manager) withdrawChildWakes(ctx context.Context, depth1ID string) error {
	children, err := m.sessions.ChildSessions(ctx, depth1ID)
	if err != nil {
		return fmt.Errorf("list grandchildren for wake withdrawal: %w", err)
	}
	withdrawn := map[string]bool{}
	for i := range children {
		rounds, err := m.repo.ListUnreportedRoundsByChild(ctx, children[i].ID)
		if err != nil {
			return fmt.Errorf("read unreported grandchild rounds: %w", err)
		}
		for j := range rounds {
			r := rounds[j]
			if r.WakeSubmissionID == "" {
				continue
			}
			if !withdrawn[r.WakeSubmissionID] {
				if _, err := m.sessions.Withdraw(ctx, depth1ID, r.WakeSubmissionID); err != nil {
					return fmt.Errorf("withdraw queued wake to cancelled depth-1 task: %w", err)
				}
				withdrawn[r.WakeSubmissionID] = true
			}
			r.WakeSubmissionID = ""
			if err := m.repo.UpdateRound(ctx, &r); err != nil {
				return fmt.Errorf("clear withdrawn wake on grandchild round: %w", err)
			}
		}
	}
	return nil
}

func (m *Manager) ensureWokenRound(ctx context.Context, childID, submissionID, turnID string) error {
	rounds, err := m.repo.ListRoundsByChild(ctx, childID)
	if err != nil {
		return fmt.Errorf("read rounds for woken insert: %w", err)
	}
	for i := range rounds {
		if rounds[i].SubmissionID == submissionID {
			if rounds[i].TurnID == "" && turnID != "" {
				rounds[i].TurnID = turnID
				if err := m.repo.UpdateRound(ctx, &rounds[i]); err != nil {
					return fmt.Errorf("bind woken round turn: %w", err)
				}
			}
			return nil
		}
	}
	r := &task.Round{
		ChildSessionID: childID,
		Number:         task.NextRoundNumber(rounds),
		Origin:         contract.OriginWoken,
		SubmissionID:   submissionID,
		TurnID:         turnID,
	}
	if err := m.repo.InsertRound(ctx, r); err != nil {
		return fmt.Errorf("insert woken round: %w", err)
	}
	return nil
}
