// Package bot manages IM bot configuration, credential sealing, QR onboarding, and runtime lifecycle.
package bot

import (
	"context"
	"fmt"
	"log/slog"
	"path/filepath"
	"strings"
	"sync"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/modules/im/contract"
	"github.com/chovy-ai/batonai/daemon/internal/shared/clock"
	"github.com/chovy-ai/batonai/daemon/internal/shared/idgen"
)

// Tx runs repository work inside SQLite read or write transactions and schedules post-commit hooks.
type Tx interface {
	InTx(ctx context.Context, fn func(context.Context) error) error
	InReadTx(ctx context.Context, fn func(context.Context) error) error
	AfterCommit(ctx context.Context, fn func(context.Context))
}

// Record is the persisted im_bot row with sealed credentials.
type Record struct {
	ID               string
	AgentID          string
	Platform         contract.Platform
	Name             string
	Enabled          bool
	AppKey           string
	BotExternalID    string
	CredentialsEnc   []byte
	DefaultCwd       string
	GroupTriggerMode contract.GroupTriggerMode
	CreatedAt        time.Time
	UpdatedAt        time.Time
}

// BindingRecord is the persisted im_binding row viewed by bot management APIs.
type BindingRecord struct {
	ID           string
	BotID        string
	ChatType     string
	BindingKey   string
	ChatID       string
	SessionID    string
	DeliveredSeq int64
	ArchivedAt   *time.Time
	CreatedAt    time.Time
	UpdatedAt    time.Time
}

// RuntimeStatusSnapshot holds live connection state reported by infra/im.
type RuntimeStatusSnapshot struct {
	BotID         string
	Status        contract.RuntimeStatus
	LastError     string
	ConnectedAt   *time.Time
	BotExternalID string
	UpdatedAt     time.Time
}

// RuntimeBotConfig is the decrypted payload handed to infra/im when starting or reloading a bot.
type RuntimeBotConfig struct {
	BotID           string
	Platform        contract.Platform
	AppKey          string
	BotExternalID   string
	CredentialsJSON []byte
}

// RegistrationBeginRequest passes onboarding options to infra/im.
type RegistrationBeginRequest struct {
	RegistrationID string
	Platform       contract.Platform
	Region         string
	BotName        string
}

// RegistrationTicket is returned when a platform initiates QR onboarding.
type RegistrationTicket struct {
	RegistrationID      string
	VerificationURI     string
	ExpiresAt           time.Time
	PollIntervalSeconds int32
}

// RegistrationResult carries newly provisioned credentials from infra/im.
type RegistrationResult struct {
	Platform        contract.Platform
	AppKey          string
	BotExternalID   string
	BotDisplayName  string
	Region          string
	CredentialsJSON []byte
	InstallerOpenID string
}

// Repo persists im_bot and im_binding rows.
type Repo interface {
	CreateBot(ctx context.Context, rec *Record) error
	GetBot(ctx context.Context, botID string) (Record, error)
	ListBots(ctx context.Context, agentID *string) ([]Record, error)
	ListEnabledBots(ctx context.Context) ([]Record, error)
	UpdateBot(ctx context.Context, rec *Record) error
	SetBotEnabled(ctx context.Context, botID string, enabled bool, updatedAt time.Time) error
	UpdateBotExternalID(ctx context.Context, botID, externalID string, updatedAt time.Time) error
	DeleteBot(ctx context.Context, botID string) error
	ListBindings(ctx context.Context, botID string, includeArchived bool) ([]BindingRecord, error)
	GetBinding(ctx context.Context, bindingID string) (BindingRecord, error)
	ArchiveBinding(ctx context.Context, bindingID string, archivedAt time.Time) (bool, error)
}

// AgentLookup validates that a target agent exists and is not archived.
type AgentLookup interface {
	EnsureActiveAgent(ctx context.Context, agentID string) error
}

// Sealer encrypts and decrypts bot credential payloads bound to a purpose string.
type Sealer interface {
	Seal(purpose string, plaintext []byte) ([]byte, error)
	Open(purpose string, ciphertext []byte) ([]byte, error)
}

