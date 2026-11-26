package imimpl

import (
	"cmp"
	"context"
	"fmt"
	"log/slog"
	"slices"
	"sync"
	"time"

	"github.com/goforj/wire"

	"github.com/chovy-ai/batonai/daemon/internal/infra/im"
	"github.com/chovy-ai/batonai/daemon/internal/infra/store"
	"github.com/chovy-ai/batonai/daemon/internal/shared/clock"
	"github.com/chovy-ai/batonai/daemon/internal/shared/lifecycle"
	"github.com/chovy-ai/batonai/daemon/internal/shared/safego"
)

const closeWaitTimeout = 5 * time.Second

// ProviderSet binds the IM transport manager to the im.Runtime contract.
var ProviderSet = wire.NewSet(New, wire.Bind(new(im.Runtime), new(*Manager)))

type desiredBot struct {
	cfg  im.BotConfig
	sink im.BotSink
}

type botEntry struct {
	opMu sync.Mutex

	mu          sync.RWMutex
	desired     *desiredBot
	conn        BotConnection
	cancel      context.CancelFunc
	done        chan struct{}
	status      im.BotStatus
	connectedAt *time.Time
}

type regEntry struct {
	cancel context.CancelFunc
	done   chan struct{}
}

// Manager supervises IM bot connections and QR registration pollers across daemon lifecycle phases.
type Manager struct {
	adapters Adapters
	clock    clock.Clock
	logger   *slog.Logger

	mu        sync.Mutex
	bots      map[string]*botEntry
	regs      map[string]*regEntry
	running   bool
	stopped   bool
	runCtx    context.Context
	runCancel context.CancelFunc
}

var (
	_ im.Runtime        = (*Manager)(nil)
	_ lifecycle.Runner  = (*Manager)(nil)
	_ lifecycle.Stopper = (*Manager)(nil)
)

// New constructs a Manager without initiating any network connections.
func New(adapters Adapters, clk clock.Clock, logger *slog.Logger) *Manager {
	if clk == nil {
		clk = clock.System{}
	}
	if logger == nil {
		logger = slog.New(slog.DiscardHandler)
	}
	copied := make(Adapters, len(adapters))
	for k, v := range adapters {
		if v != nil {
			copied[k] = v
		}
	}
	return &Manager{
		adapters: copied,
		clock:    clk,
		logger:   logger.With("module", "infra/im"),
		bots:     make(map[string]*botEntry),
		regs:     make(map[string]*regEntry),
	}
}

// Running activates all desired bot connections and waits until the daemon shuts down.
func (m *Manager) Running(ctx context.Context) error {
	m.mu.Lock()
	if m.stopped {
		m.mu.Unlock()
		return nil
	}
	runCtx, runCancel := context.WithCancel(ctx)
	m.runCtx, m.runCancel = runCtx, runCancel
	m.running = true
	entries := make([]*botEntry, 0, len(m.bots))
	for _, entry := range m.bots {
		entries = append(entries, entry)
	}
	m.mu.Unlock()

	for _, entry := range entries {
		entry.opMu.Lock()
		if err := m.launchEntryLocked(runCtx, entry); err != nil {
			m.logger.Warn("start desired im bot failed", "error", err)
		}
		entry.opMu.Unlock()
	}

	<-runCtx.Done()
	return nil
}

// Stopping cancels all bot connections and registration sessions and waits within ctx.
func (m *Manager) Stopping(ctx context.Context, _ error) error {
	m.mu.Lock()
	m.stopped = true
	m.running = false
	if m.runCancel != nil {
		m.runCancel()
	}
	entries := make([]*botEntry, 0, len(m.bots))
	for _, entry := range m.bots {
		entries = append(entries, entry)
	}
	regs := make([]*regEntry, 0, len(m.regs))
	for id, reg := range m.regs {
		reg.cancel()
		regs = append(regs, reg)
		delete(m.regs, id)
	}
	m.bots = make(map[string]*botEntry)
	m.mu.Unlock()

	for _, entry := range entries {
		entry.opMu.Lock()
		m.stopEntryLocked(ctx, entry)
		entry.mu.Lock()
		entry.desired = nil
		entry.mu.Unlock()
		entry.opMu.Unlock()
	}
	for _, reg := range regs {
		select {
		case <-reg.done:
		case <-ctx.Done():
			return fmt.Errorf("drain im registrations: %w", ctx.Err())
		}
	}
	return nil
}

