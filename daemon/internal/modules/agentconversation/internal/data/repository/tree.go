package repository

import (
	"context"
	"fmt"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/conversation"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/list"
	db "github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/data/persistence"
)

func sessionsOf(rows []db.Session) []conversation.SessionRow {
	out := make([]conversation.SessionRow, 0, len(rows))
	for i := range rows {
		out = append(out, sessionOf(&rows[i]))
	}
	return out
}

// InsertSession inserts a new session row.
func (r *Repo) InsertSession(ctx context.Context, s *conversation.SessionRow) error {
	if err := r.q(ctx).InsertSession(ctx, db.InsertSessionParams{
		ID: s.ID, ParentSessionID: null(s.ParentSessionID), RootSessionID: null(s.RootSessionID),
		ParentItemID: null(s.ParentItemID), AgentID: null(s.AgentID), Provider: string(s.Provider), Cwd: s.Cwd,
		Model: null(s.Settings.Model), ReasoningEffort: null(s.Settings.ReasoningEffort),
		ServiceTier: null(s.Settings.ServiceTier), PermissionMode: string(s.Settings.PermissionMode),
		Title: s.Title, TitleState: s.TitleState, LastTurnSentAt: s.LastTurnSentAt,
		ClientRequestID: null(s.ClientRequestID), RequestFingerprint: null(s.RequestFingerprint), CreatedAt: s.CreatedAt,
	}); err != nil {
		return fmt.Errorf("insert session: %w", err)
	}
	return nil
}

// SessionForRequest reads the main session created with a client request ID.
func (r *Repo) SessionForRequest(ctx context.Context, requestID string) (conversation.SessionRow, bool, error) {
	row, err := r.q(ctx).SessionForRequest(ctx, null(requestID))
	ok, err := found("session receipt", err)
	if !ok {
		return conversation.SessionRow{}, false, err
	}
	return sessionOf(&row), true, nil
}

// DeleteSession deletes a session row; the module's tables cascade.
func (r *Repo) DeleteSession(ctx context.Context, id string) error {
	if err := r.q(ctx).DeleteSession(ctx, id); err != nil {
		return fmt.Errorf("delete session: %w", err)
	}
	return nil
}

// ChildSessions lists direct children by creation time.
func (r *Repo) ChildSessions(ctx context.Context, id string) ([]conversation.SessionRow, error) {
	rows, err := r.q(ctx).ChildSessions(ctx, null(id))
	if err != nil {
		return nil, fmt.Errorf("select child sessions: %w", err)
	}
	return sessionsOf(rows), nil
}

// DescendantSessionIDs lists every session under a root by creation time.
func (r *Repo) DescendantSessionIDs(ctx context.Context, rootID string) ([]string, error) {
	ids, err := r.q(ctx).DescendantSessionIDs(ctx, null(rootID))
	if err != nil {
		return nil, fmt.Errorf("select descendant sessions: %w", err)
	}
	return ids, nil
}

// SessionIDsByAgent lists the sessions of one agent definition by creation time.
func (r *Repo) SessionIDsByAgent(ctx context.Context, agentID string) ([]string, error) {
	ids, err := r.q(ctx).SessionIDsByAgent(ctx, null(agentID))
	if err != nil {
		return nil, fmt.Errorf("select agent sessions: %w", err)
	}
	return ids, nil
}

// RecentChildCwds lists distinct child cwds, newest first.
func (r *Repo) RecentChildCwds(ctx context.Context, limit int64) ([]string, error) {
	cwds, err := r.q(ctx).RecentChildCwds(ctx, limit)
	if err != nil {
		return nil, fmt.Errorf("select recent child cwds: %w", err)
	}
	return cwds, nil
}

// ListSegment reads one keyset page of a main-list segment after cursor.
func (r *Repo) ListSegment(ctx context.Context, segment list.Segment, after list.Cursor, limit int64) ([]conversation.SessionRow, error) {
	rows, err := r.q(ctx).ListSegment(ctx, db.ListSegmentParams{
		Archived: flag(segment.Archived), Pinned: flag(segment.Pinned), CursorSentAt: after.SentAt, CursorID: after.ID,
		PageSize: limit,
	})
	if err != nil {
		return nil, fmt.Errorf("select list segment: %w", err)
	}
	return sessionsOf(rows), nil
}

// SearchSessions reads one keyset page of main sessions whose title contains query.
func (r *Repo) SearchSessions(ctx context.Context, query string, after list.Cursor, limit int64) ([]conversation.SessionRow, error) {
	rows, err := r.q(ctx).SearchSessions(ctx, db.SearchSessionsParams{
		Query: query, CursorSentAt: after.SentAt, CursorID: after.ID, PageSize: limit,
	})
	if err != nil {
		return nil, fmt.Errorf("search sessions: %w", err)
	}
	return sessionsOf(rows), nil
}

// RecoverableSessionIDs lists sessions startup recovery must visit.
func (r *Repo) RecoverableSessionIDs(ctx context.Context) ([]string, error) {
	ids, err := r.q(ctx).RecoverableSessionIDs(ctx)
	if err != nil {
		return nil, fmt.Errorf("select recoverable sessions: %w", err)
	}
	return ids, nil
}

// ProviderPermissions lists the stored default permission of every provider.
func (r *Repo) ProviderPermissions(ctx context.Context) ([]contract.ProviderPermission, error) {
	rows, err := r.q(ctx).ListProviderPermissions(ctx)
	if err != nil {
		return nil, fmt.Errorf("select provider permissions: %w", err)
	}
	out := make([]contract.ProviderPermission, 0, len(rows))
	for _, row := range rows {
		out = append(out, contract.ProviderPermission{
			Provider: contract.Provider(row.Provider), Mode: contract.PermissionMode(row.PermissionMode),
		})
	}
	return out, nil
}

// SaveProviderPermission stores a provider's default permission.
func (r *Repo) SaveProviderPermission(ctx context.Context, p contract.ProviderPermission) error {
	if err := r.q(ctx).UpsertProviderPermission(ctx, db.UpsertProviderPermissionParams{
		Provider: string(p.Provider), PermissionMode: string(p.Mode),
	}); err != nil {
		return fmt.Errorf("upsert provider permission: %w", err)
	}
	return nil
}

// NativeSessions lists a session's native sessions by creation time.
func (r *Repo) NativeSessions(ctx context.Context, sessionID string) ([]conversation.NativeRow, error) {
	rows, err := r.q(ctx).NativeSessions(ctx, sessionID)
	if err != nil {
		return nil, fmt.Errorf("select native sessions: %w", err)
	}
	out := make([]conversation.NativeRow, 0, len(rows))
	for i := range rows {
		out = append(out, nativeOf(&rows[i]))
	}
	return out, nil
}

func nativeOf(row *db.NativeSession) conversation.NativeRow {
	return conversation.NativeRow{
		ID: row.ID, SessionID: row.SessionID, Provider: contract.Provider(row.Provider), Home: row.Home.String,
		NativeRef: row.NativeRef.String, Status: row.Status, Reason: row.Reason, CreatedAt: row.CreatedAt,
	}
}
