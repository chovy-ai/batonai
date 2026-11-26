//go:build dev

// Package scripted provides an in-memory dev-only IM adapter for offline testing and batonlab.
package scripted

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"sync"
	"sync/atomic"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/infra/im"
	"github.com/chovy-ai/batonai/daemon/internal/infra/im/imimpl"
	"github.com/chovy-ai/batonai/daemon/internal/shared/clock"
)

type credentials struct {
	AppID     string `json:"app_id"`
	AppSecret string `json:"app_secret"`
	Region    string `json:"region"`
}

// RecordedSend captures an outbound message sent through the scripted adapter.
type RecordedSend struct {
	BotID      string
	MessageRef string
	Message    im.OutboundMessage
}

// RecordedEdit captures an outbound edit applied through the scripted adapter.
type RecordedEdit struct {
	BotID string
	Edit  im.OutboundEdit
}

// RecordedReaction captures a reaction added through the scripted adapter.
type RecordedReaction struct {
	BotID      string
	MessageRef string
	Emoji      string
}

// Adapter is an in-memory IM adapter for dev builds and integration tests.
type Adapter struct {
	clock clock.Clock

	mu        sync.Mutex
	sinks     map[string]im.BotSink
	sends     []RecordedSend
	edits     []RecordedEdit
	reactions []RecordedReaction
	media     map[string][]byte
	uploads   map[string][]byte
	regEvents map[string]chan regOutcome
	msgSeq    atomic.Int64
	sendErr   error
	editErr   error
}

type regOutcome struct {
	res    im.RegistrationResult
	reason string
	err    error
}

var _ imimpl.Adapter = (*Adapter)(nil)

// New constructs a scripted IM adapter.
func New(clk clock.Clock) *Adapter {
	if clk == nil {
		clk = clock.System{}
	}
	return &Adapter{
		clock:     clk,
		sinks:     make(map[string]im.BotSink),
		media:     make(map[string][]byte),
		uploads:   make(map[string][]byte),
		regEvents: make(map[string]chan regOutcome),
	}
}

// Info describes the scripted platform capabilities.
func (a *Adapter) Info() im.PlatformInfo {
	return im.PlatformInfo{
		Platform:    im.PlatformScripted,
		DisplayName: "Scripted IM (Dev)",
		Capabilities: im.Capabilities{
			SupportsQRRegister:  true,
			SupportsThread:      true,
			SupportsEdit:        true,
			SupportsInteractive: true,
			SupportsReaction:    true,
			MaxMessageChars:     4000,
			EditMinIntervalMS:   20,
		},
	}
}

// TestBot validates scripted credentials JSON.
func (a *Adapter) TestBot(_ context.Context, cfg im.BotConfig) (im.ProbeResult, error) {
	creds, err := parseCredentials(cfg.CredentialsJSON)
	if err != nil {
		return im.ProbeResult{}, err
	}
	return im.ProbeResult{
		BotExternalID:  "scripted_bot_" + creds.AppID,
		BotDisplayName: "Scripted Bot (" + creds.AppID + ")",
		AppKey:         creds.AppID,
	}, nil
}

// OpenBot creates a scripted bot connection.
func (a *Adapter) OpenBot(cfg im.BotConfig, sink im.BotSink) (imimpl.BotConnection, error) {
	creds, err := parseCredentials(cfg.CredentialsJSON)
	if err != nil {
		return nil, err
	}
	botExtID := cfg.BotExternalID
	if botExtID == "" {
		botExtID = "scripted_bot_" + creds.AppID
	}
	return &botConn{
		adapter:  a,
		botID:    cfg.BotID,
		botExtID: botExtID,
		sink:     sink,
		closed:   make(chan struct{}),
	}, nil
}

// BeginRegistration opens a scripted QR registration session whose completion is driven by callers.
func (a *Adapter) BeginRegistration(_ context.Context, req im.BeginRegistrationRequest) (imimpl.RegistrationSession, error) {
	ch := make(chan regOutcome, 1)
	a.mu.Lock()
	a.regEvents[req.RegistrationID] = ch
	a.mu.Unlock()
	region := req.Region
	if region == "" {
		region = "feishu"
	}
	ticket := im.RegistrationTicket{
		RegistrationID:      req.RegistrationID,
		VerificationURI:     "https://scripted.local/qr/" + req.RegistrationID + "?region=" + region,
		ExpiresAt:           a.clock.Now().Add(10 * time.Minute),
		PollIntervalSeconds: 1,
	}
	return &regSession{adapter: a, ticket: ticket, ch: ch}, nil
}

