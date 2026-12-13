package sessions

import (
	"context"
	"encoding/json"
	"fmt"
	"math"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/queue"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/session"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/turn"
	db "github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/data/persistence"
)

// nativeChoice is the native session a new turn runs in; handoff is the provider-only history of
// a native session that replaces one whose history the provider no longer has.
type nativeChoice struct {
	id      string
	handoff string
}

// chooseNative applies the B17 choice: keep the active native session, or open one (after
// retiring the active one when the provider changed), asking the creation hook for its Home.
func (u *unit) chooseNative() (nativeChoice, error) {
	var active *turn.Native
	var row db.NativeSession
	if u.row.ActiveNativeSessionID.Valid {
		var err error
		row, err = u.q.GetNativeSession(u.ctx, u.row.ActiveNativeSessionID.String)
		if err != nil {
			return nativeChoice{}, fmt.Errorf("read active native session: %w", err)
		}
		active = &turn.Native{
			ID: row.ID, Provider: contract.Provider(row.Provider), Home: row.Home.String,
			NativeRef: row.NativeRef.String, Status: row.Status,
		}
	}
	choice := turn.ChooseNative(active, turn.Want{Provider: contract.Provider(u.row.Provider)})
	if choice.Keep {
		return nativeChoice{id: row.ID}, nil
	}
	if choice.Retire {
		if err := u.retireNative(&row); err != nil {
			return nativeChoice{}, err
		}
	}
	id, err := u.openNative(choice.Reason)
	if err != nil {
		return nativeChoice{}, err
	}
	out := nativeChoice{id: id}
	if choice.Handoff {
		history, err := historyOf(u.ctx, u.q, u.id())
		if err != nil {
			return out, err
		}
		if out.handoff, err = turn.HandoffContext(&history); err != nil {
			return out, fmt.Errorf("build handoff context: %w", err)
		}
	}
	return out, nil
}

func (u *unit) openNative(reason string) (string, error) {
	created, err := u.e.Creation(u.ctx, contract.CreationInput{
		Kind: session.KindOf(u.row.ParentSessionID.String), AgentID: u.row.AgentID.String, Provider: contract.Provider(u.row.Provider),
	})
	if err != nil {
		return "", err
	}
	id, err := u.e.newID()
	if err != nil {
		return "", err
	}
	if err := u.q.InsertNativeSession(u.ctx, db.InsertNativeSessionParams{
		ID: id, SessionID: u.id(), Provider: u.row.Provider, Home: null(created.Home), Reason: reason, CreatedAt: u.ms(),
	}); err != nil {
		return "", fmt.Errorf("insert native session: %w", err)
	}
	u.row.ActiveNativeSessionID = null(id)
	return id, nil
}

// retireNative retires a native session: its handle is closed after commit and the session's
// open background tasks end.
func (u *unit) retireNative(row *db.NativeSession) error {
	if err := u.q.SaveNativeSession(u.ctx, db.SaveNativeSessionParams{NativeRef: row.NativeRef, Status: contract.NativeRetired, ID: row.ID}); err != nil {
		return fmt.Errorf("retire native session: %w", err)
	}
	id := row.ID
	u.later("close retired native session", func(ctx context.Context) error { return u.e.runtime.Close(ctx, id) })
	return u.cancelBackgroundTasks()
}

// historyOf reads a session's bounded transcript tail: its user messages merged with completed
// assistant_text items.
func historyOf(ctx context.Context, q *db.Queries, sessionID string) (turn.History, error) {
	page := int64(turn.HistoryMessageLimit + 1)
	messages, err := q.RecentMessages(ctx, db.RecentMessagesParams{SessionID: sessionID, ThroughTurnSeq: math.MaxInt64, PageSize: page})
	if err != nil {
		return turn.History{}, fmt.Errorf("read history messages: %w", err)
	}
	replies, err := q.RecentAssistantTexts(ctx, db.RecentAssistantTextsParams{SessionID: sessionID, ThroughTurnSeq: math.MaxInt64, PageSize: page})
	if err != nil {
		return turn.History{}, fmt.Errorf("read history replies: %w", err)
	}
	lines := make([]turn.Line, 0, len(messages)+len(replies))
	for _, m := range messages {
		lines = append(lines, turn.Line{Seq: m.Seq, Role: turn.RoleUser, Text: m.Text})
	}
	for _, r := range replies {
		var item contract.Item
		if err := json.Unmarshal([]byte(r.Payload), &item); err != nil {
			return turn.History{}, fmt.Errorf("decode history reply: %w", err)
		}
		if item.Text != nil && *item.Text != "" {
			lines = append(lines, turn.Line{Seq: r.Seq, Role: turn.RoleAssistant, Text: *item.Text})
		}
	}
	return turn.BuildHistory(lines), nil
}

// referencePrefix quotes the referenced main sessions (P28); a missing one is unavailable.
func referencePrefix(ctx context.Context, q *db.Queries, references []contract.Reference) (string, error) {
	ids := make([]string, 0, len(references))
	for _, reference := range references {
		ids = append(ids, reference.ID)
	}
	var referenced []turn.Referenced
	for _, id := range turn.ReferenceTargets(ids) {
		row, err := q.GetSession(ctx, id)
		if missing(err) {
			referenced = append(referenced, turn.Referenced{SessionID: id, Unavailable: true})
			continue
		}
		if err != nil {
			return "", fmt.Errorf("read referenced session: %w", err)
		}
		history, err := historyOf(ctx, q, id)
		if err != nil {
			return "", err
		}
		referenced = append(referenced, turn.Referenced{SessionID: id, Title: row.Title, History: &history})
	}
	prefix, err := turn.ReferencePrefix(referenced)
	if err != nil {
		return "", fmt.Errorf("build reference prefix: %w", err)
	}
	return prefix, nil
}

// checkReferences allows references only from a main session to other main sessions.
func checkReferences(ctx context.Context, q *db.Queries, row *db.Session, item *contract.SubmitItem) error {
	if len(item.References) == 0 {
		return nil
	}
	ids := make([]string, 0, len(item.References))
	for _, reference := range item.References {
		ids = append(ids, reference.ID)
	}
	rows, err := q.GetSessions(ctx, ids)
	if err != nil {
		return fmt.Errorf("read referenced sessions: %w", err)
	}
	children := map[string]bool{}
	for i := range rows {
		children[rows[i].ID] = rows[i].ParentSessionID.Valid
	}
	if err := queue.CheckReferenceScope(item, row.ParentSessionID.Valid, func(id string) bool { return children[id] }); err != nil {
		return fmt.Errorf("check conversation references: %w", err)
	}
	return nil
}
