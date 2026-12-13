package conversation

import (
	"context"
	"encoding/json"
	"fmt"
	"math"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/session"
)

func instant(ms int64) time.Time { return time.UnixMilli(ms).UTC() }

func count32(value int64) int32 {
	return int32(min(max(value, 0), math.MaxInt32))
}

func encode(value any) (string, error) {
	data, err := json.Marshal(value)
	if err != nil {
		return "", fmt.Errorf("encode conversation JSON: %w", err)
	}
	return string(data), nil
}

// Main reports a session without a parent.
func (r *SessionRow) Main() bool { return r.ParentSessionID == "" }

// Resource converts a turn row into its resource.
func (t *TurnRow) Resource() contract.Turn {
	out := contract.Turn{
		ID: t.ID, Index: t.Seq, Status: t.Status, StartedAt: instant(t.StartedAt),
	}
	if t.Reason != nil {
		out.Reason = new(*t.Reason)
	}
	if t.EndedAt != 0 {
		out.CompletedAt = new(instant(t.EndedAt))
	}
	if t.Usage != nil {
		usage := *t.Usage
		if usage.Context != nil {
			ctxUsage := *usage.Context
			if ctxUsage.LimitTokens != nil {
				ctxUsage.LimitTokens = new(*ctxUsage.LimitTokens)
			}
			usage.Context = &ctxUsage
		}
		out.Usage = &usage
	}
	return out
}

// storedUsage keeps the fields of a provider's usage the turn row stores: a context limit is
// kept only when positive.
func storedUsage(usage *contract.Usage) *contract.Usage {
	out := &contract.Usage{
		InputTokens: usage.InputTokens, CachedInputTokens: usage.CachedInputTokens,
		OutputTokens: usage.OutputTokens, ReasoningTokens: usage.ReasoningTokens, CostUSD: usage.CostUSD,
	}
	if usage.Context != nil {
		out.Context = &contract.ContextUsage{UsedTokens: usage.Context.UsedTokens, Model: usage.Context.Model}
		if usage.Context.LimitTokens != nil && *usage.Context.LimitTokens > 0 {
			out.Context.LimitTokens = new(*usage.Context.LimitTokens)
		}
	}
	return out
}

// readSession reads a session row; a missing one is contract.ErrNotFound.
func (e *Engine) readSession(ctx context.Context, id string) (SessionRow, error) {
	row, ok, err := e.repo.Session(ctx, id)
	if err != nil {
		return row, fmt.Errorf("read session: %w", err)
	}
	if !ok {
		return row, contract.ErrNotFound
	}
	return row, nil
}

// rootArchived reads the archive flag of a session's root.
func (e *Engine) rootArchived(ctx context.Context, row *SessionRow) (bool, error) {
	if row.RootSessionID == "" || row.RootSessionID == row.ID {
		return row.Archived, nil
	}
	root, err := e.readSession(ctx, row.RootSessionID)
	if err != nil {
		return false, fmt.Errorf("read root session: %w", err)
	}
	return root.Archived, nil
}

// sessionOf builds the authoritative read model of a session row, with counts computed on read.
func (e *Engine) sessionOf(ctx context.Context, row *SessionRow) (contract.Session, error) {
	activity, err := e.repo.Activity(ctx, row.ID)
	if err != nil {
		return contract.Session{}, fmt.Errorf("count session activity: %w", err)
	}
	archived, err := e.rootArchived(ctx, row)
	if err != nil {
		return contract.Session{}, err
	}
	out := contract.Session{
		ID: row.ID, ParentSessionID: row.ParentSessionID, RootSessionID: row.RootSessionID,
		ParentItemID: row.ParentItemID, AgentID: row.AgentID, Kind: session.KindOf(row.ParentSessionID),
		Depth: session.Depth(row.ParentSessionID, row.RootSessionID), Provider: row.Provider,
		Cwd: row.Cwd, Settings: row.Settings, Title: row.Title, TitleState: row.TitleState, Pinned: row.Pinned,
		Archived: archived, RunningTurnID: activity.RunningTurnID, LastSeq: row.LastSeq,
		QueueCount: count32(activity.QueueCount), HiddenCount: count32(activity.HiddenCount),
		PendingInteractions: count32(activity.PendingInteractions), BackgroundTasks: count32(activity.BackgroundTasks),
		CreatedAt: instant(row.CreatedAt),
	}
	if row.ActiveNativeSessionID != "" {
		native, err := e.repo.Native(ctx, row.ActiveNativeSessionID)
		if err != nil {
			return contract.Session{}, fmt.Errorf("read active native session: %w", err)
		}
		out.Home = native.Home
	}
	return out, nil
}

// summaryOf builds the list summary of a main session.
func (e *Engine) summaryOf(ctx context.Context, row *SessionRow) (contract.Conversation, error) {
	activity, err := e.repo.Activity(ctx, row.ID)
	if err != nil {
		return contract.Conversation{}, fmt.Errorf("count conversation activity: %w", err)
	}
	out := contract.Conversation{
		ID: row.ID, Version: row.LastSeq, Provider: row.Provider, AgentID: row.AgentID,
		Title: row.Title, Cwd: row.Cwd, Status: contract.StatusIdle, Archived: row.Archived, Pinned: row.Pinned,
		QueueCount: count32(activity.QueueCount), PendingInteractionCount: count32(activity.PendingInteractions),
		BackgroundTasks: count32(activity.BackgroundTasks), CreatedAt: instant(row.CreatedAt),
		LastTurnSentAt: instant(row.LastTurnSentAt), ReadCompletionSeq: row.ReadCompletionSeq,
		ParentSessionID: row.ParentSessionID,
	}
	if activity.RunningTurnID != "" {
		out.Status = contract.StatusRunning
	}
	if row.CompletionSeq > 0 {
		turnID, err := e.repo.CompletionTurnID(ctx, row.ID)
		if err != nil {
			return contract.Conversation{}, fmt.Errorf("read completion turn: %w", err)
		}
		out.Completion = &contract.CompletionPosition{TurnID: turnID, Seq: row.CompletionSeq}
	}
	return out, nil
}
