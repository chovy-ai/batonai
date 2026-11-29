package conversation

import (
	"context"
	"encoding/json"
	"fmt"
	"log/slog"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agentconversation/contract"
	"github.com/chovy-ai/batonai/daemon/internal/shared/clock"
	"github.com/chovy-ai/batonai/daemon/internal/shared/idgen"
	"github.com/chovy-ai/batonai/shared/errs"
)

// Manager owns core conversation persistence, summary views, settings, completions, and resource queries.
type Manager struct {
	repo      Repo
	runtime   Runtime
	publisher Publisher
	tx        Tx
	clock     clock.Clock
	ids       idgen.Generator
	logger    *slog.Logger

	projects     ProjectReader
	queueReader  QueueReader
	observers    []contract.SessionEventObserver
	beforeDelete []func(context.Context, string) error
}

var _ contract.ConversationService = (*Manager)(nil)

// New constructs a Manager for the conversation subdomain.
func New(repo Repo, runtime Runtime, publisher Publisher, tx Tx, clk clock.Clock, ids idgen.Generator, logger *slog.Logger) *Manager {
	return &Manager{
		repo: repo, runtime: runtime, publisher: publisher,
		tx: tx, clock: clk, ids: ids, logger: logger.With("module", "agentconversation"),
	}
}

// SetCollaborators wires the narrow cross-subdomain ports resolved during module assembly.
func (m *Manager) SetCollaborators(projects ProjectReader, queueReader QueueReader) {
	m.projects = projects
	m.queueReader = queueReader
}

// ListConversations reads the summaries and their list cursor in the same snapshot.
func (m *Manager) ListConversations(ctx context.Context, after int64) (contract.ConversationList, error) {
	var out contract.ConversationList
	defaultProject, err := m.projects.DefaultFolderProject()
	if err != nil {
		return out, fmt.Errorf("resolve default folder project: %w", err)
	}
	err = m.tx.InReadTx(ctx, func(ctx context.Context) error {
		projects, err := m.projects.ListFolderProjects(ctx, defaultProject, m.clock.Now())
		if err != nil {
			return fmt.Errorf("list conversation projects: %w", err)
		}
		out.Projects = projects
		out.ProviderPermissions, err = m.projects.ListProviderPermissions(ctx)
		if err != nil {
			return fmt.Errorf("list provider permissions: %w", err)
		}
		seq, err := m.repo.ListSeq(ctx)
		if err != nil {
			return fmt.Errorf("read list sequence: %w", err)
		}
		out.ListSeq = seq
		out.Conversations, err = m.listSummaries(ctx, after)
		return err
	})
	if err != nil {
		return out, fmt.Errorf("read conversation list: %w", err)
	}
	return out, nil
}

// GetConversation reads one conversation and its recent turns and queue atomically.
func (m *Manager) GetConversation(ctx context.Context, id string, limit int32) (contract.Snapshot, error) {
	var out contract.Snapshot
	err := m.tx.InReadTx(ctx, func(ctx context.Context) error {
		row, err := m.ReadRecord(ctx, id)
		if err != nil {
			return err
		}
		session, err := m.runtime.Get(ctx, row.SessionID)
		if err != nil {
			return fmt.Errorf("read session snapshot: %w", err)
		}
		out.Conversation, out.Settings, out.LastSeq = Summary(&row, &session), session.Settings, session.LastSeq
		out.Turns, err = m.runtime.ListTurns(ctx, row.SessionID, 0, limit)
		if err != nil {
			return fmt.Errorf("read recent session turns: %w", err)
		}
		out.Queue, err = m.queueReader.ReadQueueContent(ctx, &row)
		if err != nil {
			return fmt.Errorf("read conversation queue: %w", err)
		}
		return nil
	})
	if err != nil {
		return out, fmt.Errorf("read conversation snapshot: %w", err)
	}
	return out, nil
}

// ListTurns reads an older page of complete turn content.
func (m *Manager) ListTurns(ctx context.Context, id string, before int64, limit int32) (contract.TurnPage, error) {
	var page contract.TurnPage
	err := m.tx.InReadTx(ctx, func(ctx context.Context) error {
		row, err := m.ReadRecord(ctx, id)
		if err != nil {
			return err
		}
		page, err = m.runtime.ListTurns(ctx, row.SessionID, before, limit)
		if err != nil {
			return fmt.Errorf("list session turns: %w", err)
		}
		return nil
	})
	if err != nil {
		return page, fmt.Errorf("read turn page: %w", err)
	}
	return page, nil
}

