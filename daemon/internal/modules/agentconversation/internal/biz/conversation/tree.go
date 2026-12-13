package conversation

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"slices"
	"strings"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/internal/biz/session"
	"github.com/chovy-ai/batonai/shared/errs"
)

// getManyBatch keeps one GetMany query below SQLite's bind-variable limit.
const getManyBatch = 500

// CreateChild creates a child session with the caller's ID under a parent whose running turn
// has no interrupt request (contract.ErrNoRunningTurn otherwise), and adds its delegation entry
// item to that turn. The creation hook decides agent_id; the child's title is manual. It joins
// the caller's transaction; a child write pushes no list summary.
func (e *Engine) CreateChild(ctx context.Context, input *contract.ChildInput) (contract.Child, error) {
	if input == nil {
		return contract.Child{}, fmt.Errorf("create child session: %w", errs.ErrInvalidArgument)
	}
	var out contract.Child
	err := e.change(ctx, input.ParentSessionID, func(u *unit) error {
		t, err := u.parentTurn()
		if err != nil {
			return err
		}
		parent := session.Parent{
			ID: u.id(), RootSessionID: u.row.RootSessionID, RunningTurnID: t.ID, InterruptPending: t.InterruptRequestedAt != 0,
		}
		if err := session.CheckChild(&parent, input, e.providers); err != nil {
			return fmt.Errorf("check child input: %w", err)
		}
		created, err := e.Creation(u.ctx, contract.CreationInput{Kind: contract.KindDelegation, AgentID: input.AgentID, Provider: input.Provider})
		if err != nil {
			return err
		}
		itemID, err := e.newID()
		if err != nil {
			return err
		}
		title := strings.TrimSpace(input.Title)
		child := SessionRow{
			ID: input.ID, ParentSessionID: u.id(), RootSessionID: input.RootSessionID, ParentItemID: itemID,
			AgentID: created.AgentID, Provider: input.Provider, Cwd: input.Cwd, Settings: session.ChildSettings(input),
			Title: title, TitleState: contract.TitleManual, LastTurnSentAt: u.ms(), CreatedAt: u.ms(),
		}
		if err := u.repo.InsertSession(u.ctx, &child); err != nil {
			return fmt.Errorf("insert child session: %w", err)
		}
		entry := contract.DelegationEntry{
			ID: itemID, Kind: contract.ItemDelegation, Status: contract.ItemCompleted, Text: session.EntryTitle(title),
			SessionID: child.ID, Provider: child.Provider, AgentID: child.AgentID,
		}
		out = contract.Child{SessionID: child.ID, ParentItemID: itemID}
		return u.writeEntry(&t, &entry)
	})
	if err != nil {
		return contract.Child{}, fmt.Errorf("create child session: %w", err)
	}
	return out, nil
}

// AddChildEntry adds a new immutable entry item for a re-dispatched child to the parent's running
// turn (contract.ErrNoRunningTurn without one, or with an interrupt request); a child that is not
// under parentID fails with contract.ErrDelegationNotFound.
func (e *Engine) AddChildEntry(ctx context.Context, parentID, childID string) (string, error) {
	var itemID string
	err := e.change(ctx, parentID, func(u *unit) error {
		t, err := u.parentTurn()
		if err != nil {
			return err
		}
		if t.InterruptRequestedAt != 0 {
			return contract.ErrNoRunningTurn
		}
		child, ok, err := u.repo.Session(u.ctx, childID)
		if err != nil {
			return fmt.Errorf("read child session: %w", err)
		}
		if !ok || child.ParentSessionID != parentID {
			return contract.ErrDelegationNotFound
		}
		entry, err := u.entryOf(&child)
		if err != nil {
			return err
		}
		if entry.ID, err = e.newID(); err != nil {
			return err
		}
		itemID = entry.ID
		return u.writeEntry(&t, &entry)
	})
	if err != nil {
		return "", fmt.Errorf("add child entry: %w", err)
	}
	return itemID, nil
}

// parentTurn reads the parent's running turn; none is contract.ErrNoRunningTurn.
func (u *unit) parentTurn() (TurnRow, error) {
	t, ok, err := u.runningTurn()
	if err != nil {
		return t, err
	}
	if !ok {
		return t, contract.ErrNoRunningTurn
	}
	return t, nil
}

