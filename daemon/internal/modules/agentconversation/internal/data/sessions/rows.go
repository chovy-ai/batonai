package sessions

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"math"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/infra/filestore"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/interaction"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/queue"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/session"
	db "github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/data/persistence"
	"github.com/chovy-ai/batonai/shared/errs"
)

// FileOwner is the filestore owner of everything a session retains.
func FileOwner(sessionID string) filestore.Owner {
	return filestore.Owner{Kind: "session", ID: sessionID}
}

func null(value string) sql.NullString { return sql.NullString{String: value, Valid: value != ""} }

func nullInt(value int64) sql.NullInt64 { return sql.NullInt64{Int64: value, Valid: true} }

func flag(value bool) int64 {
	if value {
		return 1
	}
	return 0
}

func instant(ms int64) time.Time { return time.UnixMilli(ms).UTC() }

func missing(err error) bool { return errors.Is(err, sql.ErrNoRows) }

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

func settingsOf(row *db.Session) contract.Settings {
	return contract.Settings{
		Model: row.Model.String, ReasoningEffort: row.ReasoningEffort.String, ServiceTier: row.ServiceTier.String,
		PermissionMode: contract.PermissionMode(row.PermissionMode),
	}
}

func setSettings(row *db.Session, s contract.Settings) {
	row.Model, row.ReasoningEffort, row.ServiceTier = null(s.Model), null(s.ReasoningEffort), null(s.ServiceTier)
	row.PermissionMode = string(s.PermissionMode)
}

func reasonOf(code sql.NullInt64, msg sql.NullString) *contract.Reason {
	if !code.Valid {
		return nil
	}
	return &contract.Reason{Code: count32(code.Int64), Msg: msg.String}
}

// TurnOf converts a turn row into its resource.
func TurnOf(row *db.Turn) contract.Turn {
	out := contract.Turn{
		ID: row.ID, Index: row.Seq, Status: contract.TurnStatus(row.Status),
		Reason: reasonOf(row.ErrorCode, row.ErrorMsg), StartedAt: instant(row.StartedAt),
	}
	if row.EndedAt.Valid {
		out.CompletedAt = new(instant(row.EndedAt.Int64))
	}
	if row.InputTokens.Valid {
		out.Usage = &contract.Usage{
			InputTokens: row.InputTokens.Int64, CachedInputTokens: row.CachedInputTokens.Int64,
			OutputTokens: row.OutputTokens.Int64, ReasoningTokens: row.ReasoningTokens.Int64, CostUSD: row.CostUsd.Float64,
		}
		if row.ContextTokens.Valid {
			out.Usage.Context = &contract.ContextUsage{UsedTokens: row.ContextTokens.Int64, Model: row.ContextModel.String}
			if row.ContextLimit.Valid {
				out.Usage.Context.LimitTokens = new(row.ContextLimit.Int64)
			}
		}
	}
	return out
}

func saveTurn(ctx context.Context, q *db.Queries, row *db.Turn) error {
	if err := q.SaveTurn(ctx, db.SaveTurnParams{
		ID: row.ID, Status: row.Status, ErrorCode: row.ErrorCode, ErrorMsg: row.ErrorMsg,
		InterruptRequestedAt: row.InterruptRequestedAt, InterruptCode: row.InterruptCode,
		InputTokens: row.InputTokens, CachedInputTokens: row.CachedInputTokens, OutputTokens: row.OutputTokens,
		ReasoningTokens: row.ReasoningTokens, CostUsd: row.CostUsd, ContextTokens: row.ContextTokens,
		ContextLimit: row.ContextLimit, ContextModel: row.ContextModel, EndedAt: row.EndedAt,
	}); err != nil {
		return fmt.Errorf("save turn: %w", err)
	}
	return nil
}

func saveSession(ctx context.Context, q *db.Queries, r *db.Session) error {
	if err := q.SaveSession(ctx, db.SaveSessionParams{
		ID: r.ID, Model: r.Model, ReasoningEffort: r.ReasoningEffort, ServiceTier: r.ServiceTier,
		PermissionMode: r.PermissionMode, ActiveNativeSessionID: r.ActiveNativeSessionID, LastSeq: r.LastSeq,
		Title: r.Title, TitleState: r.TitleState, Pinned: r.Pinned, Archived: r.Archived,
		LastTurnSentAt: r.LastTurnSentAt, CompletionSeq: r.CompletionSeq, ReadCompletionSeq: r.ReadCompletionSeq,
	}); err != nil {
		return fmt.Errorf("save session: %w", err)
	}
	return nil
}

func stateOf(row *db.SessionQueue) queue.State {
	return queue.State{
		Revision: row.Revision, Paused: row.Paused != 0, Reason: reasonOf(row.ErrorCode, row.ErrorMsg),
		PriorityTarget: row.PriorityTarget.String, PriorityTurn: row.PriorityTurn.String,
		PriorityReady: row.PriorityReady != 0, PriorityResume: row.PriorityResume != 0,
	}
}

func submissionOf(row *db.SessionSubmission) queue.Row {
	return queue.Row{
		ID: row.ID, Position: row.Position, Item: row.Item, Context: row.Context, System: row.System != 0,
		Status: row.Status, RequestID: row.ClientRequestID.String, Fingerprint: row.RequestFingerprint.String,
		CreatedAt: instant(row.CreatedAt),
	}
}

