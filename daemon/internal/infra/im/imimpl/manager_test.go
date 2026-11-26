package imimpl

import (
	"context"
	"errors"
	"log/slog"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/chovy-ai/batonai/daemon/internal/infra/im"
	"github.com/chovy-ai/batonai/daemon/internal/infra/store"
	"github.com/chovy-ai/batonai/daemon/internal/shared/clock"
)

type fakeWriteTxState struct{}

func (fakeWriteTxState) ActiveWriteTx() bool { return true }

type fakeAdapter struct {
	openCount    atomic.Int32
	activeCount  atomic.Int32
	maxActive    atomic.Int32
	closeDelay   time.Duration
	regStarted   chan struct{}
	regCancelled chan struct{}
	openReady    chan struct{}
}

func (a *fakeAdapter) Info() im.PlatformInfo {
	return im.PlatformInfo{
		Platform:    im.PlatformFeishu,
		DisplayName: "Fake Feishu",
		Capabilities: im.Capabilities{
			SupportsQRRegister: true,
			SupportsEdit:       true,
		},
	}
}

func (a *fakeAdapter) TestBot(_ context.Context, _ im.BotConfig) (im.ProbeResult, error) {
	return im.ProbeResult{BotExternalID: "ou_bot", BotDisplayName: "Fake", AppKey: "cli_1"}, nil
}

func (a *fakeAdapter) OpenBot(cfg im.BotConfig, sink im.BotSink) (BotConnection, error) {
	a.openCount.Add(1)
	return &fakeConn{adapter: a, cfg: cfg, sink: sink, closed: make(chan struct{})}, nil
}

func (a *fakeAdapter) BeginRegistration(_ context.Context, req im.BeginRegistrationRequest) (RegistrationSession, error) {
	return &fakeRegSession{
		ticket: im.RegistrationTicket{
			RegistrationID:      req.RegistrationID,
			VerificationURI:     "https://fake/qr",
			ExpiresAt:           time.Now().Add(time.Minute),
			PollIntervalSeconds: 1,
		},
		started:   a.regStarted,
		cancelled: a.regCancelled,
	}, nil
}

type fakeConn struct {
	adapter *fakeAdapter
	cfg     im.BotConfig
	sink    im.BotSink
	once    sync.Once
	closed  chan struct{}
}

func (c *fakeConn) Run(ctx context.Context) error {
	cur := c.adapter.activeCount.Add(1)
	for {
		prev := c.adapter.maxActive.Load()
		if cur <= prev || c.adapter.maxActive.CompareAndSwap(prev, cur) {
			break
		}
	}
	c.sink.OnStatus(ctx, &im.BotStatus{
		BotID:         c.cfg.BotID,
		Status:        im.StatusConnected,
		BotExternalID: "ou_bot",
	})
	if c.adapter.openReady != nil {
		select {
		case c.adapter.openReady <- struct{}{}:
		default:
		}
	}
	select {
	case <-ctx.Done():
	case <-c.closed:
	}
	if c.adapter.closeDelay > 0 {
		timer := time.NewTimer(c.adapter.closeDelay)
		defer timer.Stop()
		<-timer.C
	}
	c.adapter.activeCount.Add(-1)
	return nil
}

func (c *fakeConn) SendMessage(_ context.Context, _ *im.OutboundMessage) (im.MessageReceipt, error) {
	return im.MessageReceipt{MessageRef: "m1"}, nil
}

func (c *fakeConn) EditMessage(_ context.Context, _ *im.OutboundEdit) error { return nil }
func (c *fakeConn) AddReaction(_ context.Context, _, _ string) error        { return nil }
func (c *fakeConn) DownloadMedia(_ context.Context, _ *im.MediaRef) (im.MediaStream, error) {
	return im.MediaStream{}, nil
}

func (c *fakeConn) UploadMedia(_ context.Context, _ im.UploadMediaRequest) (string, error) {
	return "img_1", nil
}

func (c *fakeConn) Close(_ context.Context) error {
	c.once.Do(func() { close(c.closed) })
	return nil
}

type fakeRegSession struct {
	ticket    im.RegistrationTicket
	started   chan struct{}
	cancelled chan struct{}
}

func (r *fakeRegSession) Ticket() im.RegistrationTicket { return r.ticket }

func (r *fakeRegSession) Poll(ctx context.Context, sink im.RegistrationSink) {
	if r.started != nil {
		close(r.started)
	}
	<-ctx.Done()
	if r.cancelled != nil {
		close(r.cancelled)
	}
	if sink != nil {
		sink.OnFailed(ctx, "cancelled", ctx.Err())
	}
}

