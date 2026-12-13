package delegation

import (
	"context"
	"encoding/json"
	"fmt"
	"slices"

	"github.com/chovy-ai/batonai/daemon/internal/modules/delegation/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/delegation/internal/biz/task"
	"github.com/chovy-ai/batonai/daemon/internal/modules/delegation/internal/biz/tree"
)

const continueAfterRestartText = "上一轮被重启打断，请继续。"

// ObserveEvents enqueues post-commit event reconciliation keyed by the relevant parent session.
func (m *Manager) ObserveEvents(ctx context.Context, sessionID string, events []EventInfo) {
	if len(events) == 0 || m.jobs == nil {
		return
	}
	copied := slices.Clone(events)
	info, ok, err := m.sessions.Get(ctx, sessionID)
	if err != nil || !ok {
		return
	}
	// If this is a child session, process its child lifecycle under its parent's job key.
	if info.ParentSessionID != "" {
		parentKey := info.ParentSessionID
		m.jobs.Enqueue(parentKey, func(jobCtx context.Context) error {
			return m.processChildEvents(jobCtx, sessionID, parentKey, copied)
		})
	}
	// If this session can hold wakes or questions (depth 0 or depth 1), also handle parent-side events under its own key.
	if tree.CanDelegate(info.Depth) {
		m.jobs.Enqueue(sessionID, func(jobCtx context.Context) error {
			return m.processParentEvents(jobCtx, sessionID, info.Depth, copied)
		})
	}
}

// Recover reconciles durable delegation rounds and open questions once at startup after agentconversation recovery.
func (m *Manager) Recover(ctx context.Context) error {
	var childIDs []string
	err := m.tx.InReadTx(ctx, func(ctx context.Context) error {
		var err error
		childIDs, err = m.repo.ListTrackedChildIDs(ctx)
		if err != nil {
			return fmt.Errorf("read tracked child IDs: %w", err)
		}
		return nil
	})
	if err != nil {
		return fmt.Errorf("list delegation children for recovery: %w", err)
	}
	parents := map[string]bool{}
	for _, childID := range childIDs {
		if err := m.tx.InTx(ctx, func(ctx context.Context) error {
			parentID, err := m.recoverChild(ctx, childID)
			if err != nil {
				return err
			}
			if parentID != "" {
				parents[parentID] = true
			}
			return nil
		}); err != nil {
			return fmt.Errorf("recover delegated child %q: %w", childID, err)
		}
	}
	for parentID := range parents {
		if err := m.tx.InTx(ctx, func(ctx context.Context) error {
			return m.wakeParent(ctx, parentID)
		}); err != nil {
			return fmt.Errorf("recover parent wake %q: %w", parentID, err)
		}
	}
	return m.recoverOpenQuestions(ctx)
}

func (m *Manager) processChildEvents(ctx context.Context, childID, parentID string, events []EventInfo) error {
	if err := m.tx.InTx(ctx, func(ctx context.Context) error {
		child, ok, err := m.sessions.Get(ctx, childID)
		if err != nil {
			return fmt.Errorf("read child session for events: %w", err)
		}
		if !ok {
			return nil
		}
		if err := m.bindChildMessages(ctx, childID, events); err != nil {
			return err
		}
		if err := m.closeQuestions(ctx, childID); err != nil {
			return err
		}
		if _, err := m.routePendingInteractions(ctx, &child); err != nil {
			return err
		}
		if err := m.publishChild(ctx, childID); err != nil {
			return err
		}
		return m.wakeParent(ctx, parentID)
	}); err != nil {
		return fmt.Errorf("process child events: %w", err)
	}
	return nil
}

func (m *Manager) processParentEvents(ctx context.Context, holderID string, holderDepth int, events []EventInfo) error {
	if err := m.tx.InTx(ctx, func(ctx context.Context) error {
		for i := range events {
			ev := &events[i]
			switch ev.Type {
			case "message.created":
				if err := m.handleParentMessage(ctx, holderID, holderDepth, ev.Payload); err != nil {
					return err
				}
			case "turn.completed":
				if ev.TurnID != "" {
					if err := m.fallbackUnansweredQuestions(ctx, holderID, ev.TurnID); err != nil {
						return err
					}
				}
			}
		}
		return nil
	}); err != nil {
		return fmt.Errorf("process parent events: %w", err)
	}
	return nil
}

