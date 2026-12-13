// Package downstream adapts agentconversation, agent, provider, and stream contracts for delegation.
package downstream

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"

	convcontract "github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/delegation/contract"
	bizdel "github.com/chovy-ai/batonai/daemon/internal/modules/delegation/internal/biz/delegation"
	"github.com/chovy-ai/batonai/daemon/internal/modules/delegation/internal/biz/tree"
)

// ConversationACL bridges all session, queue, turn, interaction, and hook operations to agentconversation.
type ConversationACL struct {
	conversations convcontract.ConversationService
	queue         convcontract.QueueService
	sessions      convcontract.Sessions
}

var _ bizdel.Sessions = (*ConversationACL)(nil)

// NewConversationACL constructs a ConversationACL around agentconversation's contracts.
func NewConversationACL(
	conversations convcontract.ConversationService,
	queue convcontract.QueueService,
	sessions convcontract.Sessions,
) *ConversationACL {
	return &ConversationACL{conversations: conversations, queue: queue, sessions: sessions}
}

// RegisterHooks registers ObserveEvents, BeforeDelete, and SlotDelegation TurnSource on agentconversation.
func (a *ConversationACL) RegisterHooks(mgr *bizdel.Manager) {
	if a.sessions == nil {
		return
	}
	a.sessions.ObserveEvents(func(ctx context.Context, sessionID string, events []convcontract.Event) {
		out := make([]bizdel.EventInfo, 0, len(events))
		for i := range events {
			out = append(out, bizdel.EventInfo{
				Seq:     events[i].Seq,
				TurnID:  events[i].TurnID,
				Type:    events[i].Type,
				Payload: events[i].Payload,
			})
		}
		mgr.ObserveEvents(ctx, sessionID, out)
	})
	a.sessions.BeforeDelete(func(ctx context.Context, sess convcontract.Session) error {
		return mgr.BeforeDelete(ctx, sess.ID, sess.ParentSessionID)
	})
	a.sessions.RegisterTurnSource(convcontract.SlotDelegation, func(_ context.Context, in convcontract.TurnInput) (convcontract.TurnPart, error) {
		var mentions []tree.TargetMention
		if len(in.Item.Mentions) > 0 {
			if err := json.Unmarshal(in.Item.Mentions, &mentions); err != nil {
				mentions = nil
			}
		}
		out := mgr.PrepareTurn(&bizdel.TurnInputInfo{
			SessionID:       in.Session.ID,
			ParentSessionID: in.Session.ParentSessionID,
			RootSessionID:   in.Session.RootSessionID,
			Depth:           in.Session.Depth,
			Compact:         in.Compact,
			Mentions:        mentions,
		})
		part := convcontract.TurnPart{
			Context: out.Context,
			Launch: convcontract.LaunchPart{
				Instructions: out.Instructions,
			},
		}
		if out.IncludeTools {
			part.Launch.Tools = []convcontract.LaunchTool{{
				Name:  contract.ServerName,
				Args:  []string{"mcp", "delegation"},
				Tools: tree.ToolNames(),
			}}
		}
		return part, nil
	})
}

// VerifyToken authenticates a session tool token via agentconversation.
func (a *ConversationACL) VerifyToken(ctx context.Context, sessionID, token string) error {
	if _, err := a.sessions.VerifyToken(ctx, sessionID, token); err != nil {
		return fmt.Errorf("verify delegation token: %w", err)
	}
	return nil
}

// Get reads one session info; returns ok=false when missing.
func (a *ConversationACL) Get(ctx context.Context, id string) (bizdel.SessionInfo, bool, error) {
	sess, err := a.sessions.Get(ctx, id)
	if errors.Is(err, convcontract.ErrNotFound) {
		return bizdel.SessionInfo{}, false, nil
	}
	if err != nil {
		return bizdel.SessionInfo{}, false, fmt.Errorf("read session %q: %w", id, err)
	}
	return sessionFromConv(&sess), true, nil
}

// GetMany reads a batch of sessions in order, skipping missing ones.
func (a *ConversationACL) GetMany(ctx context.Context, ids []string) ([]bizdel.SessionInfo, error) {
	rows, err := a.sessions.GetMany(ctx, ids)
	if err != nil {
		return nil, fmt.Errorf("read sessions batch: %w", err)
	}
	out := make([]bizdel.SessionInfo, 0, len(rows))
	for i := range rows {
		out = append(out, sessionFromConv(&rows[i]))
	}
	return out, nil
}

