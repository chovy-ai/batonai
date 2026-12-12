// Package session implements managed agent sessions, turn dispatch, event summaries, and startup recovery.
package session

import (
	"context"
	"fmt"
	"log/slog"
	"path/filepath"
	"strings"
	"sync"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/modules/agent/contract"
	"github.com/chovy-ai/batonai/daemon/internal/shared/clock"
	"github.com/chovy-ai/batonai/daemon/internal/shared/idgen"
	"github.com/chovy-ai/batonai/shared/errs"
)

// Tx runs repository work inside a write or read transaction and schedules post-commit callbacks.
type Tx interface {
	InTx(ctx context.Context, fn func(context.Context) error) error
	InReadTx(ctx context.Context, fn func(context.Context) error) error
	AfterCommit(ctx context.Context, fn func(context.Context))
}

// Record is the persisted summary row owned by the agent module.
type Record struct {
	Source             string
	ID                 string
	AgentID            string
	RuntimeSessionID   string
	Title              string
	Archived           bool
	LastMessagePreview string
	CreatedAt          time.Time
	UpdatedAt          time.Time
	ListSeq            int64
}

// RuntimeSession mirrors the runtime execution state owned by the runtime gateway.
type RuntimeSession struct {
	ParentSessionID     string
	ID                  string
	OwnerID             string
	Provider            contract.Provider
	Cwd                 string
	Settings            contract.Settings
	ActiveTurnID        string
	LastSeq             int64
	PendingInteractions int32
}

// CreateRuntimeInput supplies initial parameters for creating a runtime session.
type CreateRuntimeInput struct {
	ParentSessionID string
	Title           string
	AgentID         string
	SessionID       string
	Provider        contract.Provider
	Cwd             string
	Settings        contract.Settings
}

// Followup delivers side effects to the provider runtime after a transaction commits.
type Followup func(context.Context) error

// RuntimeLaunch carries the agent's current launch configuration for a single Send.
type RuntimeLaunch struct {
	RuntimeSessionID      string
	Delegation            bool
	AgentSessionID        string
	Instructions          string
	MemoryAttached        bool
	MemoryDirs            []string
	Env                   map[string]string
	Args                  []string
	MCPServers            map[string]contract.MCPServer
	Skills                []contract.Skill
	DisabledRuntimeSkills []string
}

// DetachedInteraction holds the resolved state of a detached interaction to resume.
type DetachedInteraction struct {
	ID      string
	Kind    string
	Request string
	Status  string
	Answer  string
}

// RuntimeAnswerResult is returned by RuntimeGateway.Answer inside the write transaction.
type RuntimeAnswerResult struct {
	Events               []contract.SessionEvent
	DetachedInteractions []DetachedInteraction
	ResumeText           string
	Followup             Followup
}

// Repo persists agent session summaries and list sequence counters.
type Repo interface {
	Create(ctx context.Context, rec *Record) (Record, error)
	Get(ctx context.Context, key contract.SessionKey) (Record, error)
	GetByID(ctx context.Context, id string) (Record, error)
	GetByRuntimeID(context.Context, string) (Record, error)
	List(ctx context.Context, agentID string, archived bool, afterSeq int64) ([]Record, error)
	ListSeq(ctx context.Context) (int64, error)
	NextListSeq(ctx context.Context) (int64, error)
	Save(ctx context.Context, rec *Record) error
	Delete(ctx context.Context, id string) error
}

// AgentLookup reads an agent definition to check existence, archival, and launch config.
type AgentLookup interface {
	GetAgent(ctx context.Context, id string) (contract.Agent, error)
}

// SkillLoader reads enabled skill snapshots for a launch.
type SkillLoader interface {
	SkillsForLaunch(ctx context.Context, agentID string) ([]contract.Skill, error)
}

// MemoryTurn holds prepared memory instructions, incremental reminder, and writable dirs for one turn.
type MemoryTurn struct {
	Attached     bool
	Instructions string
	Reminder     string
	WritableDirs []string
	Commit       func(context.Context)
}

// MemoryContext prepares per-session memory mounts, frozen instructions, and change reminders.
type MemoryContext interface {
	PrepareTurn(ctx context.Context, runtimeSessionID, agentID, source, cwd string, first bool) MemoryTurn
	DeleteSession(ctx context.Context, runtimeSessionID string)
}