// Platforms returns metadata for all registered IM adapters sorted by platform name.
func (m *Manager) Platforms() []im.PlatformInfo {
	out := make([]im.PlatformInfo, 0, len(m.adapters))
	for _, adapter := range m.adapters {
		out = append(out, adapter.Info())
	}
	slices.SortFunc(out, func(a, b im.PlatformInfo) int {
		return cmp.Compare(a.Platform, b.Platform)
	})
	return out
}

// Capabilities returns the declared feature set for a platform.
func (m *Manager) Capabilities(platform im.Platform) (im.Capabilities, bool) {
	adapter, ok := m.adapters[platform]
	if !ok {
		return im.Capabilities{}, false
	}
	return adapter.Info().Capabilities, true
}

// BeginRegistration starts a platform QR device-flow registration and manages its background poller.
func (m *Manager) BeginRegistration(ctx context.Context, req im.BeginRegistrationRequest, sink im.RegistrationSink) (im.RegistrationTicket, error) {
	if store.InWriteTx(ctx) {
		return im.RegistrationTicket{}, store.ErrInWriteTx
	}
	adapter, ok := m.adapters[req.Platform]
	if !ok {
		return im.RegistrationTicket{}, im.ErrPlatformUnsupported
	}
	if !adapter.Info().Capabilities.SupportsQRRegister {
		return im.RegistrationTicket{}, im.ErrPlatformUnsupported
	}
	session, err := adapter.BeginRegistration(ctx, req)
	if err != nil {
		return im.RegistrationTicket{}, fmt.Errorf("begin %s registration: %w", req.Platform, err)
	}
	ticket := session.Ticket()
	regID := ticket.RegistrationID
	if regID == "" {
		regID = req.RegistrationID
		ticket.RegistrationID = regID
	}

	m.mu.Lock()
	if m.stopped {
		m.mu.Unlock()
		return im.RegistrationTicket{}, im.ErrConnectionFailed
	}
	pollCtx, cancel := context.WithCancel(context.WithoutCancel(ctx))
	entry := &regEntry{cancel: cancel, done: make(chan struct{})}
	if prev, exists := m.regs[regID]; exists {
		prev.cancel()
	}
	m.regs[regID] = entry
	m.mu.Unlock()

	safego.Go(func() {
		defer func() {
			m.finishRegistration(regID, entry)
			cancel()
			close(entry.done)
		}()
		session.Poll(pollCtx, sink)
	}, func(recovered any) {
		panicErr := safego.Recovered(recovered)
		m.logger.Error("im registration poller panicked", "registration_id", regID, "error", panicErr)
		if sink != nil {
			sink.OnFailed(pollCtx, "internal_error", panicErr)
		}
	})
	return ticket, nil
}

// CancelRegistration stops an in-progress QR registration poller.
func (m *Manager) CancelRegistration(registrationID string) {
	m.mu.Lock()
	entry, ok := m.regs[registrationID]
	if ok {
		delete(m.regs, registrationID)
	}
	m.mu.Unlock()
	if ok {
		entry.cancel()
	}
}

// StartBot registers a bot's desired state and launches it immediately if Manager is already Running.
func (m *Manager) StartBot(ctx context.Context, cfg im.BotConfig, sink im.BotSink) error {
	if store.InWriteTx(ctx) {
		return store.ErrInWriteTx
	}
	if _, ok := m.adapters[cfg.Platform]; !ok {
		return im.ErrPlatformUnsupported
	}
	entry, running := m.getOrCreateEntry(cfg.BotID)
	entry.opMu.Lock()
	defer entry.opMu.Unlock()

	if entry.currentConn() != nil {
		m.stopEntryLocked(ctx, entry)
	}
	entry.setDesired(&desiredBot{cfg: cloneConfig(cfg), sink: sink})
	if !running {
		entry.updateStatus(&im.BotStatus{
			BotID:         cfg.BotID,
			Status:        im.StatusConnecting,
			BotExternalID: cfg.BotExternalID,
			UpdatedAt:     m.clock.Now(),
		})
		return nil
	}
	return m.launchEntryWithRunCtxLocked(entry)
}