// RuntimeGateway abstracts infra/im.Runtime for bot lifecycle and registration.
type RuntimeGateway interface {
	ListPlatforms() []contract.PlatformInfo
	Capabilities(platform contract.Platform) (contract.Capabilities, bool)
	StartBot(ctx context.Context, cfg *RuntimeBotConfig) error
	ReloadBot(ctx context.Context, cfg *RuntimeBotConfig) error
	StopBot(ctx context.Context, botID string) error
	TestBot(ctx context.Context, cfg *RuntimeBotConfig) (contract.ProbeResult, error)
	BeginRegistration(ctx context.Context, req RegistrationBeginRequest, onDone func(context.Context, *RegistrationResult), onFail func(context.Context, string, error)) (RegistrationTicket, error)
	CancelRegistration(registrationID string)
}

// EventPublisher emits post-commit bot and binding events on stream.Hub.
type EventPublisher interface {
	PublishBotUpdated(ctx context.Context, bot *contract.Bot)
	PublishBotDeleted(ctx context.Context, botID string)
	PublishBotStatusUpdated(ctx context.Context, st *RuntimeStatusSnapshot)
	PublishBindingUpdated(ctx context.Context, binding *contract.Binding)
}

// BindingResetHook notifies the bridge when a binding is archived from management RPCs.
type BindingResetHook func(sessionID string)

// Manager owns bot CRUD, credential protection, live status tracking, and QR registration.
type Manager struct {
	repo      Repo
	agents    AgentLookup
	sealer    Sealer
	runtime   RuntimeGateway
	publisher EventPublisher
	tx        Tx
	clock     clock.Clock
	ids       idgen.Generator
	logger    *slog.Logger

	statusMu sync.RWMutex
	statuses map[string]RuntimeStatusSnapshot

	regMu sync.Mutex
	regs  map[string]*regState

	resetHookMu sync.RWMutex
	resetHook   BindingResetHook
}

var _ contract.Service = (*Manager)(nil)

// New constructs a bot Manager.
func New(
	repo Repo,
	agents AgentLookup,
	sealer Sealer,
	runtime RuntimeGateway,
	publisher EventPublisher,
	tx Tx,
	clk clock.Clock,
	ids idgen.Generator,
	logger *slog.Logger,
) *Manager {
	return &Manager{
		repo:      repo,
		agents:    agents,
		sealer:    sealer,
		runtime:   runtime,
		publisher: publisher,
		tx:        tx,
		clock:     clk,
		ids:       ids,
		logger:    logger.With("module", "im"),
		statuses:  make(map[string]RuntimeStatusSnapshot),
		regs:      make(map[string]*regState),
	}
}

// SetBindingResetHook registers a callback invoked after a binding is archived.
func (m *Manager) SetBindingResetHook(fn BindingResetHook) {
	m.resetHookMu.Lock()
	defer m.resetHookMu.Unlock()
	m.resetHook = fn
}

// ListPlatforms returns all supported IM platforms and their capability matrices.
func (m *Manager) ListPlatforms(_ context.Context) []contract.PlatformInfo {
	return m.runtime.ListPlatforms()
}

// ListBots returns all configured bots (optionally filtered by agent_id) with masked credentials and live status.
func (m *Manager) ListBots(ctx context.Context, agentID *string) ([]contract.Bot, error) {
	var rows []Record
	err := m.tx.InReadTx(ctx, func(readCtx context.Context) error {
		var readErr error
		rows, readErr = m.repo.ListBots(readCtx, agentID)
		if readErr != nil {
			return fmt.Errorf("query im bots: %w", readErr)
		}
		return nil
	})
	if err != nil {
		return nil, fmt.Errorf("list im bots: %w", err)
	}
	out := make([]contract.Bot, 0, len(rows))
	for i := range rows {
		out = append(out, m.toBotView(&rows[i]))
	}
	return out, nil
}

// GetBot returns one bot with masked credentials and live runtime status.
func (m *Manager) GetBot(ctx context.Context, botID string) (contract.Bot, error) {
	var rec Record
	err := m.tx.InReadTx(ctx, func(readCtx context.Context) error {
		var readErr error
		rec, readErr = m.repo.GetBot(readCtx, botID)
		if readErr != nil {
			return fmt.Errorf("query im bot: %w", readErr)
		}
		return nil
	})
	if err != nil {
		return contract.Bot{}, fmt.Errorf("get im bot: %w", err)
	}
	return m.toBotView(&rec), nil
}