// GetTurnNavigation reads the turn directory and optional transcript in one snapshot.
func (m *Manager) GetTurnNavigation(ctx context.Context, id string, query contract.TurnNavigationQuery) (contract.TurnNavigationPage, error) {
	var result contract.TurnNavigationPage
	err := m.tx.InReadTx(ctx, func(ctx context.Context) error {
		row, err := m.ReadRecord(ctx, id)
		if err != nil {
			return err
		}
		result, err = m.runtime.TurnNavigation(ctx, row.SessionID, query)
		if err != nil {
			return fmt.Errorf("read session turn index: %w", err)
		}
		return nil
	})
	if err != nil {
		return result, fmt.Errorf("read conversation navigation: %w", err)
	}
	return result, nil
}

// ListEvents reads the sequence after a cursor, including non-final events.
func (m *Manager) ListEvents(ctx context.Context, id string, after int64, limit int32) (contract.EventPage, error) {
	if after < 0 || limit < 0 {
		return contract.EventPage{}, errs.ErrInvalidArgument
	}
	var page contract.EventPage
	err := m.tx.InReadTx(ctx, func(ctx context.Context) error {
		row, err := m.ReadRecord(ctx, id)
		if err != nil {
			return err
		}
		page, err = m.runtime.ListEvents(ctx, row.SessionID, after, limit)
		if err != nil {
			return fmt.Errorf("list session events: %w", err)
		}
		return nil
	})
	if err != nil {
		return page, fmt.Errorf("read event page: %w", err)
	}
	return page, nil
}

// CreateConversation persists a new conversation without starting an agent session.
func (m *Manager) CreateConversation(ctx context.Context, request *contract.CreateInput) (contract.Conversation, error) {
	in := *request
	if !ValidDirectory(in.Cwd) || !ValidProvider(in.Provider) {
		return contract.Conversation{}, errs.ErrInvalidArgument
	}
	if in.Cwd == "" {
		folder, err := m.projects.DefaultFolderProject()
		if err != nil {
			return contract.Conversation{}, fmt.Errorf("resolve default conversation workspace: %w", err)
		}
		in.Cwd = folder.Path
	}
	prefs, err := MergeSettings(contract.Settings{PermissionMode: contract.PermissionModeDefault}, in.Settings)
	if err != nil {
		return contract.Conversation{}, fmt.Errorf("validate conversation settings: %w", err)
	}
	receipt, err := NewReceipt(in.RequestID, struct {
		Provider contract.Provider
		Cwd      string
		Settings contract.Settings
	}{in.Provider, in.Cwd, prefs})
	if err != nil {
		return contract.Conversation{}, err
	}
	var result contract.Conversation
	err = m.tx.InTx(ctx, func(ctx context.Context) error {
		if receipt.Valid() {
			var found bool
			var readErr error
			result, found, readErr = m.CreatedConversation(ctx, receipt)
			if readErr != nil || found {
				return readErr
			}
		}
		var createErr error
		result, createErr = m.CreateStored(ctx, &in, prefs, receipt, nil)
		return createErr
	})
	if err != nil {
		return result, fmt.Errorf("create conversation: %w", err)
	}
	return result, nil
}

// ListResources returns persisted attachment and workspace-change entries in reverse sequence order.
func (m *Manager) ListResources(ctx context.Context, id string, before int64, limit int32) (contract.ResourcePage, error) {
	row, err := m.ReadRecord(ctx, id)
	if err != nil {
		return contract.ResourcePage{}, err
	}
	page, err := m.runtime.ListResources(ctx, row.SessionID, before, limit)
	if err != nil {
		return contract.ResourcePage{}, fmt.Errorf("list conversation resources: %w", err)
	}
	return page, nil
}

// ReadChange returns a single persisted file change diff from the conversation's session.
func (m *Manager) ReadChange(ctx context.Context, id string, seq int64, index int32) (contract.WorkspaceChange, error) {
	row, err := m.ReadRecord(ctx, id)
	if err != nil {
		return contract.WorkspaceChange{}, err
	}
	value, err := m.runtime.ReadChange(ctx, row.SessionID, seq, index)
	if err != nil {
		return contract.WorkspaceChange{}, fmt.Errorf("read conversation change: %w", err)
	}
	return value, nil
}

