package daemonproxyimpl

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"sync"
	"time"

	"connectrpc.com/connect"
	"github.com/gorilla/websocket"
	"google.golang.org/protobuf/proto"

	"github.com/chovy-ai/batonai/sandboxes/internal/agent/daemonprocess"
	"github.com/chovy-ai/batonai/sandboxes/internal/agent/daemonproxy"
	"github.com/chovy-ai/batonai/sandboxes/internal/registry"
	daemonv1 "github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1"
	agentsandboxv1 "github.com/chovy-ai/batonai/shared/gen/batonai/sandbox/agent/v1"
	"github.com/chovy-ai/batonai/shared/gen/batonai/sandbox/agent/v1/agentsandboxv1connect"
)

const nativeReportMaxAttempts = 4

// ReportClient calls the server's AgentSandboxReportService with BATONAI_SANDBOX_TOKEN.
type ReportClient struct {
	rpc   agentsandboxv1connect.AgentSandboxReportServiceClient
	token string
}

var _ daemonproxy.NativeReporter = (*ReportClient)(nil)

// NewReportClient constructs an AgentSandboxReportService Connect client.
func NewReportClient(httpClient connect.HTTPClient, serverURL, token string) *ReportClient {
	if httpClient == nil {
		httpClient = &http.Client{Timeout: 15 * time.Second}
	}
	rpc := agentsandboxv1connect.NewAgentSandboxReportServiceClient(
		httpClient,
		serverURL,
		connect.WithProtoJSON(),
	)
	return &ReportClient{rpc: rpc, token: token}
}

// ReportNativeRequest forwards a daemon NativeRequest to the server.
func (c *ReportClient) ReportNativeRequest(ctx context.Context, sandboxID string, nativeReq *daemonv1.NativeRequest) error {
	req := connect.NewRequest(&agentsandboxv1.ReportNativeRequestRequest{
		SandboxId: sandboxID,
		Request:   nativeReq,
	})
	req.Header().Set("Authorization", "Bearer "+c.token)
	res, err := c.rpc.ReportNativeRequest(ctx, req)
	if err != nil {
		return fmt.Errorf("report native request: %w", err)
	}
	if res.Msg.GetCode() != 0 {
		return fmt.Errorf("report native request: code=%d msg=%s", res.Msg.GetCode(), res.Msg.GetMsg())
	}
	return nil
}

// NativeBridge maintains the main-process /stream connection to the local daemon and forwards
// NativeRequest frames to the server (§9.11.6).
type NativeBridge struct {
	provider  daemonproxy.InstanceProvider
	reporter  daemonproxy.NativeReporter
	sandboxID func() string
	backoff   func(attempt int) time.Duration
	logger    *slog.Logger

	mu       sync.Mutex
	cancel   context.CancelFunc
	notifyCh chan struct{}
	wg       sync.WaitGroup
}

var _ daemonproxy.NativeBridge = (*NativeBridge)(nil)

// NewNativeBridge constructs a NativeBridge.
func NewNativeBridge(
	provider daemonproxy.InstanceProvider,
	reporter daemonproxy.NativeReporter,
	sandboxID func() string,
	logger *slog.Logger,
) *NativeBridge {
	if logger == nil {
		logger = slog.New(slog.DiscardHandler)
	}
	return &NativeBridge{
		provider:  provider,
		reporter:  reporter,
		sandboxID: sandboxID,
		backoff:   registry.Backoff,
		logger:    logger.With("module", "nativebridge"),
		notifyCh:  make(chan struct{}, 1),
	}
}

// Start launches the background native-stream forwarding loop.
func (b *NativeBridge) Start(ctx context.Context) {
	b.mu.Lock()
	if b.cancel != nil {
		b.mu.Unlock()
		return
	}
	runCtx, cancel := context.WithCancel(context.WithoutCancel(ctx))
	b.cancel = cancel
	b.mu.Unlock()

	b.wg.Go(func() { b.run(runCtx) })
}

// NotifyDaemonReady wakes the bridge immediately when a daemon instance starts or restarts.
func (b *NativeBridge) NotifyDaemonReady(_ *daemonprocess.Instance) {
	select {
	case b.notifyCh <- struct{}{}:
	default:
	}
}

// Stop terminates the background loop and waits for exit.
func (b *NativeBridge) Stop() {
	b.mu.Lock()
	cancel := b.cancel
	b.cancel = nil
	b.mu.Unlock()
	if cancel != nil {
		cancel()
	}
	b.wg.Wait()
}

func (b *NativeBridge) run(ctx context.Context) {
	var lastPID int
	var lastSeq uint64
	attempt := 0
	for {
		if ctx.Err() != nil {
			return
		}
		inst := b.provider.Current()
		if inst == nil {
			if !b.waitSignal(ctx, b.backoff(attempt)) {
				return
			}
			attempt++
			continue
		}
		if inst.PID != lastPID {
			lastPID = inst.PID
			lastSeq = 0
		}
		nextSeq, connected, err := b.serveOnce(ctx, inst, lastSeq)
		lastSeq = nextSeq
		if connected {
			attempt = 0
		}
		if ctx.Err() != nil {
			return
		}
		if err != nil {
			b.logger.WarnContext(ctx, "native stream disconnected; retrying", "error", err)
		}
		if !b.waitSignal(ctx, b.backoff(attempt)) {
			return
		}
		attempt++
	}
}