// RuntimeGateway abstracts the underlying agent runtime for managed sessions.
type RuntimeGateway interface {
	Create(ctx context.Context, in *CreateRuntimeInput) (RuntimeSession, error)
	Get(ctx context.Context, runtimeSessionID string) (RuntimeSession, error)
	GetMany(ctx context.Context, runtimeSessionIDs []string) ([]RuntimeSession, error)
	ListTurns(ctx context.Context, runtimeSessionID string, before int64, limit int32) (contract.TurnPage, error)
	ListEvents(ctx context.Context, runtimeSessionID string, after int64, limit int32) (contract.EventPage, error)
	UpdateSettings(ctx context.Context, runtimeSessionID string, patch contract.SettingsPatch) (bool, error)
	ApplyPermission(ctx context.Context, runtimeSessionID string, patch contract.SettingsPatch) error
	SetCwd(ctx context.Context, runtimeSessionID, cwd string) (bool, error)
	Delete(ctx context.Context, runtimeSessionID string) (Followup, error)
	Submit(context.Context, string, *contract.RuntimeSubmitInput) (contract.SubmitResult, error)
	GetQueue(context.Context, string) (contract.QueueContent, error)
	UpdateQueue(context.Context, string, *contract.QueueAction) (contract.QueueResult, error)
	HoldQueue(context.Context, string) (contract.QueueResult, error)
	CancelChild(context.Context, string, string, string) (Followup, error)
	Steer(ctx context.Context, runtimeSessionID, turnID string, in *contract.SessionInput) (contract.Message, error)
	Interrupt(ctx context.Context, runtimeSessionID, turnID string) (Followup, error)
	Answer(ctx context.Context, runtimeSessionID, interactionID, status, answer string) (RuntimeAnswerResult, error)
	ListRecoverable(ctx context.Context) ([]RuntimeSession, error)
	Recover(ctx context.Context, runtimeSessionID string) ([]contract.SessionEvent, error)
}

// EventPublisher emits post-commit session list and event notifications.
type EventPublisher interface {
	PublishSessionEvents(ctx context.Context, sessionID string, events []contract.SessionEvent)
	PublishSessionUpdated(ctx context.Context, listSeq int64, session *contract.Session)
	PublishSessionDeleted(ctx context.Context, agentID, sessionID string, listSeq int64)
}

// AgentSession manages lazy sessions owned by agents, turn dispatch, summaries, and recovery.
type AgentSession struct {
	repo         Repo
	agents       AgentLookup
	skills       SkillLoader
	memory       MemoryContext
	runtime      RuntimeGateway
	publisher    EventPublisher
	tx           Tx
	clock        clock.Clock
	ids          idgen.Generator
	logger       *slog.Logger
	observerMu   sync.RWMutex
	observers    []contract.SessionEventObserver
	beforeDelete []func(context.Context, string) error
}

var _ contract.SessionService = (*AgentSession)(nil)

// ObserveEvents registers a post-commit observer for committed session events.
func (s *AgentSession) ObserveEvents(observer contract.SessionEventObserver) {
	if observer == nil {
		return
	}
	s.observerMu.Lock()
	defer s.observerMu.Unlock()
	s.observers = append(s.observers, observer)
}

// New constructs an AgentSession domain service.
func New(
	repo Repo,
	agents AgentLookup,
	skills SkillLoader,
	mem MemoryContext,
	runtime RuntimeGateway,
	publisher EventPublisher,
	tx Tx,
	clk clock.Clock,
	ids idgen.Generator,
	logger *slog.Logger,
) *AgentSession {
	return &AgentSession{
		repo: repo, agents: agents, skills: skills, memory: mem, runtime: runtime,
		publisher: publisher, tx: tx, clock: clk, ids: ids, logger: logger.With("module", "agent"),
	}
}

// CreateSession persists a lazy managed session and copies the agent's initial settings.
func (s *AgentSession) CreateSession(ctx context.Context, agentID, cwd string) (contract.Session, error) {
	return s.createSessionWithSource(ctx, agentID, cwd, contract.SourceChat)
}

// CreateIMSession persists a lazy managed session owned by an IM DM or group chat binding.
func (s *AgentSession) CreateIMSession(ctx context.Context, agentID, cwd string, group bool) (contract.Session, error) {
	source := contract.SourceIM
	if group {
		source = contract.SourceIMGroup
	}
	return s.createSessionWithSource(ctx, agentID, cwd, source)
}