// ReadUsage returns the conversation's context usage and the provider's account quota windows.
func (m *Manager) ReadUsage(ctx context.Context, provider contract.Provider, id string, force bool) (contract.ProviderUsage, error) {
	if !ValidProvider(provider) {
		return contract.ProviderUsage{}, errs.ErrInvalidArgument
	}
	var sessionID string
	if id != "" {
		row, err := m.ReadRecord(ctx, id)
		if err != nil {
			return contract.ProviderUsage{}, err
		}
		sessionID = row.SessionID
	}
	usage, err := m.runtime.ReadUsage(ctx, provider, sessionID, force)
	if err != nil {
		return contract.ProviderUsage{}, fmt.Errorf("read conversation usage: %w", err)
	}
	return usage, nil
}

// StopBackgroundTasks stops provider jobs independently of the conversation's foreground turn.
func (m *Manager) StopBackgroundTasks(ctx context.Context, id string) error {
	row, err := m.ReadRecord(ctx, id)
	if err != nil {
		return err
	}
	if err := m.runtime.StopBackgroundTasks(ctx, row.SessionID); err != nil {
		return fmt.Errorf("stop conversation background tasks: %w", err)
	}
	return nil
}

// UpdateConversation changes list metadata and publishes the changed fields.
func (m *Manager) UpdateConversation(ctx context.Context, id string, patch contract.ConversationPatch) error {
	return m.Change(ctx, id, func(u *ChangeUnit) error {
		if patch.Title != nil {
			u.Row.TitleState = TitleManual
		}
		if patch.Title != nil && *patch.Title != u.Row.Title {
			u.Row.Title = *patch.Title
			u.Summary = true
		} else {
			patch.Title = nil
		}
		if err := m.checkArchivePatch(u, patch.Archived); err != nil {
			return err
		}
		if patch.Archived != nil && *patch.Archived != u.Row.Archived {
			u.Row.Archived = *patch.Archived
			u.Summary = true
		} else {
			patch.Archived = nil
		}
		if patch.Pinned != nil && *patch.Pinned != u.Row.Pinned {
			u.Row.Pinned = *patch.Pinned
			u.Summary = true
		} else {
			patch.Pinned = nil
		}
		if !u.Summary {
			return nil
		}
		return u.Event(contract.EventConversationUpdated, patch)
	})
}

// MarkCompletionRead advances the receipt only through the successful result shown by the caller.
func (m *Manager) MarkCompletionRead(ctx context.Context, id string, shown contract.CompletionPosition) error {
	if shown.TurnID == "" || shown.Seq <= 0 {
		return errs.ErrInvalidArgument
	}
	return m.Change(ctx, id, func(u *ChangeUnit) error {
		if shown.Seq > u.Row.CompletionSeq {
			return errs.ErrInvalidArgument
		}
		if err := m.verifyCompletion(u, shown); err != nil {
			return err
		}
		if shown.Seq > u.Row.ReadCompletionSeq {
			u.Row.ReadCompletionSeq = shown.Seq
			u.Summary = true
		}
		return nil
	})
}

// UpdateSettings sends permission changes to a live session before persisting them.
func (m *Manager) UpdateSettings(ctx context.Context, id string, patch contract.SettingsPatch) error {
	if err := m.applyPermission(ctx, id, patch); err != nil {
		return err
	}
	return m.Change(ctx, id, func(u *ChangeUnit) error {
		return u.UpdateSettings(patch)
	})
}

// SetDirectory changes the working directory only before the first turn.
func (m *Manager) SetDirectory(ctx context.Context, id, cwd string) error {
	if !ValidDirectory(cwd) {
		return errs.ErrInvalidArgument
	}
	return m.Change(ctx, id, func(u *ChangeUnit) error {
		changed, err := m.runtime.SetCwd(u.Ctx, u.Row.SessionID, cwd)
		if err != nil {
			return fmt.Errorf("set session directory: %w", err)
		}
		if !changed {
			return nil
		}
		u.Summary = true
		return u.Event(contract.EventConversationUpdated, struct {
			Cwd string `json:"cwd"`
		}{cwd})
	})
}

// DeleteConversation removes a main conversation and runs registered child cleanup first.
func (m *Manager) DeleteConversation(ctx context.Context, id string) error {
	return m.deleteConversation(ctx, id, false)
}

// --- Subdomain collaboration methods used by sibling biz packages ---

// NewID generates a new unique conversation or resource identifier.
func (m *Manager) NewID() (string, error) {
	id, err := m.ids.New()
	if err != nil {
		return "", fmt.Errorf("assign conversation resource ID: %w", err)
	}
	return id.String(), nil
}