// ReloadBot stops the existing bot connection cleanly before launching the updated configuration.
func (m *Manager) ReloadBot(ctx context.Context, cfg im.BotConfig, sink im.BotSink) error {
	return m.StartBot(ctx, cfg, sink)
}

// StopBot shuts down a bot connection and removes its desired state.
func (m *Manager) StopBot(ctx context.Context, botID string) error {
	if store.InWriteTx(ctx) {
		return store.ErrInWriteTx
	}
	m.mu.Lock()
	entry, ok := m.bots[botID]
	delete(m.bots, botID)
	m.mu.Unlock()
	if !ok {
		return nil
	}
	entry.opMu.Lock()
	defer entry.opMu.Unlock()
	var sink im.BotSink
	entry.mu.RLock()
	if entry.desired != nil {
		sink = entry.desired.sink
	}
	entry.mu.RUnlock()

	m.stopEntryLocked(ctx, entry)
	entry.setDesired(nil)
	stopped := &im.BotStatus{
		BotID:     botID,
		Status:    im.StatusStopped,
		UpdatedAt: m.clock.Now(),
	}
	entry.updateStatus(stopped)
	if sink != nil {
		sink.OnStatus(ctx, stopped)
	}
	return nil
}

// TestBot validates credentials against the target platform without starting a long-lived connection.
func (m *Manager) TestBot(ctx context.Context, cfg im.BotConfig) (im.ProbeResult, error) {
	if store.InWriteTx(ctx) {
		return im.ProbeResult{}, store.ErrInWriteTx
	}
	adapter, ok := m.adapters[cfg.Platform]
	if !ok {
		return im.ProbeResult{}, im.ErrPlatformUnsupported
	}
	res, err := adapter.TestBot(ctx, cfg)
	if err != nil {
		return im.ProbeResult{}, fmt.Errorf("test %s bot: %w", cfg.Platform, err)
	}
	return res, nil
}

// Status returns the current live transport status for a bot.
func (m *Manager) Status(botID string) im.BotStatus {
	m.mu.Lock()
	entry, ok := m.bots[botID]
	m.mu.Unlock()
	if !ok {
		return im.BotStatus{BotID: botID, Status: im.StatusStopped, UpdatedAt: m.clock.Now()}
	}
	entry.mu.RLock()
	defer entry.mu.RUnlock()
	return entry.status
}

// SendMessage sends a new outbound message through a running bot connection.
func (m *Manager) SendMessage(ctx context.Context, botID string, msg *im.OutboundMessage) (im.MessageReceipt, error) {
	if store.InWriteTx(ctx) {
		return im.MessageReceipt{}, store.ErrInWriteTx
	}
	conn, err := m.connection(botID)
	if err != nil {
		return im.MessageReceipt{}, err
	}
	receipt, err := conn.SendMessage(ctx, msg)
	if err != nil {
		return im.MessageReceipt{}, fmt.Errorf("send im message for bot %s: %w", botID, err)
	}
	return receipt, nil
}

// EditMessage updates an existing outbound message or card in place.
func (m *Manager) EditMessage(ctx context.Context, botID string, edit *im.OutboundEdit) error {
	if store.InWriteTx(ctx) {
		return store.ErrInWriteTx
	}
	conn, err := m.connection(botID)
	if err != nil {
		return err
	}
	if err := conn.EditMessage(ctx, edit); err != nil {
		return fmt.Errorf("edit im message for bot %s: %w", botID, err)
	}
	return nil
}

// AddReaction adds an emoji reaction to a message on the platform.
func (m *Manager) AddReaction(ctx context.Context, botID string, messageRef, emoji string) error {
	if store.InWriteTx(ctx) {
		return store.ErrInWriteTx
	}
	conn, err := m.connection(botID)
	if err != nil {
		return err
	}
	if err := conn.AddReaction(ctx, messageRef, emoji); err != nil {
		return fmt.Errorf("add im reaction for bot %s: %w", botID, err)
	}
	return nil
}