// ChildSessions lists direct children of parentID by creation time.
func (a *ConversationACL) ChildSessions(ctx context.Context, parentID string) ([]bizdel.SessionInfo, error) {
	rows, err := a.sessions.ChildSessions(ctx, parentID)
	if err != nil {
		return nil, fmt.Errorf("list child sessions of %q: %w", parentID, err)
	}
	out := make([]bizdel.SessionInfo, 0, len(rows))
	for i := range rows {
		out = append(out, sessionFromConv(&rows[i]))
	}
	return out, nil
}

// RecentChildCwds returns distinct recently used child working directories.
func (a *ConversationACL) RecentChildCwds(ctx context.Context, limit int) ([]string, error) {
	cwds, err := a.sessions.RecentChildCwds(ctx, limit)
	if err != nil {
		return nil, fmt.Errorf("read recent child cwds: %w", err)
	}
	return cwds, nil
}

// State reads wake and question routing state for one session.
func (a *ConversationACL) State(ctx context.Context, id string) (bizdel.SessionState, bool, error) {
	st, err := a.sessions.State(ctx, id)
	if errors.Is(err, convcontract.ErrNotFound) {
		return bizdel.SessionState{}, false, nil
	}
	if err != nil {
		return bizdel.SessionState{}, false, fmt.Errorf("read session state %q: %w", id, err)
	}
	return bizdel.SessionState{
		SessionID:            st.SessionID,
		ParentSessionID:      st.ParentSessionID,
		RootSessionID:        st.RootSessionID,
		Depth:                st.Depth,
		RootArchived:         st.RootArchived,
		Running:              st.Running,
		RunningTurnID:        st.RunningTurnID,
		QueuePaused:          st.QueuePaused,
		PauseCode:            st.PauseCode,
		InterruptedByRestart: st.InterruptedByRestart,
	}, true, nil
}

// ListInteractions lists interactions for sessionID, optionally only pending ones.
func (a *ConversationACL) ListInteractions(ctx context.Context, sessionID string, pendingOnly bool) ([]contract.Interaction, error) {
	rows, err := a.sessions.ListInteractions(ctx, sessionID, pendingOnly)
	if err != nil {
		return nil, fmt.Errorf("list interactions for %q: %w", sessionID, err)
	}
	out := make([]contract.Interaction, 0, len(rows))
	for i := range rows {
		r := &rows[i]
		out = append(out, contract.Interaction{
			ID:         r.ID,
			TurnID:     r.TurnID,
			ItemID:     r.ItemID,
			Kind:       string(r.Kind),
			Status:     string(r.Status),
			Detached:   r.Detached,
			CreatedAt:  r.CreatedAt,
			Request:    r.Request,
			Answer:     r.Answer,
			ResolvedAt: r.ResolvedAt,
		})
	}
	return out, nil
}

// ListTurns pages turns for sessionID and maps them to minimal TurnInfo records.
func (a *ConversationACL) ListTurns(ctx context.Context, sessionID string, beforeIndex int64, limit int32) ([]bizdel.TurnInfo, bool, error) {
	page, err := a.conversations.ListTurns(ctx, sessionID, beforeIndex, limit)
	if err != nil {
		return nil, false, fmt.Errorf("list turns for %q: %w", sessionID, err)
	}
	out := make([]bizdel.TurnInfo, 0, len(page.Turns))
	for i := range page.Turns {
		tc := &page.Turns[i]
		var reasonCode int32
		if tc.Turn.Reason != nil {
			reasonCode = tc.Turn.Reason.Code
		}
		updatedAt := tc.Turn.StartedAt
		if tc.Turn.CompletedAt != nil && !tc.Turn.CompletedAt.IsZero() {
			updatedAt = *tc.Turn.CompletedAt
		}
		subIDs := make([]string, 0, len(tc.Messages))
		var firstText string
		for j := range tc.Messages {
			if tc.Messages[j].SubmissionID != "" {
				subIDs = append(subIDs, tc.Messages[j].SubmissionID)
			}
			if firstText == "" && tc.Messages[j].Text != "" {
				firstText = tc.Messages[j].Text
			}
		}
		out = append(out, bizdel.TurnInfo{
			ID:            tc.Turn.ID,
			Index:         tc.Turn.Index,
			Status:        string(tc.Turn.Status),
			ReasonCode:    reasonCode,
			UpdatedAt:     updatedAt,
			SubmissionIDs: subIDs,
			FirstMsgText:  firstText,
		})
	}
	return out, page.HasOlderTurns, nil
}