// CompleteRegistration finishes a pending scripted QR registration with the provided result.
func (a *Adapter) CompleteRegistration(registrationID string, res *im.RegistrationResult) bool {
	a.mu.Lock()
	ch, ok := a.regEvents[registrationID]
	a.mu.Unlock()
	if !ok {
		return false
	}
	select {
	case ch <- regOutcome{res: *res}:
		return true
	default:
		return false
	}
}

// FailRegistration fails a pending scripted QR registration with a reason and error.
func (a *Adapter) FailRegistration(registrationID, reason string, err error) bool {
	a.mu.Lock()
	ch, ok := a.regEvents[registrationID]
	a.mu.Unlock()
	if !ok {
		return false
	}
	select {
	case ch <- regOutcome{reason: reason, err: err}:
		return true
	default:
		return false
	}
}

// InjectMessage delivers a simulated inbound message to a connected bot.
func (a *Adapter) InjectMessage(ctx context.Context, msg *im.InboundMessage) error {
	a.mu.Lock()
	sink := a.sinks[msg.BotID]
	a.mu.Unlock()
	if sink == nil {
		return im.ErrBotNotRunning
	}
	if err := sink.OnInboundMessage(ctx, msg); err != nil {
		return fmt.Errorf("inject scripted message: %w", err)
	}
	return nil
}

// InjectAction delivers a simulated interactive card action to a connected bot.
func (a *Adapter) InjectAction(ctx context.Context, action *im.InboundAction) (im.ActionAck, error) {
	a.mu.Lock()
	sink := a.sinks[action.BotID]
	a.mu.Unlock()
	if sink == nil {
		return im.ActionAck{}, im.ErrBotNotRunning
	}
	ack, err := sink.OnInboundAction(ctx, action)
	if err != nil {
		return im.ActionAck{}, fmt.Errorf("inject scripted action: %w", err)
	}
	return ack, nil
}

// SeedMedia registers fake binary content downloadable by ResourceID.
func (a *Adapter) SeedMedia(resourceID string, data []byte) {
	a.mu.Lock()
	a.media[resourceID] = append([]byte(nil), data...)
	a.mu.Unlock()
}

// SetErrors injects transient send/edit errors for retry tests.
func (a *Adapter) SetErrors(sendErr, editErr error) {
	a.mu.Lock()
	a.sendErr = sendErr
	a.editErr = editErr
	a.mu.Unlock()
}

// Snapshot returns copies of all recorded outbound messages, edits, and reactions.
func (a *Adapter) Snapshot() ([]RecordedSend, []RecordedEdit, []RecordedReaction) {
	a.mu.Lock()
	defer a.mu.Unlock()
	sends := append([]RecordedSend(nil), a.sends...)
	edits := append([]RecordedEdit(nil), a.edits...)
	reactions := append([]RecordedReaction(nil), a.reactions...)
	return sends, edits, reactions
}

func parseCredentials(raw []byte) (credentials, error) {
	var creds credentials
	if err := json.Unmarshal(raw, &creds); err != nil {
		return credentials{}, fmt.Errorf("%w: malformed credentials json", im.ErrCredentialsInvalid)
	}
	if creds.AppID == "" || creds.AppSecret == "" || creds.AppSecret == "invalid" {
		return credentials{}, im.ErrCredentialsInvalid
	}
	return creds, nil
}

type botConn struct {
	adapter  *Adapter
	botID    string
	botExtID string
	sink     im.BotSink
	once     sync.Once
	closed   chan struct{}
}

