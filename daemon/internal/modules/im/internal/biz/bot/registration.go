package bot

import (
	"context"
	"fmt"
	"strings"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/modules/im/contract"
)

type regState struct {
	id               string
	platform         contract.Platform
	agentID          string
	name             string
	defaultCwd       string
	groupTriggerMode contract.GroupTriggerMode
	status           contract.RegistrationStatus
	verificationURI  string
	expiresAt        time.Time
	pollIntervalSec  int32
	bot              *contract.Bot
	errorReason      string
}

// BeginBotRegistration initiates an interactive QR onboarding flow (e.g. Feishu PersonalAgent).
func (m *Manager) BeginBotRegistration(ctx context.Context, in *contract.BeginRegistrationInput) (contract.RegistrationView, error) {
	caps, ok := m.runtime.Capabilities(in.Platform)
	if !ok {
		return contract.RegistrationView{}, fmt.Errorf("%w: unsupported platform %q", contract.ErrInvalidBotConfig, in.Platform)
	}
	if !caps.SupportsQRRegister {
		return contract.RegistrationView{}, fmt.Errorf("%w: platform %q does not support qr registration", contract.ErrInvalidBotConfig, in.Platform)
	}
	triggerMode, err := normalizeTriggerMode(in.GroupTriggerMode)
	if err != nil {
		return contract.RegistrationView{}, err
	}
	cwd, err := normalizeDefaultCwd(in.DefaultCwd)
	if err != nil {
		return contract.RegistrationView{}, err
	}
	if err := m.agents.EnsureActiveAgent(ctx, in.AgentID); err != nil {
		return contract.RegistrationView{}, fmt.Errorf("validate target agent: %w", err)
	}
	if err := m.ensureNoActiveRegistration(in.AgentID, in.Platform); err != nil {
		return contract.RegistrationView{}, err
	}
	if err := m.ensureNoEnabledBotForAgent(ctx, in.AgentID, in.Platform); err != nil {
		return contract.RegistrationView{}, err
	}

	regUUID, err := m.ids.New()
	if err != nil {
		return contract.RegistrationView{}, fmt.Errorf("generate im registration id: %w", err)
	}
	regID := regUUID.String()
	state := &regState{
		id:               regID,
		platform:         in.Platform,
		agentID:          in.AgentID,
		name:             strings.TrimSpace(in.Name),
		defaultCwd:       cwd,
		groupTriggerMode: triggerMode,
		status:           contract.RegistrationPending,
	}
	m.regMu.Lock()
	m.regs[regID] = state
	m.regMu.Unlock()

	ticket, err := m.runtime.BeginRegistration(
		ctx,
		RegistrationBeginRequest{
			RegistrationID: regID,
			Platform:       in.Platform,
			Region:         strings.TrimSpace(in.Region),
			BotName:        state.name,
		},
		func(doneCtx context.Context, res *RegistrationResult) {
			m.completeRegistration(doneCtx, regID, res)
		},
		func(failCtx context.Context, reason string, cause error) {
			m.failRegistration(failCtx, regID, reason, cause)
		},
	)
	if err != nil {
		m.regMu.Lock()
		delete(m.regs, regID)
		m.regMu.Unlock()
		return contract.RegistrationView{}, fmt.Errorf("begin im bot registration: %w", err)
	}

	m.regMu.Lock()
	state.verificationURI = ticket.VerificationURI
	state.expiresAt = ticket.ExpiresAt
	state.pollIntervalSec = ticket.PollIntervalSeconds
	view := state.view()
	m.regMu.Unlock()
	return view, nil
}

// GetBotRegistration returns the current state of an in-flight or recently finished QR registration.
func (m *Manager) GetBotRegistration(_ context.Context, registrationID string) (contract.RegistrationView, error) {
	m.regMu.Lock()
	defer m.regMu.Unlock()
	state, ok := m.regs[registrationID]
	if !ok {
		return contract.RegistrationView{}, contract.ErrRegistrationNotFound
	}
	return state.view(), nil
}

// CancelBotRegistration cancels an active QR registration session.
func (m *Manager) CancelBotRegistration(_ context.Context, registrationID string) error {
	m.regMu.Lock()
	state, ok := m.regs[registrationID]
	if !ok {
		m.regMu.Unlock()
		return contract.ErrRegistrationNotFound
	}
	if state.status == contract.RegistrationPending {
		state.status = contract.RegistrationCancelled
		state.errorReason = "cancelled"
	}
	m.regMu.Unlock()

	m.runtime.CancelRegistration(registrationID)
	return nil
}

