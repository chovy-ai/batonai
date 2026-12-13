package conversation

import (
	"context"
	"encoding/json"
	"fmt"
	"math"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/queue"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/session"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/turn"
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
	var row NativeRow
	if u.row.ActiveNativeSessionID != "" {
		var err error
		row, err = u.repo.Native(u.ctx, u.row.ActiveNativeSessionID)
		if err != nil {
			return nativeChoice{}, fmt.Errorf("read active native session: %w", err)
		}
		active = &turn.Native{ID: row.ID, Provider: row.Provider, Home: row.Home, NativeRef: row.NativeRef, Status: row.Status}
	}
	choice := turn.ChooseNative(active, turn.Want{Provider: u.row.Provider})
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
		history, err := u.e.historyOf(u.ctx, u.id())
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
		Kind: session.KindOf(u.row.ParentSessionID), AgentID: u.row.AgentID, Provider: u.row.Provider,
	})
	if err != nil {
		return "", err
	}
	id, err := u.e.newID()
	if err != nil {
		return "", err
	}
	native := NativeRow{ID: id, SessionID: u.id(), Provider: u.row.Provider, Home: created.Home, Reason: reason, CreatedAt: u.ms()}
	if err := u.repo.InsertNative(u.ctx, &native); err != nil {
		return "", fmt.Errorf("insert native session: %w", err)
	}
	u.row.ActiveNativeSessionID = id
	return id, nil
}

// retireNative retires a native session: its handle is closed after commit and the session's
// open background tasks end.
func (u *unit) retireNative(row *NativeRow) error {
	if err := u.repo.SaveNative(u.ctx, row.ID, row.NativeRef, contract.NativeRetired); err != nil {
		return fmt.Errorf("retire native session: %w", err)
	}
	id, runtime := row.ID, u.e.runtime
	u.later("close retired native session", func(ctx context.Context) error { return runtime.Close(ctx, id) })
	return u.cancelBackgroundTasks()
}

// historyOf reads a session's bounded transcript tail: its user messages merged with completed
// assistant_text items.
func (e *Engine) historyOf(ctx context.Context, sessionID string) (turn.History, error) {
	page := int64(turn.HistoryMessageLimit + 1)
	messages, err := e.repo.RecentMessages(ctx, sessionID, math.MaxInt64, page)
	if err != nil {
		return turn.History{}, fmt.Errorf("read history messages: %w", err)
	}
	replies, err := e.repo.RecentAssistantTexts(ctx, sessionID, math.MaxInt64, page)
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
func (e *Engine) referencePrefix(ctx context.Context, references []contract.Reference) (string, error) {
	ids := make([]string, 0, len(references))
	for _, reference := range references {
		ids = append(ids, reference.ID)
	}
	var referenced []turn.Referenced
	for _, id := range turn.ReferenceTargets(ids) {
		row, ok, err := e.repo.Session(ctx, id)
		if err != nil {
			return "", fmt.Errorf("read referenced session: %w", err)
		}
		if !ok {
			referenced = append(referenced, turn.Referenced{SessionID: id, Unavailable: true})
			continue
		}
		history, err := e.historyOf(ctx, id)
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
func (e *Engine) checkReferences(ctx context.Context, row *SessionRow, item *contract.SubmitItem) error {
	if len(item.References) == 0 {
		return nil
	}
	ids := make([]string, 0, len(item.References))
	for _, reference := range item.References {
		ids = append(ids, reference.ID)
	}
	rows, err := e.repo.Sessions(ctx, ids)
	if err != nil {
		return fmt.Errorf("read referenced sessions: %w", err)
	}
	children := map[string]bool{}
	for i := range rows {
		children[rows[i].ID] = !rows[i].Main()
	}
	if err := queue.CheckReferenceScope(item, !row.Main(), func(id string) bool { return children[id] }); err != nil {
		return fmt.Errorf("check conversation references: %w", err)
	}
	return nil
}