// GetBotRecord reads a raw persisted bot record for internal bridge operations.
func (m *Manager) GetBotRecord(ctx context.Context, botID string) (Record, error) {
	var rec Record
	err := m.tx.InReadTx(ctx, func(readCtx context.Context) error {
		var readErr error
		rec, readErr = m.repo.GetBot(readCtx, botID)
		if readErr != nil {
			return fmt.Errorf("query im bot record: %w", readErr)
		}
		return nil
	})
	if err != nil {
		return Record{}, fmt.Errorf("read im bot record: %w", err)
	}
	return rec, nil
}

// CreateBot validates and persists a manually configured IM bot, starting it post-commit when enabled.
func (m *Manager) CreateBot(ctx context.Context, in *contract.CreateBotInput) (contract.Bot, error) {
	name := strings.TrimSpace(in.Name)
	if name == "" || len([]rune(name)) > 120 {
		return contract.Bot{}, fmt.Errorf("%w: invalid bot name", contract.ErrInvalidBotConfig)
	}
	if _, ok := m.runtime.Capabilities(in.Platform); !ok {
		return contract.Bot{}, fmt.Errorf("%w: unsupported platform %q", contract.ErrInvalidBotConfig, in.Platform)
	}
	triggerMode, err := normalizeTriggerMode(in.GroupTriggerMode)
	if err != nil {
		return contract.Bot{}, err
	}
	cwd, err := normalizeDefaultCwd(in.DefaultCwd)
	if err != nil {
		return contract.Bot{}, err
	}
	if err := m.agents.EnsureActiveAgent(ctx, in.AgentID); err != nil {
		return contract.Bot{}, fmt.Errorf("validate target agent: %w", err)
	}
	plainCreds, appKey, summary, err := normalizeCredentials(in.Platform, in.Credentials, nil)
	if err != nil {
		return contract.Bot{}, err
	}
	botUUID, err := m.ids.New()
	if err != nil {
		return contract.Bot{}, fmt.Errorf("generate im bot id: %w", err)
	}
	botID := botUUID.String()
	sealed, err := m.sealer.Seal(sealPurpose(botID), plainCreds)
	if err != nil {
		return contract.Bot{}, fmt.Errorf("seal im bot credentials: %w", err)
	}

	now := m.clock.Now()
	rec := Record{
		ID:               botID,
		AgentID:          in.AgentID,
		Platform:         in.Platform,
		Name:             name,
		Enabled:          in.Enabled,
		AppKey:           appKey,
		CredentialsEnc:   sealed,
		DefaultCwd:       cwd,
		GroupTriggerMode: triggerMode,
		CreatedAt:        now,
		UpdatedAt:        now,
	}
	var view contract.Bot
	err = m.tx.InTx(ctx, func(txCtx context.Context) error {
		if createErr := m.repo.CreateBot(txCtx, &rec); createErr != nil {
			return fmt.Errorf("insert im bot: %w", createErr)
		}
		view = m.buildBotView(&rec, summary)
		m.tx.AfterCommit(txCtx, func(postCtx context.Context) {
			if rec.Enabled {
				m.startRuntimeBot(postCtx, &rec, plainCreds)
			}
			m.publisher.PublishBotUpdated(postCtx, &view)
		})
		return nil
	})
	if err != nil {
		return contract.Bot{}, fmt.Errorf("create im bot: %w", err)
	}
	return view, nil
}

// UpdateBot modifies editable fields on a bot; omitting app_secret preserves the stored secret.
func (m *Manager) UpdateBot(ctx context.Context, botID string, patch contract.UpdateBotPatch) (contract.Bot, error) {
	if patch.AgentID != nil {
		if err := m.agents.EnsureActiveAgent(ctx, *patch.AgentID); err != nil {
			return contract.Bot{}, fmt.Errorf("validate target agent: %w", err)
		}
	}
	var view contract.Bot
	err := m.tx.InTx(ctx, func(txCtx context.Context) error {
		rec, err := m.repo.GetBot(txCtx, botID)
		if err != nil {
			return fmt.Errorf("load im bot for update: %w", err)
		}
		plainCreds, err := m.sealer.Open(sealPurpose(rec.ID), rec.CredentialsEnc)
		if err != nil {
			return fmt.Errorf("open existing im bot credentials: %w", err)
		}
		summary, reloadNeeded, err := m.applyBotPatch(&rec, &plainCreds, patch)
		if err != nil {
			return err
		}
		rec.UpdatedAt = m.clock.Now()
		if err := m.repo.UpdateBot(txCtx, &rec); err != nil {
			return fmt.Errorf("persist updated im bot: %w", err)
		}
		view = m.buildBotView(&rec, summary)
		m.tx.AfterCommit(txCtx, func(postCtx context.Context) {
			if rec.Enabled && reloadNeeded {
				m.reloadRuntimeBot(postCtx, &rec, plainCreds)
			}
			m.publisher.PublishBotUpdated(postCtx, &view)
		})
		return nil
	})
	if err != nil {
		return contract.Bot{}, fmt.Errorf("update im bot: %w", err)
	}
	return view, nil
}