func (m *Manager) bindChildMessages(ctx context.Context, childID string, events []EventInfo) error {
	rounds, err := m.repo.ListRoundsByChild(ctx, childID)
	if err != nil {
		return fmt.Errorf("read child rounds for bind: %w", err)
	}
	for i := range events {
		if events[i].Type != "message.created" {
			continue
		}
		var msg struct {
			SubmissionID string `json:"submission_id"`
			TurnID       string `json:"turn_id"`
		}
		if json.Unmarshal(events[i].Payload, &msg) != nil || msg.SubmissionID == "" || msg.TurnID == "" {
			continue
		}
		for j := range rounds {
			r := &rounds[j]
			if r.MatchesSubmission(msg.SubmissionID) && r.TurnID != msg.TurnID {
				r.TurnID = msg.TurnID
				if err := m.repo.UpdateRound(ctx, r); err != nil {
					return fmt.Errorf("bind round turn: %w", err)
				}
			}
		}
	}
	return nil
}

func decodeSubmissionEvent(payload json.RawMessage) (submissionID, turnID string, ok bool) {
	var msg struct {
		SubmissionID string `json:"submission_id"`
		TurnID       string `json:"turn_id"`
	}
	if json.Unmarshal(payload, &msg) != nil || msg.SubmissionID == "" {
		return "", "", false
	}
	return msg.SubmissionID, msg.TurnID, true
}

func (m *Manager) handleParentMessage(ctx context.Context, holderID string, holderDepth int, payload json.RawMessage) error {
	submissionID, turnID, ok := decodeSubmissionEvent(payload)
	if !ok {
		return nil
	}
	if err := m.markWakeReported(ctx, holderID, holderDepth, submissionID, turnID); err != nil {
		return err
	}
	return m.bindQuestionTurn(ctx, holderID, submissionID, turnID)
}

func (m *Manager) markWakeReported(ctx context.Context, holderID string, holderDepth int, submissionID, turnID string) error {
	wakeRounds, err := m.repo.ListRoundsByWake(ctx, submissionID)
	if err != nil {
		return fmt.Errorf("list rounds by wake: %w", err)
	}
	if len(wakeRounds) == 0 {
		return nil
	}
	for i := range wakeRounds {
		r := wakeRounds[i]
		if r.Reported {
			continue
		}
		r.Reported = true
		if err := m.repo.UpdateRound(ctx, &r); err != nil {
			return fmt.Errorf("mark wake round reported: %w", err)
		}
	}
	if holderDepth != tree.DepthChild || turnID == "" {
		return nil
	}
	if err := m.ensureWokenRound(ctx, holderID, submissionID, turnID); err != nil {
		return err
	}
	return m.publishChild(ctx, holderID)
}

func (m *Manager) bindQuestionTurn(ctx context.Context, holderID, submissionID, turnID string) error {
	if turnID == "" {
		return nil
	}
	openQuestions, err := m.repo.ListOpenQuestionsByHolder(ctx, holderID)
	if err != nil {
		return fmt.Errorf("list open questions for parent bind: %w", err)
	}
	for i := range openQuestions {
		q := openQuestions[i]
		if q.SubmissionID != submissionID || q.ParentTurnID == turnID {
			continue
		}
		q.ParentTurnID = turnID
		if _, err := m.repo.UpdateQuestionCompare(ctx, &q, q.Route, q.HolderSessionID); err != nil {
			return fmt.Errorf("bind question parent turn: %w", err)
		}
	}
	return nil
}

func (m *Manager) recoverChild(ctx context.Context, childID string) (string, error) {
	child, ok, err := m.sessions.Get(ctx, childID)
	if err != nil {
		return "", fmt.Errorf("read child session for recovery: %w", err)
	}
	if !ok || child.ParentSessionID == "" {
		return "", nil
	}
	rounds, err := m.repo.ListRoundsByChild(ctx, childID)
	if err != nil {
		return "", fmt.Errorf("read rounds for child recovery: %w", err)
	}
	parentState, _, err := m.sessions.State(ctx, child.ParentSessionID)
	if err != nil {
		return "", fmt.Errorf("read parent state for child recovery: %w", err)
	}
	for i := range rounds {
		r := &rounds[i]
		if err := m.recoverRound(ctx, &child, &parentState, r); err != nil {
			return "", err
		}
	}
	if err := m.closeQuestions(ctx, childID); err != nil {
		return "", err
	}
	if _, err := m.routePendingInteractions(ctx, &child); err != nil {
		return "", err
	}
	return child.ParentSessionID, m.publishChild(ctx, childID)
}