// DownloadMedia downloads an inbound attachment stream through the running bot connection.
func (m *Manager) DownloadMedia(ctx context.Context, botID string, media *im.MediaRef) (im.MediaStream, error) {
	if store.InWriteTx(ctx) {
		return im.MediaStream{}, store.ErrInWriteTx
	}
	conn, err := m.connection(botID)
	if err != nil {
		return im.MediaStream{}, err
	}
	stream, err := conn.DownloadMedia(ctx, media)
	if err != nil {
		return im.MediaStream{}, fmt.Errorf("download im media for bot %s: %w", botID, err)
	}
	return stream, nil
}

// UploadMedia uploads an outbound media stream through the running bot connection.
func (m *Manager) UploadMedia(ctx context.Context, botID string, req im.UploadMediaRequest) (string, error) {
	if store.InWriteTx(ctx) {
		return "", store.ErrInWriteTx
	}
	conn, err := m.connection(botID)
	if err != nil {
		return "", err
	}
	key, err := conn.UploadMedia(ctx, req)
	if err != nil {
		return "", fmt.Errorf("upload im media for bot %s: %w", botID, err)
	}
	return key, nil
}

func (m *Manager) connection(botID string) (BotConnection, error) {
	m.mu.Lock()
	entry, ok := m.bots[botID]
	m.mu.Unlock()
	if !ok {
		return nil, im.ErrBotNotRunning
	}
	conn := entry.currentConn()
	if conn == nil {
		return nil, im.ErrBotNotRunning
	}
	return conn, nil
}

func (m *Manager) getOrCreateEntry(botID string) (*botEntry, bool) {
	m.mu.Lock()
	defer m.mu.Unlock()
	entry, ok := m.bots[botID]
	if !ok {
		entry = &botEntry{
			status: im.BotStatus{BotID: botID, Status: im.StatusStopped, UpdatedAt: m.clock.Now()},
		}
		m.bots[botID] = entry
	}
	return entry, m.running && !m.stopped
}

func (m *Manager) launchEntryWithRunCtxLocked(entry *botEntry) error {
	m.mu.Lock()
	runCtx := m.runCtx
	stopped := m.stopped
	m.mu.Unlock()
	if stopped || runCtx == nil {
		return nil
	}
	return m.launchEntryLocked(runCtx, entry)
}

func (m *Manager) launchEntryLocked(runCtx context.Context, entry *botEntry) error {
	entry.mu.RLock()
	desired := entry.desired
	entry.mu.RUnlock()
	if desired == nil {
		return nil
	}
	adapter, ok := m.adapters[desired.cfg.Platform]
	if !ok {
		return im.ErrPlatformUnsupported
	}
	tracked := &trackedSink{entry: entry, clock: m.clock, next: desired.sink}
	conn, err := adapter.OpenBot(desired.cfg, tracked)
	if err != nil {
		tracked.OnStatus(runCtx, &im.BotStatus{
			BotID:     desired.cfg.BotID,
			Status:    im.StatusFailed,
			LastError: err.Error(),
			UpdatedAt: m.clock.Now(),
		})
		return fmt.Errorf("open %s bot %s: %w", desired.cfg.Platform, desired.cfg.BotID, err)
	}
	botCtx, cancel := context.WithCancel(runCtx)
	done := make(chan struct{})
	entry.mu.Lock()
	entry.conn = conn
	entry.cancel = cancel
	entry.done = done
	entry.mu.Unlock()

	tracked.OnStatus(botCtx, &im.BotStatus{
		BotID:         desired.cfg.BotID,
		Status:        im.StatusConnecting,
		BotExternalID: desired.cfg.BotExternalID,
		UpdatedAt:     m.clock.Now(),
	})

	botID := desired.cfg.BotID
	safego.Go(func() {
		defer close(done)
		if err := conn.Run(botCtx); err != nil && botCtx.Err() == nil {
			m.logger.Warn("im bot transport exited with error", "bot_id", botID, "error", err)
			tracked.OnStatus(runCtx, &im.BotStatus{
				BotID:     botID,
				Status:    im.StatusFailed,
				LastError: err.Error(),
				UpdatedAt: m.clock.Now(),
			})
		}
	}, func(recovered any) {
		panicErr := safego.Recovered(recovered)
		m.logger.Error("im bot transport panicked", "bot_id", botID, "error", panicErr)
		tracked.OnStatus(runCtx, &im.BotStatus{
			BotID:     botID,
			Status:    im.StatusFailed,
			LastError: panicErr.Error(),
			UpdatedAt: m.clock.Now(),
		})
	})
	return nil
}