// DeleteBot removes a bot and its cascaded routing state, stopping any running connection post-commit.
func (m *Manager) DeleteBot(ctx context.Context, botID string) error {
	err := m.tx.InTx(ctx, func(txCtx context.Context) error {
		if delErr := m.repo.DeleteBot(txCtx, botID); delErr != nil {
			return fmt.Errorf("remove im bot row: %w", delErr)
		}
		m.tx.AfterCommit(txCtx, func(postCtx context.Context) {
			m.clearStatus(botID)
			if stopErr := m.runtime.StopBot(postCtx, botID); stopErr != nil {
				m.logger.WarnContext(postCtx, "stop deleted im bot", "bot_id", botID, "error", stopErr)
			}
			m.publisher.PublishBotDeleted(postCtx, botID)
		})
		return nil
	})
	if err != nil {
		return fmt.Errorf("delete im bot: %w", err)
	}
	return nil
}

// SetBotEnabled enables or disables a bot and starts or stops its runtime connection post-commit.
func (m *Manager) SetBotEnabled(ctx context.Context, botID string, enabled bool) (contract.Bot, error) {
	var view contract.Bot
	if enabled {
		rec, err := m.GetBotRecord(ctx, botID)
		if err != nil {
			return contract.Bot{}, err
		}
		if err := m.agents.EnsureActiveAgent(ctx, rec.AgentID); err != nil {
			return contract.Bot{}, fmt.Errorf("validate target agent: %w", err)
		}
	}
	err := m.tx.InTx(ctx, func(txCtx context.Context) error {
		rec, err := m.repo.GetBot(txCtx, botID)
		if err != nil {
			return fmt.Errorf("load im bot for toggle: %w", err)
		}
		now := m.clock.Now()
		if err := m.repo.SetBotEnabled(txCtx, botID, enabled, now); err != nil {
			return fmt.Errorf("update im bot enabled flag: %w", err)
		}
		rec.Enabled = enabled
		rec.UpdatedAt = now
		var plainCreds []byte
		if enabled {
			plainCreds, err = m.sealer.Open(sealPurpose(rec.ID), rec.CredentialsEnc)
			if err != nil {
				return fmt.Errorf("open im bot credentials for start: %w", err)
			}
		}
		view = m.toBotView(&rec)
		m.tx.AfterCommit(txCtx, func(postCtx context.Context) {
			if enabled {
				m.startRuntimeBot(postCtx, &rec, plainCreds)
			} else if stopErr := m.runtime.StopBot(postCtx, rec.ID); stopErr != nil {
				m.logger.WarnContext(postCtx, "stop disabled im bot", "bot_id", rec.ID, "error", stopErr)
			}
			m.publisher.PublishBotUpdated(postCtx, &view)
		})
		return nil
	})
	if err != nil {
		return contract.Bot{}, fmt.Errorf("set im bot enabled: %w", err)
	}
	return view, nil
}