// QueuedSubmissionIDs reads queued submission IDs and current queue revision.
func (a *ConversationACL) QueuedSubmissionIDs(ctx context.Context, sessionID string) ([]string, int64, error) {
	qc, err := a.queue.GetQueue(ctx, sessionID)
	if err != nil {
		return nil, 0, fmt.Errorf("read queue for %q: %w", sessionID, err)
	}
	return qc.Queue.SubmissionIDs, qc.Queue.Revision, nil
}

// ReadResult reads a turn's conclusion.
func (a *ConversationACL) ReadResult(ctx context.Context, sessionID, turnID string) (contract.Result, error) {
	res, err := a.sessions.ReadResult(ctx, sessionID, turnID)
	if err != nil {
		return contract.Result{}, fmt.Errorf("read turn result: %w", err)
	}
	out := contract.Result{Status: string(res.Status), Text: res.Text}
	if res.Error != nil {
		out.Error = &contract.Reason{Code: res.Error.Code, Msg: res.Error.Msg}
	}
	return out, nil
}

// ListSteps pages a turn's steps.
func (a *ConversationACL) ListSteps(ctx context.Context, sessionID, turnID, after string, limit int32) (contract.StepPage, error) {
	page, err := a.sessions.ListSteps(ctx, sessionID, turnID, after, limit)
	if err != nil {
		return contract.StepPage{}, fmt.Errorf("list turn steps: %w", err)
	}
	steps := make([]contract.Step, 0, len(page.Steps))
	for i := range page.Steps {
		s := &page.Steps[i]
		steps = append(steps, contract.Step{
			ID: s.ID, Kind: string(s.Kind), Status: string(s.Status),
			Command: s.Command, ExitCode: s.ExitCode, Paths: s.Paths, Tool: s.Tool,
		})
	}
	return contract.StepPage{Steps: steps, NextAfter: page.NextAfter}, nil
}

// ReadStep reads one step detail.
func (a *ConversationACL) ReadStep(ctx context.Context, sessionID, itemID string) (contract.StepDetail, error) {
	detail, err := a.sessions.ReadStep(ctx, sessionID, itemID)
	if err != nil {
		return contract.StepDetail{}, fmt.Errorf("read step detail: %w", err)
	}
	return contract.StepDetail{
		ID: detail.ID, Kind: string(detail.Kind), Status: string(detail.Status),
		Command: detail.Command, ExitCode: detail.ExitCode, Paths: detail.Paths, Tool: detail.Tool,
		Output: detail.Output,
		Input:  detail.Input,
		Result: detail.Result,
	}, nil
}

// CreateChild creates a delegated child session inside the caller's transaction.
func (a *ConversationACL) CreateChild(ctx context.Context, spec *bizdel.ChildCreateSpec) error {
	_, err := a.sessions.CreateChild(ctx, &convcontract.ChildInput{
		ID:              spec.ID,
		ParentSessionID: spec.ParentSessionID,
		RootSessionID:   spec.RootSessionID,
		AgentID:         spec.AgentID,
		Provider:        convcontract.Provider(spec.Provider),
		Cwd:             spec.Cwd,
		Title:           spec.Title,
		Model:           spec.Model,
		ReasoningEffort: spec.ReasoningEffort,
		ServiceTier:     spec.ServiceTier,
		PermissionMode:  convcontract.PermissionMode(spec.PermissionMode),
	})
	if errors.Is(err, convcontract.ErrNoRunningTurn) {
		return fmt.Errorf("%w: %w", contract.ErrNoRunningTurn, err)
	}
	if err != nil {
		return fmt.Errorf("create child session: %w", err)
	}
	return nil
}

// AddChildEntry appends an immutable delegation entry item in the parent session's running turn.
func (a *ConversationACL) AddChildEntry(ctx context.Context, parentID, childID string) error {
	_, err := a.sessions.AddChildEntry(ctx, parentID, childID)
	if errors.Is(err, convcontract.ErrNoRunningTurn) {
		return fmt.Errorf("%w: %w", contract.ErrNoRunningTurn, err)
	}
	if err != nil {
		return fmt.Errorf("add child entry: %w", err)
	}
	return nil
}

// Send submits input to a session.
func (a *ConversationACL) Send(ctx context.Context, sessionID string, spec *bizdel.SendSpec) (bizdel.SendOutcome, error) {
	res, err := a.sessions.Send(ctx, sessionID, toConvSendInput(spec))
	if err != nil {
		return bizdel.SendOutcome{}, fmt.Errorf("send session input: %w", err)
	}
	return bizdel.SendOutcome{SubmissionID: res.SubmissionID, TurnID: res.TurnID}, nil
}