// ReadRecord loads a single conversation record or returns contract.ErrNotFound.
func (m *Manager) ReadRecord(ctx context.Context, id string) (Record, error) {
	row, err := m.repo.GetConversation(ctx, id)
	if err != nil {
		return Record{}, fmt.Errorf("read conversation: %w", err)
	}
	return row, nil
}

// ReadConversationSummary loads a conversation row and its session summary.
func (m *Manager) ReadConversationSummary(ctx context.Context, id string) (contract.Conversation, error) {
	row, err := m.ReadRecord(ctx, id)
	if err != nil {
		return contract.Conversation{}, err
	}
	session, err := m.runtime.Get(ctx, row.SessionID)
	if err != nil {
		return contract.Conversation{}, fmt.Errorf("read conversation summary session: %w", err)
	}
	return Summary(&row, &session), nil
}

// CreatedConversation checks whether receipt already maps to an existing conversation.
func (m *Manager) CreatedConversation(ctx context.Context, receipt Receipt) (contract.Conversation, bool, error) {
	record, found, err := m.repo.ConversationCreation(ctx, receipt.ID)
	if err != nil {
		return contract.Conversation{}, false, fmt.Errorf("read creation receipt: %w", err)
	}
	if !found {
		return contract.Conversation{}, false, nil
	}
	if err := receipt.Verify(record.RequestFingerprint); err != nil {
		return contract.Conversation{}, false, err
	}
	item, err := m.ReadConversationSummary(ctx, record.ConversationID)
	return item, err == nil, err
}

// CreateStored inserts a new main or side conversation inside an active transaction and commits its summary push.
func (m *Manager) CreateStored(ctx context.Context, in *contract.CreateInput, prefs contract.Settings, receipt Receipt, side *SideCreation) (contract.Conversation, error) {
	id, err := m.NewID()
	if err != nil {
		return contract.Conversation{}, err
	}
	now := m.clock.Now().UnixMilli()
	session, err := m.runtime.Create(ctx, &RuntimeCreateInput{
		ConversationID: id, Provider: in.Provider, Cwd: in.Cwd, Settings: prefs,
	})
	if err != nil {
		return contract.Conversation{}, fmt.Errorf("create conversation session: %w", err)
	}
	if err := m.insertRow(ctx, id, session.ID, now, side); err != nil {
		return contract.Conversation{}, fmt.Errorf("insert conversation: %w", err)
	}
	if err := m.RecordCreation(ctx, id, receipt); err != nil {
		return contract.Conversation{}, err
	}
	row, err := m.ReadRecord(ctx, id)
	if err != nil {
		return contract.Conversation{}, err
	}
	u := &ChangeUnit{Ctx: ctx, Row: row, Now: now, Summary: true, runtime: m.runtime}
	if err := m.Commit(ctx, u); err != nil {
		return contract.Conversation{}, err
	}
	return Summary(&u.Row, &session), nil
}

// RecordCreation persists a creation idempotency receipt when receipt is valid.
func (m *Manager) RecordCreation(ctx context.Context, id string, receipt Receipt) error {
	if !receipt.Valid() {
		return nil
	}
	if err := m.repo.RecordConversationCreation(ctx, CreationReceipt{
		ClientRequestID: receipt.ID, ConversationID: id, RequestFingerprint: receipt.Fingerprint,
	}); err != nil {
		return fmt.Errorf("record conversation creation receipt: %w", err)
	}
	return nil
}

// Change loads a conversation inside a write transaction, runs apply, and commits the ChangeUnit.
func (m *Manager) Change(ctx context.Context, id string, apply func(*ChangeUnit) error) error {
	err := m.tx.InTx(ctx, func(ctx context.Context) error {
		row, err := m.ReadRecord(ctx, id)
		if err != nil {
			return err
		}
		u := &ChangeUnit{Ctx: ctx, Row: row, Now: m.clock.Now().UnixMilli(), runtime: m.runtime}
		if err := apply(u); err != nil {
			return err
		}
		return m.Commit(ctx, u)
	})
	if err != nil {
		return fmt.Errorf("write conversation transaction: %w", err)
	}
	return nil
}