// ListSessions reads summaries and their list sequence from a consistent database snapshot.
func (s *AgentSession) ListSessions(ctx context.Context, agentID string, archived bool, after int64) (contract.SessionPage, error) {
	if after < 0 {
		return contract.SessionPage{}, errs.ErrInvalidArgument
	}
	var out contract.SessionPage
	err := s.tx.InReadTx(ctx, func(ctx context.Context) error {
		if _, err := s.agents.GetAgent(ctx, agentID); err != nil {
			return fmt.Errorf("read agent %q: %w", agentID, err)
		}
		seq, err := s.repo.ListSeq(ctx)
		if err != nil {
			return fmt.Errorf("read agent session list sequence: %w", err)
		}
		rows, err := s.repo.List(ctx, agentID, archived, after)
		if err != nil {
			return fmt.Errorf("list agent sessions: %w", err)
		}
		out.ListSeq = seq
		out.Sessions, err = s.sessionSummaries(ctx, rows)
		return err
	})
	if err != nil {
		return contract.SessionPage{}, fmt.Errorf("read agent session list: %w", err)
	}
	return out, nil
}

// GetSession returns a session only when its key names the owning agent.
func (s *AgentSession) GetSession(ctx context.Context, key contract.SessionKey) (contract.Session, error) {
	var out contract.Session
	err := s.tx.InReadTx(ctx, func(ctx context.Context) error {
		rec, err := s.repo.Get(ctx, key)
		if err != nil {
			return fmt.Errorf("read agent session: %w", err)
		}
		out, err = s.readSummary(ctx, &rec)
		return err
	})
	if err != nil {
		return contract.Session{}, fmt.Errorf("read agent session summary: %w", err)
	}
	return out, nil
}

// ListTurns returns paged turn content from the owned runtime session.
func (s *AgentSession) ListTurns(ctx context.Context, key contract.SessionKey, before int64, limit int32) (contract.TurnPage, error) {
	var page contract.TurnPage
	err := s.tx.InReadTx(ctx, func(ctx context.Context) error {
		rec, err := s.repo.Get(ctx, key)
		if err != nil {
			return fmt.Errorf("read agent session: %w", err)
		}
		page, err = s.runtime.ListTurns(ctx, rec.RuntimeSessionID, before, limit)
		if err != nil {
			return fmt.Errorf("read agent session turns: %w", err)
		}
		return nil
	})
	if err != nil {
		return contract.TurnPage{}, fmt.Errorf("read agent session turns snapshot: %w", err)
	}
	return page, nil
}

// ListEvents returns durable events following the requested cursor.
func (s *AgentSession) ListEvents(ctx context.Context, key contract.SessionKey, after int64, limit int32) (contract.EventPage, error) {
	if after < 0 || limit < 0 {
		return contract.EventPage{}, errs.ErrInvalidArgument
	}
	var page contract.EventPage
	err := s.tx.InReadTx(ctx, func(ctx context.Context) error {
		rec, err := s.repo.Get(ctx, key)
		if err != nil {
			return fmt.Errorf("read agent session: %w", err)
		}
		page, err = s.runtime.ListEvents(ctx, rec.RuntimeSessionID, after, limit)
		if err != nil {
			return fmt.Errorf("read agent session events: %w", err)
		}
		return nil
	})
	if err != nil {
		return contract.EventPage{}, fmt.Errorf("read agent session events snapshot: %w", err)
	}
	return page, nil
}

// UpdateSession changes a session's title and archive flag.
func (s *AgentSession) UpdateSession(ctx context.Context, key contract.SessionKey, patch contract.SessionPatch) (contract.Session, error) {
	return s.updateSession(ctx, key, func(_ context.Context, rec *Record) (bool, error) {
		if rec.Source == contract.SourceDelegation && patch.Archived != nil {
			return false, contract.ErrChildSessionProtected
		}
		title, archived := rec.Title, rec.Archived
		if patch.Title != nil {
			rec.Title = *patch.Title
		}
		if patch.Archived != nil {
			rec.Archived = *patch.Archived
		}
		return rec.Title != title || rec.Archived != archived, nil
	})
}

// UpdateSettings updates the session's own provider settings.
func (s *AgentSession) UpdateSettings(ctx context.Context, key contract.SessionKey, patch contract.SettingsPatch) (contract.Session, error) {
	if err := s.applyPermission(ctx, key, patch); err != nil {
		return contract.Session{}, err
	}
	return s.updateSession(ctx, key, func(ctx context.Context, rec *Record) (bool, error) {
		changed, err := s.runtime.UpdateSettings(ctx, rec.RuntimeSessionID, patch)
		if err != nil {
			return false, fmt.Errorf("update agent session settings: %w", err)
		}
		return changed, nil
	})
}