// Amend replaces a still-queued system submission.
func (a *ConversationACL) Amend(ctx context.Context, sessionID, submissionID string, spec *bizdel.SendSpec) (bool, error) {
	ok, err := a.sessions.Amend(ctx, sessionID, submissionID, toConvSendInput(spec))
	if err != nil {
		return false, fmt.Errorf("amend queued submission: %w", err)
	}
	return ok, nil
}

// Withdraw removes a still-queued system submission.
func (a *ConversationACL) Withdraw(ctx context.Context, sessionID, submissionID string) (bool, error) {
	ok, err := a.sessions.Withdraw(ctx, sessionID, submissionID)
	if err != nil {
		return false, fmt.Errorf("withdraw queued submission: %w", err)
	}
	return ok, nil
}

// RemoveQueued removes a user-visible queued submission from a child session's queue.
func (a *ConversationACL) RemoveQueued(ctx context.Context, sessionID, submissionID string, revision int64) error {
	_, err := a.queue.UpdateQueue(ctx, sessionID, &convcontract.QueueAction{
		Type:         convcontract.QueueRemove,
		SubmissionID: submissionID,
		Revision:     revision,
	})
	if err != nil {
		return fmt.Errorf("remove queued submission: %w", err)
	}
	return nil
}

// ResumeQueue unpauses a session's queue and dispatches its next submission.
func (a *ConversationACL) ResumeQueue(ctx context.Context, sessionID string) error {
	if err := a.sessions.ResumeQueue(ctx, sessionID); err != nil {
		return fmt.Errorf("resume session queue: %w", err)
	}
	return nil
}

// CancelChild stops a running child turn with 202016 without pausing its queue.
func (a *ConversationACL) CancelChild(ctx context.Context, parentID, childID, turnID string) error {
	err := a.sessions.CancelChild(ctx, parentID, childID, turnID)
	if errors.Is(err, convcontract.ErrDelegationNotFound) {
		return fmt.Errorf("%w: %w", contract.ErrTaskNotFound, err)
	}
	if err != nil {
		return fmt.Errorf("cancel child turn: %w", err)
	}
	return nil
}

// DeleteChild deletes a child session and triggers its BeforeDelete hooks.
func (a *ConversationACL) DeleteChild(ctx context.Context, childID string) error {
	if err := a.sessions.DeleteChild(ctx, childID); err != nil {
		return fmt.Errorf("delete child session: %w", err)
	}
	return nil
}

// AnswerInteraction resolves a pending interaction, mapping closed-interaction errors to ErrInteractionClosed.
func (a *ConversationACL) AnswerInteraction(ctx context.Context, sessionID, interactionID, status, answerJSON string) error {
	err := a.queue.AnswerInteraction(ctx, sessionID, interactionID, convcontract.InteractionStatus(status), answerJSON)
	if errors.Is(err, convcontract.ErrInteractionNotPending) {
		return fmt.Errorf("%w: %w", contract.ErrInteractionClosed, err)
	}
	if err != nil {
		return fmt.Errorf("answer interaction: %w", err)
	}
	return nil
}

func toConvSendInput(spec *bizdel.SendSpec) *convcontract.SendInput {
	paths := make([]convcontract.PathRef, 0, len(spec.Paths))
	for _, p := range spec.Paths {
		paths = append(paths, convcontract.PathRef{Path: p.Path, Kind: p.Kind})
	}
	in := &convcontract.SendInput{
		Text:    spec.Text,
		Paths:   paths,
		Kind:    spec.Kind,
		Context: spec.Context,
	}
	if spec.HoldForRestart {
		in.HoldReason = convcontract.ErrDaemonRestarted
	}
	return in
}

func sessionFromConv(s *convcontract.Session) bizdel.SessionInfo {
	return bizdel.SessionInfo{
		ID:              s.ID,
		ParentSessionID: s.ParentSessionID,
		RootSessionID:   s.RootSessionID,
		AgentID:         s.AgentID,
		Provider:        string(s.Provider),
		Cwd:             s.Cwd,
		Title:           s.Title,
		PermissionMode:  string(s.Settings.PermissionMode),
		Depth:           s.Depth,
		Archived:        s.Archived,
		RunningTurnID:   s.RunningTurnID,
		CreatedAt:       s.CreatedAt,
	}
}