// TestBot probes platform credentials outside any SQLite transaction.
func (m *Manager) TestBot(ctx context.Context, in contract.TestBotInput) (contract.ProbeResult, error) {
	platform := in.Platform
	var existingPlain []byte
	var appKey string
	var botExternalID string

	if strings.TrimSpace(in.BotID) != "" {
		rec, err := m.GetBotRecord(ctx, in.BotID)
		if err != nil {
			return contract.ProbeResult{}, err
		}
		if platform == "" {
			platform = rec.Platform
		}
		existingPlain, err = m.sealer.Open(sealPurpose(rec.ID), rec.CredentialsEnc)
		if err != nil {
			return contract.ProbeResult{}, fmt.Errorf("open im bot credentials for test: %w", err)
		}
		appKey = rec.AppKey
		botExternalID = rec.BotExternalID
	}
	if _, ok := m.runtime.Capabilities(platform); !ok {
		return contract.ProbeResult{}, fmt.Errorf("%w: unsupported platform %q", contract.ErrInvalidBotConfig, platform)
	}
	plainCreds := existingPlain
	if in.Credentials != nil {
		var err error
		plainCreds, appKey, _, err = normalizeCredentials(platform, *in.Credentials, existingPlain)
		if err != nil {
			return contract.ProbeResult{}, err
		}
	}
	if len(plainCreds) == 0 {
		return contract.ProbeResult{}, fmt.Errorf("%w: credentials or bot_id required", contract.ErrInvalidBotConfig)
	}
	res, err := m.runtime.TestBot(ctx, &RuntimeBotConfig{
		BotID:           in.BotID,
		Platform:        platform,
		AppKey:          appKey,
		BotExternalID:   botExternalID,
		CredentialsJSON: plainCreds,
	})
	if err != nil {
		return contract.ProbeResult{}, fmt.Errorf("test im bot: %w", err)
	}
	return res, nil
}

// ListBindings lists session bindings belonging to a bot.
func (m *Manager) ListBindings(ctx context.Context, botID string, includeArchived bool) ([]contract.Binding, error) {
	var botRec Record
	var rows []BindingRecord
	err := m.tx.InReadTx(ctx, func(readCtx context.Context) error {
		var err error
		botRec, err = m.repo.GetBot(readCtx, botID)
		if err != nil {
			return fmt.Errorf("load im bot for bindings: %w", err)
		}
		rows, err = m.repo.ListBindings(readCtx, botID, includeArchived)
		if err != nil {
			return fmt.Errorf("query im bindings: %w", err)
		}
		return nil
	})
	if err != nil {
		return nil, fmt.Errorf("list im bindings: %w", err)
	}
	out := make([]contract.Binding, 0, len(rows))
	for i := range rows {
		out = append(out, bindingView(&rows[i], botRec.AgentID))
	}
	return out, nil
}

// ResetBinding archives a binding so the next inbound message on that chat opens a fresh session.
func (m *Manager) ResetBinding(ctx context.Context, botID, bindingID string) error {
	var updated contract.Binding
	var sessionID string
	err := m.tx.InTx(ctx, func(txCtx context.Context) error {
		botRec, err := m.repo.GetBot(txCtx, botID)
		if err != nil {
			return fmt.Errorf("load im bot for reset: %w", err)
		}
		bindingRec, err := m.repo.GetBinding(txCtx, bindingID)
		if err != nil {
			return fmt.Errorf("load im binding for reset: %w", err)
		}
		if bindingRec.BotID != botID {
			return contract.ErrBindingNotFound
		}
		now := m.clock.Now()
		changed, err := m.repo.ArchiveBinding(txCtx, bindingID, now)
		if err != nil {
			return fmt.Errorf("archive im binding: %w", err)
		}
		if changed {
			bindingRec.ArchivedAt = &now
			bindingRec.UpdatedAt = now
		}
		updated = bindingView(&bindingRec, botRec.AgentID)
		sessionID = bindingRec.SessionID
		m.tx.AfterCommit(txCtx, func(postCtx context.Context) {
			m.notifyBindingReset(sessionID)
			m.publisher.PublishBindingUpdated(postCtx, &updated)
		})
		return nil
	})
	if err != nil {
		return fmt.Errorf("reset im binding: %w", err)
	}
	return nil
}