// RecordOf converts an interaction row into its business record.
func RecordOf(row *db.Interaction) interaction.Record {
	out := interaction.Record{
		ID: row.ID, TurnID: row.TurnID, ItemID: row.ItemID.String, Kind: contract.InteractionKind(row.Kind),
		Status: contract.InteractionStatus(row.Status), Detached: row.Detached != 0, Payload: row.Payload,
		Answer: row.Answer.String, CreatedAt: instant(row.CreatedAt),
	}
	if row.ResolvedAt.Valid {
		out.ResolvedAt = new(instant(row.ResolvedAt.Int64))
	}
	return out
}

func saveRecord(ctx context.Context, q *db.Queries, sessionID string, r *interaction.Record) error {
	resolved := sql.NullInt64{}
	if r.ResolvedAt != nil {
		resolved = nullInt(r.ResolvedAt.UnixMilli())
	}
	if err := q.SaveInteraction(ctx, db.SaveInteractionParams{
		SessionID: sessionID, ID: r.ID, Status: string(r.Status), Detached: flag(r.Detached),
		Answer: null(r.Answer), ResolvedAt: resolved,
	}); err != nil {
		return fmt.Errorf("save interaction: %w", err)
	}
	return nil
}

// readSession reads a session row; a missing one is contract.ErrNotFound.
func readSession(ctx context.Context, q *db.Queries, id string) (db.Session, error) {
	row, err := q.GetSession(ctx, id)
	if missing(err) {
		return row, contract.ErrNotFound
	}
	if err != nil {
		return row, fmt.Errorf("read session: %w", err)
	}
	return row, nil
}

// rootArchived reads the archive flag of a session's root.
func rootArchived(ctx context.Context, q *db.Queries, row *db.Session) (bool, error) {
	if !row.RootSessionID.Valid || row.RootSessionID.String == row.ID {
		return row.Archived != 0, nil
	}
	root, err := readSession(ctx, q, row.RootSessionID.String)
	if err != nil {
		return false, fmt.Errorf("read root session: %w", err)
	}
	return root.Archived != 0, nil
}

// SessionOf builds the authoritative read model of a session row, with counts computed on read.
func SessionOf(ctx context.Context, q *db.Queries, row *db.Session) (contract.Session, error) {
	activity, err := q.SessionActivity(ctx, row.ID)
	if err != nil {
		return contract.Session{}, fmt.Errorf("count session activity: %w", err)
	}
	archived, err := rootArchived(ctx, q, row)
	if err != nil {
		return contract.Session{}, err
	}
	out := contract.Session{
		ID: row.ID, ParentSessionID: row.ParentSessionID.String, RootSessionID: row.RootSessionID.String,
		ParentItemID: row.ParentItemID.String, AgentID: row.AgentID.String, Kind: session.KindOf(row.ParentSessionID.String),
		Depth: session.Depth(row.ParentSessionID.String, row.RootSessionID.String), Provider: contract.Provider(row.Provider),
		Cwd: row.Cwd, Settings: settingsOf(row), Title: row.Title, TitleState: row.TitleState, Pinned: row.Pinned != 0,
		Archived: archived, RunningTurnID: activity.RunningTurnID, LastSeq: row.LastSeq,
		QueueCount: count32(activity.QueueCount), HiddenCount: count32(activity.HiddenCount),
		PendingInteractions: count32(activity.PendingInteractions), BackgroundTasks: count32(activity.BackgroundTasks),
		CreatedAt: instant(row.CreatedAt),
	}
	if row.ActiveNativeSessionID.Valid {
		native, err := q.GetNativeSession(ctx, row.ActiveNativeSessionID.String)
		if err != nil {
			return contract.Session{}, fmt.Errorf("read active native session: %w", err)
		}
		out.Home = native.Home.String
	}
	return out, nil
}

// SummaryOf builds the list summary of a main session.
func SummaryOf(ctx context.Context, q *db.Queries, row *db.Session) (contract.Conversation, error) {
	activity, err := q.SessionActivity(ctx, row.ID)
	if err != nil {
		return contract.Conversation{}, fmt.Errorf("count conversation activity: %w", err)
	}
	out := contract.Conversation{
		ID: row.ID, Version: row.LastSeq, Provider: contract.Provider(row.Provider), AgentID: row.AgentID.String,
		Title: row.Title, Cwd: row.Cwd, Status: contract.StatusIdle, Archived: row.Archived != 0, Pinned: row.Pinned != 0,
		QueueCount: count32(activity.QueueCount), PendingInteractionCount: count32(activity.PendingInteractions),
		BackgroundTasks: count32(activity.BackgroundTasks), CreatedAt: instant(row.CreatedAt),
		LastTurnSentAt: instant(row.LastTurnSentAt), ReadCompletionSeq: row.ReadCompletionSeq,
		ParentSessionID: row.ParentSessionID.String,
	}
	if activity.RunningTurnID != "" {
		out.Status = contract.StatusRunning
	}
	if row.CompletionSeq > 0 {
		turnID, err := q.CompletionTurnID(ctx, row.ID)
		if err != nil {
			return contract.Conversation{}, fmt.Errorf("read completion turn: %w", err)
		}
		out.Completion = &contract.CompletionPosition{TurnID: turnID, Seq: row.CompletionSeq}
	}
	return out, nil
}

func reasonText(err *errs.Error) (sql.NullInt64, sql.NullString) {
	if err == nil {
		return sql.NullInt64{}, sql.NullString{}
	}
	return nullInt(int64(err.Code())), null(err.Error())
}