// entryOf reads the child's original entry item; a missing one is rebuilt from the child row.
func (u *unit) entryOf(child *SessionRow) (contract.DelegationEntry, error) {
	entry := contract.DelegationEntry{
		Kind: contract.ItemDelegation, Text: session.EntryTitle(child.Title), SessionID: child.ID,
		Provider: child.Provider, AgentID: child.AgentID,
	}
	row, ok, err := u.repo.Item(u.ctx, u.id(), child.ParentItemID)
	if err != nil {
		return entry, fmt.Errorf("read original child entry: %w", err)
	}
	if ok {
		if err := json.Unmarshal([]byte(row.Payload), &entry); err != nil {
			return entry, fmt.Errorf("decode original child entry: %w", err)
		}
	}
	entry.Status = contract.ItemCompleted
	return entry, nil
}

// writeEntry stores a delegation entry item in the turn and emits item.completed.
func (u *unit) writeEntry(t *TurnRow, entry *contract.DelegationEntry) error {
	payload, err := encode(entry)
	if err != nil {
		return err
	}
	seq := u.nextSeq()
	if err := u.repo.UpsertItem(u.ctx, u.id(), &ItemRow{
		ItemID: entry.ID, TurnID: t.ID, Seq: seq, Kind: contract.ItemDelegation, Status: entry.Status,
		Payload: payload, UpdatedAt: u.ms(),
	}); err != nil {
		return fmt.Errorf("save delegation entry: %w", err)
	}
	_, err = u.emit(t.ID, entry.ID, contract.EventItemCompleted, seq, entry)
	return err
}

// Get reads one session; contract.ErrNotFound when it is missing.
func (e *Engine) Get(ctx context.Context, id string) (contract.Session, error) {
	var out contract.Session
	err := e.tx.InReadTx(ctx, func(ctx context.Context) error {
		row, err := e.readSession(ctx, id)
		if err != nil {
			return err
		}
		out, err = e.sessionOf(ctx, &row)
		return err
	})
	if err != nil {
		return contract.Session{}, fmt.Errorf("read session: %w", err)
	}
	return out, nil
}

// GetMany reads the existing sessions among ids in the order of ids; missing and repeated IDs
// are skipped.
func (e *Engine) GetMany(ctx context.Context, ids []string) ([]contract.Session, error) {
	out := []contract.Session{}
	err := e.tx.InReadTx(ctx, func(ctx context.Context) error {
		rows := map[string]SessionRow{}
		for batch := range slices.Chunk(ids, getManyBatch) {
			found, err := e.repo.Sessions(ctx, batch)
			if err != nil {
				return fmt.Errorf("read sessions: %w", err)
			}
			for i := range found {
				rows[found[i].ID] = found[i]
			}
		}
		for _, id := range ids {
			row, ok := rows[id]
			if !ok {
				continue
			}
			delete(rows, id)
			current, err := e.sessionOf(ctx, &row)
			if err != nil {
				return err
			}
			out = append(out, current)
		}
		return nil
	})
	if err != nil {
		return nil, fmt.Errorf("read sessions: %w", err)
	}
	return out, nil
}

// ChildSessions lists a session's direct children by creation time.
func (e *Engine) ChildSessions(ctx context.Context, id string) ([]contract.Session, error) {
	out := []contract.Session{}
	err := e.tx.InReadTx(ctx, func(ctx context.Context) error {
		rows, err := e.repo.ChildSessions(ctx, id)
		if err != nil {
			return fmt.Errorf("read child sessions: %w", err)
		}
		for i := range rows {
			child, err := e.sessionOf(ctx, &rows[i])
			if err != nil {
				return err
			}
			out = append(out, child)
		}
		return nil
	})
	if err != nil {
		return nil, fmt.Errorf("list child sessions: %w", err)
	}
	return out, nil
}