// StartEnabledBots loads all enabled bots at daemon startup and registers them with infra/im.
func (m *Manager) StartEnabledBots(ctx context.Context) error {
	var bots []Record
	err := m.tx.InReadTx(ctx, func(readCtx context.Context) error {
		var err error
		bots, err = m.repo.ListEnabledBots(readCtx)
		if err != nil {
			return fmt.Errorf("query enabled im bots: %w", err)
		}
		return nil
	})
	if err != nil {
		return fmt.Errorf("list enabled im bots: %w", err)
	}
	for i := range bots {
		rec := &bots[i]
		plain, err := m.sealer.Open(sealPurpose(rec.ID), rec.CredentialsEnc)
		if err != nil {
			m.logger.ErrorContext(ctx, "decrypt enabled im bot credentials", "bot_id", rec.ID, "error", err)
			m.recordStatus(&RuntimeStatusSnapshot{
				BotID:     rec.ID,
				Status:    contract.StatusFailed,
				LastError: "failed to decrypt bot credentials",
				UpdatedAt: m.clock.Now(),
			})
			continue
		}
		m.startRuntimeBot(ctx, rec, plain)
	}
	return nil
}

// OnBotStatus receives runtime status transitions from infra/im, persists discovered bot_external_id, and publishes updates.
func (m *Manager) OnBotStatus(ctx context.Context, st *RuntimeStatusSnapshot) {
	m.recordStatus(st)
	if st.BotExternalID != "" {
		err := m.tx.InTx(ctx, func(txCtx context.Context) error {
			rec, getErr := m.repo.GetBot(txCtx, st.BotID)
			if getErr != nil {
				return fmt.Errorf("load bot for external id update: %w", getErr)
			}
			if rec.BotExternalID == st.BotExternalID {
				return nil
			}
			if updErr := m.repo.UpdateBotExternalID(txCtx, st.BotID, st.BotExternalID, m.clock.Now()); updErr != nil {
				return fmt.Errorf("update bot external id: %w", updErr)
			}
			return nil
		})
		if err != nil {
			m.logger.WarnContext(ctx, "persist discovered bot_external_id", "bot_id", st.BotID, "error", err)
		}
	}
	m.publisher.PublishBotStatusUpdated(ctx, st)
}

func (m *Manager) applyBotPatch(
	rec *Record,
	plainCreds *[]byte,
	patch contract.UpdateBotPatch,
) (contract.CredentialsSummary, bool, error) {
	if patch.Name != nil {
		trimmed := strings.TrimSpace(*patch.Name)
		if trimmed == "" || len([]rune(trimmed)) > 120 {
			return contract.CredentialsSummary{}, false, fmt.Errorf("%w: invalid bot name", contract.ErrInvalidBotConfig)
		}
		rec.Name = trimmed
	}
	if patch.AgentID != nil {
		rec.AgentID = *patch.AgentID
	}
	if patch.DefaultCwd != nil {
		cwd, err := normalizeDefaultCwd(*patch.DefaultCwd)
		if err != nil {
			return contract.CredentialsSummary{}, false, err
		}
		rec.DefaultCwd = cwd
	}
	if patch.GroupTriggerMode != nil {
		mode, err := normalizeTriggerMode(*patch.GroupTriggerMode)
		if err != nil {
			return contract.CredentialsSummary{}, false, err
		}
		rec.GroupTriggerMode = mode
	}
	reloadNeeded := false
	summary := summarizeCredentials(rec.Platform, *plainCreds)
	if patch.Credentials != nil {
		updatedPlain, appKey, updatedSummary, err := normalizeCredentials(rec.Platform, *patch.Credentials, *plainCreds)
		if err != nil {
			return contract.CredentialsSummary{}, false, err
		}
		sealed, err := m.sealer.Seal(sealPurpose(rec.ID), updatedPlain)
		if err != nil {
			return contract.CredentialsSummary{}, false, fmt.Errorf("seal updated im bot credentials: %w", err)
		}
		if appKey != rec.AppKey {
			rec.BotExternalID = ""
		}
		rec.AppKey = appKey
		rec.CredentialsEnc = sealed
		*plainCreds = updatedPlain
		summary = updatedSummary
		reloadNeeded = true
	}
	return summary, reloadNeeded, nil
}

func (m *Manager) startRuntimeBot(ctx context.Context, rec *Record, plainCreds []byte) {
	if err := m.runtime.StartBot(ctx, &RuntimeBotConfig{
		BotID:           rec.ID,
		Platform:        rec.Platform,
		AppKey:          rec.AppKey,
		BotExternalID:   rec.BotExternalID,
		CredentialsJSON: plainCreds,
	}); err != nil {
		m.logger.WarnContext(ctx, "start im bot runtime", "bot_id", rec.ID, "error", err)
	}
}