// SetDirectory changes the working directory before a session has any turns.
func (s *AgentSession) SetDirectory(ctx context.Context, key contract.SessionKey, cwd string) (contract.Session, error) {
	if !validDirectory(cwd) {
		return contract.Session{}, errs.ErrInvalidArgument
	}
	return s.updateSession(ctx, key, func(ctx context.Context, rec *Record) (bool, error) {
		changed, err := s.runtime.SetCwd(ctx, rec.RuntimeSessionID, cwd)
		if err != nil {
			return false, fmt.Errorf("set agent session directory: %w", err)
		}
		return changed, nil
	})
}

// DeleteSession rejects sub-task removal; its parent owns that lifetime.
func (s *AgentSession) DeleteSession(ctx context.Context, key contract.SessionKey) error {
	return s.deleteSession(ctx, key, false)
}

func (s *AgentSession) deleteSession(ctx context.Context, key contract.SessionKey, child bool) error {
	return s.changeAvailableSession(ctx, key, child, func(ctx context.Context, rec *Record, _ *contract.Agent) error {
		if rec.Source == contract.SourceDelegation && !child {
			return contract.ErrChildSessionProtected
		}
		for _, hook := range s.beforeDelete {
			if err := hook(ctx, rec.RuntimeSessionID); err != nil {
				return fmt.Errorf("prepare session deletion: %w", err)
			}
		}
		followup, err := s.runtime.Delete(ctx, rec.RuntimeSessionID)
		if err != nil {
			return fmt.Errorf("delete agent runtime: %w", err)
		}
		if err = s.repo.Delete(ctx, rec.ID); err != nil {
			return fmt.Errorf("delete agent session: %w", err)
		}
		seq, err := s.repo.NextListSeq(ctx)
		if err != nil {
			return fmt.Errorf("allocate session deletion sequence: %w", err)
		}
		s.tx.AfterCommit(ctx, func(post context.Context) {
			s.publisher.PublishSessionDeleted(post, rec.AgentID, rec.ID, seq)
			s.memory.DeleteSession(post, rec.RuntimeSessionID)
			s.runFollowup(post, rec.ID, followup)
		})
		return nil
	})
}

func (s *AgentSession) notifyObservers(ctx context.Context, agentID, sessionID, runtimeSessionID string, events []contract.SessionEvent) {
	s.observerMu.RLock()
	observers := make([]contract.SessionEventObserver, len(s.observers))
	copy(observers, s.observers)
	s.observerMu.RUnlock()
	for _, fn := range observers {
		fn(ctx, agentID, sessionID, runtimeSessionID, events)
	}
}

func (s *AgentSession) applyPermission(ctx context.Context, key contract.SessionKey, patch contract.SettingsPatch) error {
	if patch.PermissionMode == nil {
		return nil
	}
	rec, err := s.repo.Get(ctx, key)
	if err != nil {
		return fmt.Errorf("read agent session: %w", err)
	}
	if _, err := s.activeAgent(ctx, rec.AgentID); err != nil {
		return err
	}
	if err := s.runtime.ApplyPermission(ctx, rec.RuntimeSessionID, patch); err != nil {
		return fmt.Errorf("update agent runtime permission: %w", err)
	}
	return nil
}

func (s *AgentSession) changeSession(ctx context.Context, key contract.SessionKey, change func(context.Context, *Record, *contract.Agent) error) error {
	return s.changeAvailableSession(ctx, key, false, change)
}

func (s *AgentSession) changeAvailableSession(ctx context.Context, key contract.SessionKey, allowArchived bool, change func(context.Context, *Record, *contract.Agent) error) error {
	err := s.tx.InTx(ctx, func(ctx context.Context) error {
		rec, err := s.repo.Get(ctx, key)
		if err != nil {
			return fmt.Errorf("read agent session: %w", err)
		}
		def, err := s.agents.GetAgent(ctx, rec.AgentID)
		if err != nil {
			return fmt.Errorf("read session agent: %w", err)
		}
		if def.ArchivedAt != nil && (!allowArchived || rec.Source != contract.SourceDelegation) {
			return contract.ErrAgentArchived
		}
		return change(ctx, &rec, &def)
	})
	if err != nil {
		return fmt.Errorf("change agent session: %w", err)
	}
	return nil
}