func (m *Manager) recoverRound(ctx context.Context, child *SessionInfo, parentState *SessionState, r *task.Round) error {
	if r.Cancelled || r.Reported {
		return nil
	}
	// Re-bind turn ID if the active submission already opened a turn before restart.
	if turnID, ok, err := m.findTurnBySubmission(ctx, child.ID, r.ActiveSubmissionID()); err != nil {
		return err
	} else if ok && r.TurnID != turnID {
		r.TurnID = turnID
		if err := m.repo.UpdateRound(ctx, r); err != nil {
			return fmt.Errorf("bind recovered turn: %w", err)
		}
	}
	snap, err := m.roundSnapshot(ctx, child.ID, r)
	if err != nil {
		return err
	}
	// If still queued in a paused child queue, resume it.
	if !snap.HasTurn && snap.InQueue {
		if err := m.sessions.ResumeQueue(ctx, child.ID); err != nil {
			return fmt.Errorf("resume queued child after restart: %w", err)
		}
		return nil
	}
	// If an assigned round was interrupted by daemon restart (202014) and hasn't continued yet, auto-continue.
	if snap.HasTurn && snap.TurnStatus == "interrupted" && snap.ReasonCode == errDaemonRestartedCode &&
		r.Origin == contract.OriginAssigned && r.ContinueSubmissionID == "" && !parentState.RootArchived {
		return m.continueRound(ctx, child.ID, r)
	}
	// If wake submission already opened a turn in parent before restart, mark reported.
	return m.recoverWakeSubmission(ctx, child, parentState, r)
}

func (m *Manager) recoverWakeSubmission(ctx context.Context, child *SessionInfo, parentState *SessionState, r *task.Round) error {
	if r.WakeSubmissionID == "" {
		return nil
	}
	turnID, ok, err := m.findTurnBySubmission(ctx, child.ParentSessionID, r.WakeSubmissionID)
	if err != nil || !ok {
		return err
	}
	r.Reported = true
	if err := m.repo.UpdateRound(ctx, r); err != nil {
		return fmt.Errorf("mark recovered wake reported: %w", err)
	}
	if parentState.Depth == tree.DepthChild {
		return m.ensureWokenRound(ctx, child.ParentSessionID, r.WakeSubmissionID, turnID)
	}
	return nil
}

func (m *Manager) continueRound(ctx context.Context, childID string, r *task.Round) error {
	if err := m.sessions.ResumeQueue(ctx, childID); err != nil {
		return fmt.Errorf("resume child queue for continuation: %w", err)
	}
	sent, err := m.sessions.Send(ctx, childID, &SendSpec{
		Kind: "delegation",
		Text: continueAfterRestartText,
	})
	if err != nil {
		return fmt.Errorf("send restart continuation: %w", err)
	}
	r.ContinueSubmissionID = sent.SubmissionID
	if sent.TurnID != "" {
		r.TurnID = sent.TurnID
	}
	if err := m.repo.UpdateRound(ctx, r); err != nil {
		return fmt.Errorf("record restart continuation: %w", err)
	}
	return nil
}

func (m *Manager) recoverOpenQuestions(ctx context.Context) error {
	if err := m.tx.InTx(ctx, func(ctx context.Context) error {
		open, err := m.repo.ListOpenQuestions(ctx)
		if err != nil {
			return fmt.Errorf("list open questions for recovery: %w", err)
		}
		for i := range open {
			if err := m.recoverOpenQuestion(ctx, open[i].Route, open[i].HolderSessionID, open[i].ParentTurnID); err != nil {
				return err
			}
		}
		return nil
	}); err != nil {
		return fmt.Errorf("recover open questions: %w", err)
	}
	return nil
}

func (m *Manager) recoverOpenQuestion(ctx context.Context, route, holderID, parentTurnID string) error {
	if route != contract.RouteParent || holderID == "" || parentTurnID == "" {
		return nil
	}
	turnInfo, ok, err := m.findTurnByID(ctx, holderID, parentTurnID)
	if err != nil || !ok || turnInfo.Status == "running" {
		return err
	}
	return m.fallbackUnansweredQuestions(ctx, holderID, parentTurnID)
}

func (m *Manager) findTurnBySubmission(ctx context.Context, sessionID, submissionID string) (string, bool, error) {
	if submissionID == "" {
		return "", false, nil
	}
	var before int64
	for {
		turns, hasOlder, err := m.sessions.ListTurns(ctx, sessionID, before, 100)
		if err != nil {
			return "", false, fmt.Errorf("list turns for submission lookup: %w", err)
		}
		for i := range turns {
			if slices.Contains(turns[i].SubmissionIDs, submissionID) {
				return turns[i].ID, true, nil
			}
			if before == 0 || turns[i].Index < before {
				before = turns[i].Index
			}
		}
		if !hasOlder || len(turns) == 0 {
			return "", false, nil
		}
	}
}
