package repository

import (
	"context"
	"fmt"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/conversation"
	db "github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/data/persistence"
)

func sessionOf(row *db.Session) conversation.SessionRow {
	return conversation.SessionRow{
		ID: row.ID, ParentSessionID: row.ParentSessionID.String, RootSessionID: row.RootSessionID.String,
		ParentItemID: row.ParentItemID.String, AgentID: row.AgentID.String, Provider: contract.Provider(row.Provider),
		Cwd: row.Cwd,
		Settings: contract.Settings{
			Model: row.Model.String, ReasoningEffort: row.ReasoningEffort.String, ServiceTier: row.ServiceTier.String,
			PermissionMode: contract.PermissionMode(row.PermissionMode),
		},
		ActiveNativeSessionID: row.ActiveNativeSessionID.String, LastSeq: row.LastSeq, Title: row.Title,
		TitleState: row.TitleState, Pinned: row.Pinned != 0, Archived: row.Archived != 0,
		LastTurnSentAt: row.LastTurnSentAt, CompletionSeq: row.CompletionSeq, ReadCompletionSeq: row.ReadCompletionSeq,
		ClientRequestID: row.ClientRequestID.String, RequestFingerprint: row.RequestFingerprint.String,
		CreatedAt: row.CreatedAt,
	}
}

// Session reads a session; ok is false when it does not exist.
func (r *Repo) Session(ctx context.Context, id string) (conversation.SessionRow, bool, error) {
	row, err := r.q(ctx).GetSession(ctx, id)
	ok, err := found("session", err)
	if !ok {
		return conversation.SessionRow{}, false, err
	}
	return sessionOf(&row), true, nil
}

// Sessions reads the existing sessions among ids.
func (r *Repo) Sessions(ctx context.Context, ids []string) ([]conversation.SessionRow, error) {
	rows, err := r.q(ctx).GetSessions(ctx, ids)
	if err != nil {
		return nil, fmt.Errorf("select sessions: %w", err)
	}
	out := make([]conversation.SessionRow, 0, len(rows))
	for i := range rows {
		out = append(out, sessionOf(&rows[i]))
	}
	return out, nil
}

// SaveSession writes the mutable columns of a session.
func (r *Repo) SaveSession(ctx context.Context, s *conversation.SessionRow) error {
	if err := r.q(ctx).SaveSession(ctx, db.SaveSessionParams{
		ID: s.ID, Model: null(s.Settings.Model), ReasoningEffort: null(s.Settings.ReasoningEffort),
		ServiceTier: null(s.Settings.ServiceTier), PermissionMode: string(s.Settings.PermissionMode),
		ActiveNativeSessionID: null(s.ActiveNativeSessionID), LastSeq: s.LastSeq, Title: s.Title,
		TitleState: s.TitleState, Pinned: flag(s.Pinned), Archived: flag(s.Archived), LastTurnSentAt: s.LastTurnSentAt,
		CompletionSeq: s.CompletionSeq, ReadCompletionSeq: s.ReadCompletionSeq,
	}); err != nil {
		return fmt.Errorf("update session: %w", err)
	}
	return nil
}

// Activity counts a session's running turn, queue, interactions and background tasks.
func (r *Repo) Activity(ctx context.Context, sessionID string) (conversation.Activity, error) {
	row, err := r.q(ctx).SessionActivity(ctx, sessionID)
	if err != nil {
		return conversation.Activity{}, fmt.Errorf("select session activity: %w", err)
	}
	return conversation.Activity(row), nil
}

// CompletionTurnID is the turn of the session's completion_seq event.
func (r *Repo) CompletionTurnID(ctx context.Context, sessionID string) (string, error) {
	id, err := r.q(ctx).CompletionTurnID(ctx, sessionID)
	if err != nil {
		return "", fmt.Errorf("select completion turn: %w", err)
	}
	return id, nil
}

// WaitingQueues lists sessions whose queue can take a free slot.
func (r *Repo) WaitingQueues(ctx context.Context) ([]string, error) {
	ids, err := r.q(ctx).WaitingQueues(ctx)
	if err != nil {
		return nil, fmt.Errorf("select waiting queues: %w", err)
	}
	return ids, nil
}

// Native reads a native session.
func (r *Repo) Native(ctx context.Context, id string) (conversation.NativeRow, error) {
	row, err := r.q(ctx).GetNativeSession(ctx, id)
	if err != nil {
		return conversation.NativeRow{}, fmt.Errorf("select native session: %w", err)
	}
	return conversation.NativeRow{
		ID: row.ID, SessionID: row.SessionID, Provider: contract.Provider(row.Provider), Home: row.Home.String,
		NativeRef: row.NativeRef.String, Status: row.Status, Reason: row.Reason, CreatedAt: row.CreatedAt,
	}, nil
}

// InsertNative inserts a pending native session.
func (r *Repo) InsertNative(ctx context.Context, n *conversation.NativeRow) error {
	if err := r.q(ctx).InsertNativeSession(ctx, db.InsertNativeSessionParams{
		ID: n.ID, SessionID: n.SessionID, Provider: string(n.Provider), Home: null(n.Home), Reason: n.Reason, CreatedAt: n.CreatedAt,
	}); err != nil {
		return fmt.Errorf("insert native session: %w", err)
	}
	return nil
}

// SaveNative writes a native session's reference and status.
func (r *Repo) SaveNative(ctx context.Context, id, nativeRef, status string) error {
	if err := r.q(ctx).SaveNativeSession(ctx, db.SaveNativeSessionParams{NativeRef: null(nativeRef), Status: status, ID: id}); err != nil {
		return fmt.Errorf("update native session: %w", err)
	}
	return nil
}