func (m *Manager) stopEntryLocked(ctx context.Context, entry *botEntry) {
	entry.mu.Lock()
	conn := entry.conn
	cancel := entry.cancel
	done := entry.done
	entry.conn = nil
	entry.cancel = nil
	entry.done = nil
	entry.mu.Unlock()

	if cancel != nil {
		cancel()
	}
	if conn != nil {
		closeCtx, closeCancel := context.WithTimeout(context.WithoutCancel(ctx), closeWaitTimeout)
		if err := conn.Close(closeCtx); err != nil {
			m.logger.Warn("close im bot connection", "error", err)
		}
		closeCancel()
	}
	if done != nil {
		waitCtx, waitCancel := context.WithTimeout(ctx, closeWaitTimeout)
		select {
		case <-done:
		case <-waitCtx.Done():
			m.logger.Warn("timed out waiting for im bot connection stop")
		}
		waitCancel()
	}
}

func (m *Manager) finishRegistration(regID string, entry *regEntry) {
	m.mu.Lock()
	if current, ok := m.regs[regID]; ok && current == entry {
		delete(m.regs, regID)
	}
	m.mu.Unlock()
}

func (e *botEntry) currentConn() BotConnection {
	e.mu.RLock()
	defer e.mu.RUnlock()
	return e.conn
}

func (e *botEntry) setDesired(d *desiredBot) {
	e.mu.Lock()
	e.desired = d
	e.mu.Unlock()
}

func (e *botEntry) updateStatus(status *im.BotStatus) im.BotStatus {
	e.mu.Lock()
	defer e.mu.Unlock()
	updated := *status
	if updated.BotExternalID == "" {
		updated.BotExternalID = e.status.BotExternalID
	}
	if updated.Status == im.StatusConnected {
		if updated.ConnectedAt == nil {
			now := updated.UpdatedAt
			updated.ConnectedAt = &now
		}
		e.connectedAt = updated.ConnectedAt
	} else if updated.Status == im.StatusStopped || updated.Status == im.StatusFailed {
		e.connectedAt = nil
		updated.ConnectedAt = nil
	} else if updated.ConnectedAt == nil {
		updated.ConnectedAt = e.connectedAt
	}
	e.status = updated
	return updated
}

type trackedSink struct {
	entry *botEntry
	clock clock.Clock
	next  im.BotSink
}

func (s *trackedSink) OnStatus(ctx context.Context, status *im.BotStatus) {
	st := *status
	if st.UpdatedAt.IsZero() {
		st.UpdatedAt = s.clock.Now()
	}
	updated := s.entry.updateStatus(&st)
	if s.next != nil {
		s.next.OnStatus(ctx, &updated)
	}
}

func (s *trackedSink) OnInboundMessage(ctx context.Context, msg *im.InboundMessage) error {
	if s.next == nil {
		return nil
	}
	if err := s.next.OnInboundMessage(ctx, msg); err != nil {
		return fmt.Errorf("deliver inbound im message: %w", err)
	}
	return nil
}

func (s *trackedSink) OnInboundAction(ctx context.Context, action *im.InboundAction) (im.ActionAck, error) {
	if s.next == nil {
		return im.ActionAck{}, nil
	}
	ack, err := s.next.OnInboundAction(ctx, action)
	if err != nil {
		return im.ActionAck{}, fmt.Errorf("deliver inbound im action: %w", err)
	}
	return ack, nil
}

func cloneConfig(cfg im.BotConfig) im.BotConfig {
	out := cfg
	if len(cfg.CredentialsJSON) > 0 {
		out.CredentialsJSON = append([]byte(nil), cfg.CredentialsJSON...)
	}
	return out
}