func (m *Manager) reloadRuntimeBot(ctx context.Context, rec *Record, plainCreds []byte) {
	if err := m.runtime.ReloadBot(ctx, &RuntimeBotConfig{
		BotID:           rec.ID,
		Platform:        rec.Platform,
		AppKey:          rec.AppKey,
		BotExternalID:   rec.BotExternalID,
		CredentialsJSON: plainCreds,
	}); err != nil {
		m.logger.WarnContext(ctx, "reload im bot runtime", "bot_id", rec.ID, "error", err)
	}
}

func (m *Manager) toBotView(rec *Record) contract.Bot {
	var summary contract.CredentialsSummary
	if plain, err := m.sealer.Open(sealPurpose(rec.ID), rec.CredentialsEnc); err == nil {
		summary = summarizeCredentials(rec.Platform, plain)
	}
	return m.buildBotView(rec, summary)
}

func (m *Manager) buildBotView(rec *Record, summary contract.CredentialsSummary) contract.Bot {
	st := m.statusFor(rec.ID)
	status := st.Status
	if status == "" {
		status = contract.StatusStopped
	}
	return contract.Bot{
		ID:                 rec.ID,
		Name:               rec.Name,
		Platform:           rec.Platform,
		AppKey:             rec.AppKey,
		BotExternalID:      rec.BotExternalID,
		AgentID:            rec.AgentID,
		DefaultCwd:         rec.DefaultCwd,
		GroupTriggerMode:   rec.GroupTriggerMode,
		Enabled:            rec.Enabled,
		RuntimeStatus:      status,
		LastError:          st.LastError,
		ConnectedAt:        st.ConnectedAt,
		CredentialsSummary: summary,
		CreatedAt:          rec.CreatedAt,
		UpdatedAt:          rec.UpdatedAt,
	}
}

func (m *Manager) recordStatus(st *RuntimeStatusSnapshot) {
	m.statusMu.Lock()
	defer m.statusMu.Unlock()
	m.statuses[st.BotID] = *st
}

func (m *Manager) clearStatus(botID string) {
	m.statusMu.Lock()
	defer m.statusMu.Unlock()
	delete(m.statuses, botID)
}

func (m *Manager) statusFor(botID string) RuntimeStatusSnapshot {
	m.statusMu.RLock()
	defer m.statusMu.RUnlock()
	return m.statuses[botID]
}

func (m *Manager) notifyBindingReset(sessionID string) {
	m.resetHookMu.RLock()
	fn := m.resetHook
	m.resetHookMu.RUnlock()
	if fn != nil {
		fn(sessionID)
	}
}

func normalizeTriggerMode(mode contract.GroupTriggerMode) (contract.GroupTriggerMode, error) {
	if mode == "" {
		return contract.GroupTriggerMentionOnly, nil
	}
	switch mode {
	case contract.GroupTriggerMentionOnly, contract.GroupTriggerAll:
		return mode, nil
	default:
		return "", fmt.Errorf("%w: invalid group_trigger_mode %q", contract.ErrInvalidBotConfig, mode)
	}
}

func normalizeDefaultCwd(cwd string) (string, error) {
	trimmed := strings.TrimSpace(cwd)
	if trimmed == "" {
		return "", nil
	}
	if !filepath.IsAbs(trimmed) {
		return "", fmt.Errorf("%w: default_cwd must be an absolute path", contract.ErrInvalidBotConfig)
	}
	return filepath.Clean(trimmed), nil
}

func bindingView(rec *BindingRecord, agentID string) contract.Binding {
	threadID := ""
	if prefix := rec.ChatID + ":"; strings.HasPrefix(rec.BindingKey, prefix) {
		threadID = strings.TrimPrefix(rec.BindingKey, prefix)
	}
	return contract.Binding{
		ID:             rec.ID,
		BotID:          rec.BotID,
		BindingKey:     rec.BindingKey,
		ChatType:       rec.ChatType,
		ChatID:         rec.ChatID,
		ThreadID:       threadID,
		AgentID:        agentID,
		AgentSessionID: rec.SessionID,
		DeliveredSeq:   rec.DeliveredSeq,
		ArchivedAt:     rec.ArchivedAt,
		CreatedAt:      rec.CreatedAt,
		UpdatedAt:      rec.UpdatedAt,
	}
}