func (c *botConn) Run(ctx context.Context) error {
	c.adapter.mu.Lock()
	c.adapter.sinks[c.botID] = c.sink
	c.adapter.mu.Unlock()
	now := c.adapter.clock.Now()
	c.sink.OnStatus(ctx, &im.BotStatus{
		BotID:         c.botID,
		Status:        im.StatusConnected,
		BotExternalID: c.botExtID,
		ConnectedAt:   &now,
		UpdatedAt:     now,
	})
	select {
	case <-ctx.Done():
	case <-c.closed:
	}
	c.adapter.mu.Lock()
	if current := c.adapter.sinks[c.botID]; current == c.sink {
		delete(c.adapter.sinks, c.botID)
	}
	c.adapter.mu.Unlock()
	return nil
}

func (c *botConn) SendMessage(_ context.Context, msg *im.OutboundMessage) (im.MessageReceipt, error) {
	c.adapter.mu.Lock()
	defer c.adapter.mu.Unlock()
	if c.adapter.sendErr != nil {
		return im.MessageReceipt{}, c.adapter.sendErr
	}
	ref := fmt.Sprintf("scripted_msg_%d", c.adapter.msgSeq.Add(1))
	c.adapter.sends = append(c.adapter.sends, RecordedSend{
		BotID:      c.botID,
		MessageRef: ref,
		Message:    *msg,
	})
	return im.MessageReceipt{MessageRef: ref}, nil
}

func (c *botConn) EditMessage(_ context.Context, edit *im.OutboundEdit) error {
	c.adapter.mu.Lock()
	defer c.adapter.mu.Unlock()
	if c.adapter.editErr != nil {
		return c.adapter.editErr
	}
	c.adapter.edits = append(c.adapter.edits, RecordedEdit{BotID: c.botID, Edit: *edit})
	return nil
}

func (c *botConn) AddReaction(_ context.Context, messageRef, emoji string) error {
	c.adapter.mu.Lock()
	defer c.adapter.mu.Unlock()
	c.adapter.reactions = append(c.adapter.reactions, RecordedReaction{
		BotID:      c.botID,
		MessageRef: messageRef,
		Emoji:      emoji,
	})
	return nil
}

func (c *botConn) DownloadMedia(_ context.Context, media *im.MediaRef) (im.MediaStream, error) {
	c.adapter.mu.Lock()
	data, ok := c.adapter.media[media.ResourceID]
	c.adapter.mu.Unlock()
	if !ok {
		return im.MediaStream{}, im.ErrMediaDownloadFailed
	}
	name := media.FileName
	if name == "" {
		name = media.ResourceID
	}
	mime := media.MimeType
	if mime == "" {
		mime = "application/octet-stream"
	}
	return im.MediaStream{
		Body:     io.NopCloser(bytes.NewReader(data)),
		FileName: name,
		MimeType: mime,
		Size:     int64(len(data)),
	}, nil
}

func (c *botConn) UploadMedia(_ context.Context, req im.UploadMediaRequest) (string, error) {
	data, err := io.ReadAll(req.Body)
	if err != nil {
		return "", fmt.Errorf("%w: %w", im.ErrMediaUploadFailed, err)
	}
	key := fmt.Sprintf("scripted_media_%d", c.adapter.msgSeq.Add(1))
	c.adapter.mu.Lock()
	c.adapter.uploads[key] = data
	c.adapter.mu.Unlock()
	return key, nil
}

func (c *botConn) Close(_ context.Context) error {
	c.once.Do(func() { close(c.closed) })
	return nil
}

type regSession struct {
	adapter *Adapter
	ticket  im.RegistrationTicket
	ch      chan regOutcome
}

func (r *regSession) Ticket() im.RegistrationTicket { return r.ticket }

func (r *regSession) Poll(ctx context.Context, sink im.RegistrationSink) {
	defer func() {
		r.adapter.mu.Lock()
		delete(r.adapter.regEvents, r.ticket.RegistrationID)
		r.adapter.mu.Unlock()
	}()
	select {
	case <-ctx.Done():
		if sink != nil {
			sink.OnFailed(ctx, "cancelled", ctx.Err())
		}
	case out := <-r.ch:
		if sink == nil {
			return
		}
		if out.err != nil || out.reason != "" {
			sink.OnFailed(ctx, out.reason, out.err)
			return
		}
		sink.OnCompleted(ctx, &out.res)
	}
}