func (b *NativeBridge) serveOnce(ctx context.Context, inst *daemonprocess.Instance, afterSeq uint64) (uint64, bool, error) {
	dialer := websocket.Dialer{
		TLSClientConfig:  inst.TLSConfig.Clone(),
		HandshakeTimeout: wsHandshakeWait,
		Subprotocols:     []string{wsProtoProtocol},
	}
	// Architecture §4.4 & §9.11.6: Main client omits Origin and authenticates with Bearer token.
	header := http.Header{
		"Authorization": {"Bearer " + inst.Token},
	}
	conn, res, err := dialer.DialContext(ctx, inst.WSURL, header)
	if res != nil && res.Body != nil {
		if closeErr := res.Body.Close(); closeErr != nil && err == nil {
			err = closeErr
		}
	}
	if err != nil {
		return afterSeq, false, fmt.Errorf("dial daemon main stream: %w", err)
	}
	defer closeWS(conn)

	// Close socket on context cancellation so ReadMessage unblocks promptly.
	done := make(chan struct{})
	defer close(done)
	go func() {
		select {
		case <-ctx.Done():
			closeWS(conn)
		case <-done:
		}
	}()

	var writeLock safeConn
	conn.SetReadLimit(wsReadLimit)
	conn.SetPingHandler(func(appData string) error {
		return writeLock.withLock(func() error {
			return conn.WriteControl(websocket.PongMessage, []byte(appData), time.Now().Add(wsWriteTimeout))
		})
	})

	if err := sendProtoFrame(conn, &writeLock, &daemonv1.ClientFrame{
		Kind: &daemonv1.ClientFrame_Resume{Resume: &daemonv1.Resume{AfterSeq: afterSeq}},
	}); err != nil {
		return afterSeq, false, fmt.Errorf("send main stream resume: %w", err)
	}
	return b.readLoop(ctx, conn, &writeLock, afterSeq)
}

func (b *NativeBridge) readLoop(ctx context.Context, conn *websocket.Conn, writeLock *safeConn, lastSeq uint64) (uint64, bool, error) {
	for {
		msgType, data, err := conn.ReadMessage()
		if err != nil {
			return lastSeq, true, fmt.Errorf("read daemon main stream: %w", err)
		}
		if msgType != websocket.BinaryMessage {
			continue
		}
		var frame daemonv1.ServerFrame
		if err := proto.Unmarshal(data, &frame); err != nil {
			b.logger.WarnContext(ctx, "decode main stream frame failed", "error", err)
			continue
		}
		if seq := frame.GetSeq(); seq > lastSeq {
			lastSeq = seq
		}
		if nativeReq := frame.GetNativeRequest(); nativeReq != nil {
			b.handleNativeRequest(ctx, conn, writeLock, frame.GetSeq(), nativeReq)
		} else if frame.GetResyncRequired() != nil {
			lastSeq = 0
		}
	}
}

func (b *NativeBridge) handleNativeRequest(
	ctx context.Context,
	conn *websocket.Conn,
	writeLock *safeConn,
	seq uint64,
	nativeReq *daemonv1.NativeRequest,
) {
	err := b.forwardWithRetry(ctx, nativeReq)
	result := &daemonv1.NativeResult{
		RequestId: nativeReq.GetRequestId(),
		Success:   err == nil,
	}
	if err != nil {
		result.Msg = err.Error()
		b.logger.WarnContext(ctx, "forward native request failed", "request_id", nativeReq.GetRequestId(), "error", err)
	}
	if sendErr := sendProtoFrame(conn, writeLock, &daemonv1.ClientFrame{
		Kind: &daemonv1.ClientFrame_NativeResult{NativeResult: result},
	}); sendErr != nil {
		b.logger.WarnContext(ctx, "send native result failed", "request_id", nativeReq.GetRequestId(), "error", sendErr)
	}
	if seq > 0 {
		if ackErr := sendProtoFrame(conn, writeLock, &daemonv1.ClientFrame{
			Kind: &daemonv1.ClientFrame_Ack{Ack: &daemonv1.Ack{Seq: seq}},
		}); ackErr != nil {
			b.logger.DebugContext(ctx, "ack native request seq failed", "seq", seq, "error", ackErr)
		}
	}
}

func (b *NativeBridge) forwardWithRetry(ctx context.Context, nativeReq *daemonv1.NativeRequest) error {
	var lastErr error
	for attempt := range nativeReportMaxAttempts {
		sandboxID := ""
		if b.sandboxID != nil {
			sandboxID = b.sandboxID()
		}
		if sandboxID == "" {
			lastErr = errors.New("sandbox is not registered yet")
		} else {
			lastErr = b.reporter.ReportNativeRequest(ctx, sandboxID, nativeReq)
			if lastErr == nil {
				return nil
			}
		}
		if attempt+1 >= nativeReportMaxAttempts {
			break
		}
		timer := time.NewTimer(b.backoff(attempt))
		select {
		case <-ctx.Done():
			timer.Stop()
			return fmt.Errorf("forward native request cancelled: %w", ctx.Err())
		case <-timer.C:
		}
	}
	return fmt.Errorf("forward native request after retries: %w", lastErr)
}

func (b *NativeBridge) waitSignal(ctx context.Context, delay time.Duration) bool {
	timer := time.NewTimer(delay)
	defer timer.Stop()
	select {
	case <-ctx.Done():
		return false
	case <-b.notifyCh:
		return true
	case <-timer.C:
		return true
	}
}

func sendProtoFrame(conn *websocket.Conn, writeLock *safeConn, frame *daemonv1.ClientFrame) error {
	data, err := proto.Marshal(frame)
	if err != nil {
		return fmt.Errorf("marshal client frame: %w", err)
	}
	return writeLock.withLock(func() error {
		if err := conn.SetWriteDeadline(time.Now().Add(wsWriteTimeout)); err != nil {
			return fmt.Errorf("set write deadline: %w", err)
		}
		if err := conn.WriteMessage(websocket.BinaryMessage, data); err != nil {
			return fmt.Errorf("write client frame: %w", err)
		}
		return nil
	})
}