// Commit persists ChangeUnit state and registers post-commit pushes, title generation, and turn dispatch.
func (m *Manager) Commit(ctx context.Context, u *ChangeUnit) error {
	if u.Summary {
		seq, err := m.repo.NextListSeq(ctx)
		if err != nil {
			return fmt.Errorf("allocate conversation list sequence: %w", err)
		}
		u.Row.ListSeq = seq
		if !u.KeepRecency {
			u.Row.UpdatedAt = u.Now
		}
	}
	if err := m.repo.SaveConversation(ctx, &u.Row); err != nil {
		return fmt.Errorf("save conversation: %w", err)
	}
	var updated contract.Conversation
	if u.Summary {
		session, err := m.runtime.Get(ctx, u.Row.SessionID)
		if err != nil {
			return fmt.Errorf("read session for summary: %w", err)
		}
		updated = Summary(&u.Row, &session)
	}
	m.tx.AfterCommit(ctx, func(post context.Context) {
		m.publishChange(post, u, &updated)
	})
	return nil
}

// ApplyStoredPermission validates and persists a permission patch on an idle, non-archived conversation.
func (m *Manager) ApplyStoredPermission(ctx context.Context, id string, provider contract.Provider, patch contract.SettingsPatch) error {
	return m.Change(ctx, id, func(u *ChangeUnit) error {
		if u.Row.Archived {
			return contract.ErrArchived
		}
		session, err := m.runtime.Get(u.Ctx, u.Row.SessionID)
		if err != nil {
			return fmt.Errorf("read conversation permission state: %w", err)
		}
		states, err := m.runtime.QueueStates(u.Ctx, []string{u.Row.SessionID})
		if err != nil {
			return fmt.Errorf("read permission queue state: %w", err)
		}
		if session.Provider != provider || session.ActiveTurnID != "" || states[u.Row.SessionID].PrioritySubmissionID != "" {
			return errs.ErrInvalidArgument
		}
		return u.UpdateSettings(patch)
	})
}

// SessionCwd returns the working directory of the conversation's runtime session.
func (m *Manager) SessionCwd(ctx context.Context, id string) (string, error) {
	row, err := m.ReadRecord(ctx, id)
	if err != nil {
		return "", err
	}
	session, err := m.runtime.Get(ctx, row.SessionID)
	if err != nil {
		return "", fmt.Errorf("read conversation workspace: %w", err)
	}
	return session.Cwd, nil
}

// NewChangeUnit constructs a ChangeUnit for an already-loaded conversation row inside an active write transaction.
func (m *Manager) NewChangeUnit(ctx context.Context, row *Record, now int64, summary bool) *ChangeUnit {
	return &ChangeUnit{Ctx: ctx, Row: *row, Now: now, Summary: summary, runtime: m.runtime}
}

func (m *Manager) listSummaries(ctx context.Context, after int64) ([]contract.Conversation, error) {
	rows, err := m.repo.ListConversations(ctx, after)
	if err != nil {
		return nil, fmt.Errorf("list conversation summaries: %w", err)
	}
	ids := make([]string, len(rows))
	for i := range rows {
		ids[i] = rows[i].SessionID
	}
	sessions, err := m.runtime.GetMany(ctx, ids)
	if err != nil {
		return nil, fmt.Errorf("read conversation sessions: %w", err)
	}
	byID := make(map[string]*RuntimeSession, len(sessions))
	for i := range sessions {
		byID[sessions[i].ID] = &sessions[i]
	}
	result := make([]contract.Conversation, 0, len(rows))
	for i := range rows {
		row := &rows[i]
		session, ok := byID[row.SessionID]
		if !ok {
			return nil, fmt.Errorf("read conversation %s session %s: %w", row.ID, row.SessionID, errs.ErrInternal)
		}
		result = append(result, Summary(row, session))
	}
	return result, nil
}

func (m *Manager) insertRow(ctx context.Context, id, sessionID string, now int64, side *SideCreation) error {
	if side == nil {
		if err := m.repo.InsertConversation(ctx, id, sessionID, now); err != nil {
			return fmt.Errorf("persist conversation: %w", err)
		}
		return nil
	}
	if err := m.repo.InsertSideConversation(ctx, id, sessionID, now, side); err != nil {
		return fmt.Errorf("persist conversation side reference: %w", err)
	}
	return nil
}

func (m *Manager) applyPermission(ctx context.Context, id string, patch contract.SettingsPatch) error {
	if patch.PermissionMode == nil {
		return nil
	}
	row, err := m.ReadRecord(ctx, id)
	if err != nil {
		return err
	}
	session, err := m.runtime.Get(ctx, row.SessionID)
	if err != nil {
		return fmt.Errorf("read session settings: %w", err)
	}
	prefs, err := MergeSettings(session.Settings, patch)
	if err != nil {
		return fmt.Errorf("validate session settings: %w", err)
	}
	if err := m.runtime.ApplyPermission(ctx, row.SessionID, prefs.PermissionMode); err != nil {
		return fmt.Errorf("apply conversation permission: %w", err)
	}
	return nil
}