type stubSink struct {
	mu       sync.Mutex
	statuses []im.BotStatus
}

func (s *stubSink) OnStatus(_ context.Context, st *im.BotStatus) {
	s.mu.Lock()
	s.statuses = append(s.statuses, *st)
	s.mu.Unlock()
}

func (s *stubSink) OnInboundMessage(_ context.Context, _ *im.InboundMessage) error { return nil }
func (s *stubSink) OnInboundAction(_ context.Context, _ *im.InboundAction) (im.ActionAck, error) {
	return im.ActionAck{}, nil
}

func TestManagerZeroBlockingStartAndSerializedReload(t *testing.T) {
	t.Parallel()
	adapter := &fakeAdapter{
		closeDelay: 30 * time.Millisecond,
		openReady:  make(chan struct{}, 4),
	}
	mgr := New(Adapters{im.PlatformFeishu: adapter}, clock.System{}, slog.New(slog.DiscardHandler))
	sink := &stubSink{}

	// StartBot before Running must not open any connection yet.
	if err := mgr.StartBot(t.Context(), im.BotConfig{BotID: "bot-1", Platform: im.PlatformFeishu}, sink); err != nil {
		t.Fatalf("StartBot before Running: %v", err)
	}
	if got := adapter.openCount.Load(); got != 0 {
		t.Fatalf("expected 0 connections before Running, got %d", got)
	}

	runCtx, cancelRun := context.WithCancel(t.Context())
	runDone := make(chan error, 1)
	go func() { runDone <- mgr.Running(runCtx) }()

	select {
	case <-adapter.openReady:
	case <-time.After(2 * time.Second):
		t.Fatal("timed out waiting for initial connection")
	}

	if st := mgr.Status("bot-1"); st.Status != im.StatusConnected || st.BotExternalID != "ou_bot" {
		t.Fatalf("unexpected status after start: %+v", st)
	}

	// ReloadBot must wait for old connection to finish before opening replacement.
	if err := mgr.ReloadBot(t.Context(), im.BotConfig{BotID: "bot-1", Platform: im.PlatformFeishu}, sink); err != nil {
		t.Fatalf("ReloadBot: %v", err)
	}
	select {
	case <-adapter.openReady:
	case <-time.After(2 * time.Second):
		t.Fatal("timed out waiting for reloaded connection")
	}
	if maxActive := adapter.maxActive.Load(); maxActive != 1 {
		t.Fatalf("expected serialized reload with max 1 active connection, got %d", maxActive)
	}

	cancelRun()
	if err := <-runDone; err != nil {
		t.Fatalf("Running returned error: %v", err)
	}
	if err := mgr.Stopping(t.Context(), nil); err != nil {
		t.Fatalf("Stopping: %v", err)
	}
}

func TestManagerRejectsWriteTxAndCancelsRegistrationOnStop(t *testing.T) {
	t.Parallel()
	adapter := &fakeAdapter{
		regStarted:   make(chan struct{}),
		regCancelled: make(chan struct{}),
	}
	mgr := New(Adapters{im.PlatformFeishu: adapter}, clock.System{}, slog.New(slog.DiscardHandler))

	txCtx := store.WithWriteTxMarker(t.Context(), fakeWriteTxState{})
	if _, err := mgr.TestBot(txCtx, im.BotConfig{Platform: im.PlatformFeishu}); !errors.Is(err, store.ErrInWriteTx) {
		t.Fatalf("expected ErrInWriteTx, got %v", err)
	}
	if err := mgr.StartBot(txCtx, im.BotConfig{BotID: "b", Platform: im.PlatformFeishu}, nil); !errors.Is(err, store.ErrInWriteTx) {
		t.Fatalf("expected ErrInWriteTx on StartBot, got %v", err)
	}

	_, err := mgr.BeginRegistration(t.Context(), im.BeginRegistrationRequest{
		RegistrationID: "reg-1",
		Platform:       im.PlatformFeishu,
	}, nil)
	if err != nil {
		t.Fatalf("BeginRegistration: %v", err)
	}
	select {
	case <-adapter.regStarted:
	case <-time.After(2 * time.Second):
		t.Fatal("registration poller did not start")
	}

	if err := mgr.Stopping(t.Context(), nil); err != nil {
		t.Fatalf("Stopping: %v", err)
	}
	select {
	case <-adapter.regCancelled:
	case <-time.After(2 * time.Second):
		t.Fatal("registration poller was not cancelled on stop")
	}
}