// RecentChildCwds lists distinct cwds of child sessions, newest first; limit must be positive.
func (e *Engine) RecentChildCwds(ctx context.Context, limit int) ([]string, error) {
	if limit <= 0 {
		return nil, fmt.Errorf("list recent child cwds: %w", errs.ErrInvalidArgument)
	}
	cwds, err := e.repo.RecentChildCwds(ctx, int64(limit))
	if err != nil {
		return nil, fmt.Errorf("list recent child cwds: %w", err)
	}
	return cwds, nil
}

// State reads a session's wake and routing state.
func (e *Engine) State(ctx context.Context, id string) (contract.State, error) {
	var out contract.State
	err := e.tx.InReadTx(ctx, func(ctx context.Context) error {
		row, err := e.readSession(ctx, id)
		if err != nil {
			return err
		}
		out, err = e.stateOf(ctx, &row)
		return err
	})
	if err != nil {
		return contract.State{}, fmt.Errorf("read session state: %w", err)
	}
	return out, nil
}

func (e *Engine) stateOf(ctx context.Context, row *SessionRow) (contract.State, error) {
	out := contract.State{
		SessionID: row.ID, ParentSessionID: row.ParentSessionID, RootSessionID: row.RootSessionID,
		Depth: session.Depth(row.ParentSessionID, row.RootSessionID),
	}
	var err error
	if out.RootArchived, err = e.rootArchived(ctx, row); err != nil {
		return out, err
	}
	activity, err := e.repo.Activity(ctx, row.ID)
	if err != nil {
		return out, fmt.Errorf("count session activity: %w", err)
	}
	out.RunningTurnID, out.Running = activity.RunningTurnID, activity.RunningTurnID != ""
	state, err := e.repo.Queue(ctx, row.ID)
	if err != nil {
		return out, fmt.Errorf("read session queue: %w", err)
	}
	out.QueuePaused = state.Paused
	if state.Paused && state.Reason != nil {
		out.PauseCode = state.Reason.Code
	}
	restarted := contract.ErrDaemonRestarted.Code()
	out.InterruptedByRestart = out.PauseCode == restarted
	if !out.InterruptedByRestart && !out.Running {
		latest, ok, err := e.repo.LatestTurn(ctx, row.ID)
		if err != nil {
			return out, fmt.Errorf("read latest turn: %w", err)
		}
		out.InterruptedByRestart = ok && latest.Reason != nil && latest.Reason.Code == restarted
	}
	return out, nil
}

// DispatchHeld retries, after the caller's commit, the queued submissions of every session of
// agentID (for example after its definition was restored).
func (e *Engine) DispatchHeld(ctx context.Context, agentID string) error {
	if agentID == "" {
		return fmt.Errorf("dispatch held sessions: %w", errs.ErrInvalidArgument)
	}
	var ids []string
	err := e.tx.InReadTx(ctx, func(ctx context.Context) error {
		var err error
		ids, err = e.repo.SessionIDsByAgent(ctx, agentID)
		return wrapNonNil("read agent sessions", err)
	})
	if err != nil {
		return fmt.Errorf("dispatch held sessions: %w", err)
	}
	e.tx.AfterCommit(ctx, func() { e.scheduleDispatch(e.detached(ctx), ids) })
	return nil
}

// VerifyToken checks a session tool token: it must be the daemon's signature of the session's
// subject and the session must exist (contract.ErrInvalidSessionToken otherwise).
func (e *Engine) VerifyToken(ctx context.Context, sessionID, token string) (contract.TokenIdentity, error) {
	if sessionID == "" || !e.runtime.VerifyToken(contract.TokenSubject(sessionID), token) {
		return contract.TokenIdentity{}, contract.ErrInvalidSessionToken
	}
	var row SessionRow
	err := e.tx.InReadTx(ctx, func(ctx context.Context) error {
		var err error
		row, err = e.readSession(ctx, sessionID)
		return err
	})
	if errors.Is(err, contract.ErrNotFound) {
		return contract.TokenIdentity{}, contract.ErrInvalidSessionToken
	}
	if err != nil {
		return contract.TokenIdentity{}, fmt.Errorf("verify session token: %w", err)
	}
	return contract.TokenIdentity{SessionID: row.ID, Kind: session.KindOf(row.ParentSessionID), AgentID: row.AgentID}, nil
}