func (s *AgentSession) createSessionWithSource(ctx context.Context, agentID, cwd, source string) (contract.Session, error) {
	if !validDirectory(cwd) {
		return contract.Session{}, errs.ErrInvalidArgument
	}
	sessionID, err := s.newID()
	if err != nil {
		return contract.Session{}, err
	}
	var out contract.Session
	err = s.tx.InTx(ctx, func(ctx context.Context) error {
		def, err := s.activeAgent(ctx, agentID)
		if err != nil {
			return err
		}
		rt, err := s.runtime.Create(ctx, &CreateRuntimeInput{
			AgentID: agentID, SessionID: sessionID, Provider: def.Config.Provider, Cwd: cwd, Settings: def.Config.Settings,
		})
		if err != nil {
			return fmt.Errorf("create agent runtime session: %w", err)
		}
		now := s.clock.Now()
		rec, err := s.repo.Create(ctx, &Record{
			ID: sessionID, AgentID: agentID, RuntimeSessionID: rt.ID, Source: source, CreatedAt: now, UpdatedAt: now,
		})
		if err != nil {
			return fmt.Errorf("insert agent session: %w", err)
		}
		out, err = s.saveSession(ctx, &rec, &rt)
		return err
	})
	if err != nil {
		return contract.Session{}, fmt.Errorf("create agent session: %w", err)
	}
	return out, nil
}

func (s *AgentSession) updateSession(
	ctx context.Context,
	key contract.SessionKey,
	update func(context.Context, *Record) (bool, error),
) (contract.Session, error) {
	var out contract.Session
	err := s.changeSession(ctx, key, func(ctx context.Context, rec *Record, _ *contract.Agent) error {
		changed, err := update(ctx, rec)
		if err != nil {
			return err
		}
		if !changed {
			out, err = s.readSummary(ctx, rec)
			return err
		}
		rt, err := s.runtime.Get(ctx, rec.RuntimeSessionID)
		if err != nil {
			return fmt.Errorf("read updated agent runtime session: %w", err)
		}
		out, err = s.saveSession(ctx, rec, &rt)
		return err
	})
	return out, err
}

func (s *AgentSession) activeAgent(ctx context.Context, id string) (contract.Agent, error) {
	def, err := s.agents.GetAgent(ctx, id)
	if err != nil {
		return contract.Agent{}, fmt.Errorf("read agent %q: %w", id, err)
	}
	if def.ArchivedAt != nil {
		return contract.Agent{}, contract.ErrAgentArchived
	}
	return def, nil
}

func (s *AgentSession) sessionSummaries(ctx context.Context, rows []Record) ([]contract.Session, error) {
	ids := make([]string, len(rows))
	for i := range rows {
		ids[i] = rows[i].RuntimeSessionID
	}
	runtimes, err := s.runtime.GetMany(ctx, ids)
	if err != nil {
		return nil, fmt.Errorf("read agent runtime sessions: %w", err)
	}
	byID := make(map[string]*RuntimeSession, len(runtimes))
	for i := range runtimes {
		byID[runtimes[i].ID] = &runtimes[i]
	}
	out := make([]contract.Session, 0, len(rows))
	for i := range rows {
		rt := byID[rows[i].RuntimeSessionID]
		if rt == nil {
			return nil, fmt.Errorf("agent session %s has no runtime session: %w", rows[i].ID, errs.ErrInternal)
		}
		out = append(out, sessionSummary(&rows[i], rt))
	}
	return out, nil
}

func (s *AgentSession) readSummary(ctx context.Context, rec *Record) (contract.Session, error) {
	rt, err := s.runtime.Get(ctx, rec.RuntimeSessionID)
	if err != nil {
		return contract.Session{}, fmt.Errorf("read agent runtime session: %w", err)
	}
	return sessionSummary(rec, &rt), nil
}

func (s *AgentSession) newID() (string, error) {
	id, err := s.ids.New()
	if err != nil {
		return "", fmt.Errorf("generate ID: %w", err)
	}
	return id.String(), nil
}

func sessionSummary(rec *Record, rt *RuntimeSession) contract.Session {
	return contract.Session{
		ID: rec.ID, RuntimeSessionID: rec.RuntimeSessionID, AgentID: rec.AgentID, Source: rec.Source, Title: rec.Title, Archived: rec.Archived,
		LastMessagePreview: rec.LastMessagePreview, ListSeq: rec.ListSeq,
		CreatedAt: rec.CreatedAt, UpdatedAt: rec.UpdatedAt,
		Provider: rt.Provider, Cwd: rt.Cwd, Settings: rt.Settings, ActiveTurnID: rt.ActiveTurnID,
		LastSeq: rt.LastSeq, PendingInteractions: rt.PendingInteractions,
	}
}

func validDirectory(cwd string) bool { return filepath.IsAbs(cwd) && !strings.ContainsRune(cwd, 0) }