func (m *Manager) completeRegistration(ctx context.Context, registrationID string, res *RegistrationResult) {
	m.regMu.Lock()
	state, ok := m.regs[registrationID]
	if !ok || state.status != contract.RegistrationPending {
		m.regMu.Unlock()
		return
	}
	snapshot := *state
	m.regMu.Unlock()

	botName := snapshot.name
	if botName == "" {
		botName = strings.TrimSpace(res.BotDisplayName)
	}
	if botName == "" {
		botName = string(snapshot.platform) + " Bot"
	}
	botUUID, err := m.ids.New()
	if err != nil {
		m.failRegistration(ctx, registrationID, "failed", fmt.Errorf("generate registered bot id: %w", err))
		return
	}
	botID := botUUID.String()
	sealed, err := m.sealer.Seal(sealPurpose(botID), res.CredentialsJSON)
	if err != nil {
		m.failRegistration(ctx, registrationID, "failed", fmt.Errorf("seal registered bot credentials: %w", err))
		return
	}
	summary := summarizeCredentials(snapshot.platform, res.CredentialsJSON)
	now := m.clock.Now()
	rec := Record{
		ID:               botID,
		AgentID:          snapshot.agentID,
		Platform:         snapshot.platform,
		Name:             botName,
		Enabled:          true,
		AppKey:           res.AppKey,
		BotExternalID:    res.BotExternalID,
		CredentialsEnc:   sealed,
		DefaultCwd:       snapshot.defaultCwd,
		GroupTriggerMode: snapshot.groupTriggerMode,
		CreatedAt:        now,
		UpdatedAt:        now,
	}
	var createdView contract.Bot
	err = m.tx.InTx(ctx, func(txCtx context.Context) error {
		if createErr := m.repo.CreateBot(txCtx, &rec); createErr != nil {
			return fmt.Errorf("persist registered im bot: %w", createErr)
		}
		createdView = m.buildBotView(&rec, summary)
		m.tx.AfterCommit(txCtx, func(postCtx context.Context) {
			m.startRuntimeBot(postCtx, &rec, res.CredentialsJSON)
			m.publisher.PublishBotUpdated(postCtx, &createdView)
		})
		return nil
	})
	if err != nil {
		m.failRegistration(ctx, registrationID, "failed", err)
		return
	}

	m.regMu.Lock()
	if cur, exists := m.regs[registrationID]; exists && cur.status == contract.RegistrationPending {
		cur.status = contract.RegistrationCompleted
		botCopy := createdView
		cur.bot = &botCopy
	}
	m.regMu.Unlock()
}

func (m *Manager) failRegistration(ctx context.Context, registrationID, reason string, cause error) {
	m.regMu.Lock()
	state, ok := m.regs[registrationID]
	if ok && state.status == contract.RegistrationPending {
		switch reason {
		case "expired":
			state.status = contract.RegistrationExpired
		case "denied":
			state.status = contract.RegistrationDenied
		case "cancelled":
			state.status = contract.RegistrationCancelled
		default:
			state.status = contract.RegistrationFailed
		}
		if cause != nil {
			state.errorReason = cause.Error()
		} else {
			state.errorReason = reason
		}
	}
	m.regMu.Unlock()
	if cause != nil && reason != "cancelled" {
		m.logger.WarnContext(ctx, "im bot registration ended without completion", "registration_id", registrationID, "reason", reason, "error", cause)
	}
}

func (m *Manager) ensureNoActiveRegistration(agentID string, platform contract.Platform) error {
	m.regMu.Lock()
	defer m.regMu.Unlock()
	now := m.clock.Now()
	for _, st := range m.regs {
		if st.status == contract.RegistrationPending && !st.expiresAt.IsZero() && !now.Before(st.expiresAt) {
			st.status = contract.RegistrationExpired
			st.errorReason = "expired"
		}
		if st.status == contract.RegistrationPending && st.agentID == agentID && st.platform == platform {
			return contract.ErrRegistrationInProgress
		}
	}
	return nil
}

func (m *Manager) ensureNoEnabledBotForAgent(ctx context.Context, agentID string, platform contract.Platform) error {
	var bots []Record
	err := m.tx.InReadTx(ctx, func(readCtx context.Context) error {
		var readErr error
		bots, readErr = m.repo.ListBots(readCtx, &agentID)
		if readErr != nil {
			return fmt.Errorf("list agent bots: %w", readErr)
		}
		return nil
	})
	if err != nil {
		return fmt.Errorf("check existing agent bots: %w", err)
	}
	for i := range bots {
		if bots[i].Platform == platform && bots[i].Enabled {
			return contract.ErrBotAgentConflict
		}
	}
	return nil
}

func (s *regState) view() contract.RegistrationView {
	var botCopy *contract.Bot
	if s.bot != nil {
		c := *s.bot
		botCopy = &c
	}
	return contract.RegistrationView{
		RegistrationID:      s.id,
		Platform:            s.platform,
		AgentID:             s.agentID,
		Status:              s.status,
		VerificationURI:     s.verificationURI,
		ExpiresAt:           s.expiresAt,
		PollIntervalSeconds: s.pollIntervalSec,
		Bot:                 botCopy,
		ErrorReason:         s.errorReason,
	}
}