func (m *Manager) verifyCompletion(u *ChangeUnit, shown contract.CompletionPosition) error {
	if shown.Seq == u.Row.CompletionSeq && shown.TurnID == u.Row.CompletedTurnID {
		return nil
	}
	page, err := m.runtime.ListEvents(u.Ctx, u.Row.SessionID, shown.Seq-1, 1)
	if err != nil {
		return fmt.Errorf("verify conversation completion: %w", err)
	}
	if len(page.Events) == 0 {
		return errs.ErrInvalidArgument
	}
	event := &page.Events[0]
	if event.Seq != shown.Seq || event.TurnID != shown.TurnID || event.Type != string(contract.EventTurnCompleted) {
		return errs.ErrInvalidArgument
	}
	var turn contract.Turn
	if err := json.Unmarshal(event.Payload, &turn); err != nil {
		return fmt.Errorf("decode conversation completion: %w", err)
	}
	if turn.Status != contract.TurnCompleted {
		return errs.ErrInvalidArgument
	}
	return nil
}

func (m *Manager) checkArchivePatch(u *ChangeUnit, archived *bool) error {
	if archived == nil {
		return nil
	}
	session, err := m.runtime.Get(u.Ctx, u.Row.SessionID)
	if err != nil {
		return fmt.Errorf("read conversation parent: %w", err)
	}
	if session.ParentSessionID != "" {
		return contract.ErrDelegationDeleteNotAllowed
	}
	return nil
}

func (m *Manager) deleteConversation(ctx context.Context, id string, child bool) error {
	delivered := make(chan error, 1)
	err := m.tx.InTx(ctx, func(ctx context.Context) error {
		return m.deleteInTx(ctx, id, child, delivered)
	})
	if err != nil {
		return fmt.Errorf("delete conversation: %w", err)
	}
	select {
	case err := <-delivered:
		return err
	default:
		return nil
	}
}

func (m *Manager) deleteInTx(ctx context.Context, id string, child bool, delivered chan<- error) error {
	row, err := m.ReadRecord(ctx, id)
	if err != nil {
		return err
	}
	rt, err := m.runtime.Get(ctx, row.SessionID)
	if err != nil {
		return fmt.Errorf("read deleting conversation session: %w", err)
	}
	if rt.ParentSessionID != "" && !child {
		return contract.ErrDelegationDeleteNotAllowed
	}
	for _, hook := range m.beforeDelete {
		if err := hook(ctx, row.SessionID); err != nil {
			return fmt.Errorf("prepare conversation deletion: %w", err)
		}
	}
	if err := m.repo.DeleteConversation(ctx, id); err != nil {
		return fmt.Errorf("delete conversation owner: %w", err)
	}
	seq, err := m.repo.NextListSeq(ctx)
	if err != nil {
		return fmt.Errorf("allocate deletion sequence: %w", err)
	}
	closeProvider, err := m.runtime.Delete(ctx, row.SessionID)
	if err != nil {
		return fmt.Errorf("delete conversation runtime: %w", err)
	}
	m.tx.AfterCommit(ctx, func(post context.Context) {
		m.publisher.PublishDeleted(post, seq, id)
		if closeProvider != nil {
			err := closeProvider(post)
			delivered <- err
			if err != nil {
				m.logger.ErrorContext(post, "close deleted conversation", "error", err)
			}
		}
	})
	return nil
}

func (m *Manager) publishChange(post context.Context, u *ChangeUnit, updated *contract.Conversation) {
	m.publisher.PublishEvents(post, u.Row.ID, u.Events)
	if len(u.Events) > 0 {
		for _, observe := range m.observers {
			observe(post, u.Row.ID, u.Row.SessionID, u.Events)
		}
	}
	if u.Summary {
		m.publisher.PublishSummaries(post, u.Row.ListSeq, []contract.Conversation{*updated})
	}
	if u.GenerateTitle {
		m.ScheduleTitle(post, u.Row.ID, u.Row.SessionID)
	}
	if u.Dispatch != nil {
		if err := u.Dispatch(post); err != nil {
			m.logger.ErrorContext(post, "schedule conversation turn", "conversation_id", u.Row.ID, "error", err)
		}
	}
}
