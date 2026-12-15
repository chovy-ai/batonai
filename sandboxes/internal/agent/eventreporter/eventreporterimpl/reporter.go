// Package eventreporterimpl relays executor execution events to the cloud gateway over WebSocket (§6).
package eventreporterimpl

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"net/url"
	"strings"
	"sync"
	"time"

	"connectrpc.com/connect"
	"github.com/gorilla/websocket"
	"google.golang.org/protobuf/proto"
	"google.golang.org/protobuf/types/known/timestamppb"

	"github.com/chovy-ai/batonai/sandboxes/internal/agent/daemonprocess"
	"github.com/chovy-ai/batonai/sandboxes/internal/agent/eventreporter"
	"github.com/chovy-ai/batonai/sandboxes/internal/registry"
	executorv1 "github.com/chovy-ai/batonai/shared/gen/batonai/executor/v1"
	"github.com/chovy-ai/batonai/shared/gen/batonai/executor/v1/executorv1connect"
)

const (
	defaultUplinkPath   = "/v1/conversations/report"
	defaultHeartbeat    = 20 * time.Second
	defaultStatusPoll   = 2 * time.Second
	defaultMaxInFlight  = 8
	defaultWriteTimeout = 15 * time.Second
	defaultReadTimeout  = 60 * time.Second
)

// Options tunes uplink path, timeouts, and backoff for tests.
type Options struct {
	UplinkPath          string
	Heartbeat           time.Duration
	StatusPoll          time.Duration
	MaxInFlight         int
	WaitForRegistration bool
	Backoff             func(int) time.Duration
	Dialer              *websocket.Dialer
	OnStatusFunc        func(eventreporter.ExecutorStatus)
}

// Reporter implements eventreporter.Reporter.
type Reporter struct {
	provider   eventreporter.InstanceProvider
	serverURL  string
	token      string
	uplinkPath string
	heartbeat  time.Duration
	statusPoll time.Duration
	maxInFly   int
	backoff    func(int) time.Duration
	dialer     *websocket.Dialer
	onStatus   func(eventreporter.ExecutorStatus)
	logger     *slog.Logger

	readyCh        chan struct{}
	registered     chan struct{}
	registeredOnce sync.Once

	mu     sync.Mutex
	cancel context.CancelFunc
	wg     sync.WaitGroup
}

var _ eventreporter.Reporter = (*Reporter)(nil)

// New constructs a WebSocket execution-event reporter targeting serverURL.
func New(provider eventreporter.InstanceProvider, serverURL, token string, opts Options, logger *slog.Logger) *Reporter {
	if logger == nil {
		logger = slog.New(slog.DiscardHandler)
	}
	uplinkPath := opts.UplinkPath
	if uplinkPath == "" {
		uplinkPath = defaultUplinkPath
	}
	heartbeat := opts.Heartbeat
	if heartbeat <= 0 {
		heartbeat = defaultHeartbeat
	}
	statusPoll := opts.StatusPoll
	if statusPoll <= 0 {
		statusPoll = defaultStatusPoll
	}
	maxInFly := opts.MaxInFlight
	if maxInFly <= 0 {
		maxInFly = defaultMaxInFlight
	}
	backoff := opts.Backoff
	if backoff == nil {
		backoff = registry.Backoff
	}
	dialer := opts.Dialer
	if dialer == nil {
		dialer = websocket.DefaultDialer
	}
	registered := make(chan struct{})
	if !opts.WaitForRegistration {
		close(registered)
	}
	return &Reporter{
		provider:   provider,
		serverURL:  strings.TrimRight(serverURL, "/"),
		token:      token,
		uplinkPath: uplinkPath,
		heartbeat:  heartbeat,
		statusPoll: statusPoll,
		maxInFly:   maxInFly,
		backoff:    backoff,
		dialer:     dialer,
		onStatus:   opts.OnStatusFunc,
		logger:     logger.With("module", "eventreporter"),
		readyCh:    make(chan struct{}, 1),
		registered: registered,
	}
}

// MarkRegistered unblocks the event uplink loop once sandbox registration succeeds.
func (r *Reporter) MarkRegistered() {
	r.registeredOnce.Do(func() {
		select {
		case <-r.registered:
		default:
			close(r.registered)
		}
	})
}

// Start begins background WebSocket event reporting and executor status polling.
func (r *Reporter) Start(ctx context.Context) {
	r.mu.Lock()
	if r.cancel != nil {
		r.mu.Unlock()
		return
	}
	runCtx, cancel := context.WithCancel(context.WithoutCancel(ctx))
	r.cancel = cancel
	r.wg.Add(2)
	r.mu.Unlock()

	go func() {
		defer r.wg.Done()
		r.reportLoop(runCtx)
	}()
	go func() {
		defer r.wg.Done()
		r.statusLoop(runCtx)
	}()
}

// NotifyExecutorReady wakes the reporter after executor startup or restart so it immediately
// reconnects/sends a fresh Hello frame for the new executor instance (§6.2).
func (r *Reporter) NotifyExecutorReady(_ *daemonprocess.Instance) {
	select {
	case r.readyCh <- struct{}{}:
	default:
	}
}

// Stop cancels background loops and waits for clean shutdown.
func (r *Reporter) Stop() {
	r.mu.Lock()
	cancel := r.cancel
	r.cancel = nil
	r.mu.Unlock()
	if cancel != nil {
		cancel()
	}
	r.wg.Wait()
}

func (r *Reporter) reportLoop(ctx context.Context) {
	select {
	case <-ctx.Done():
		return
	case <-r.registered:
	}
	attempt := 0
	for ctx.Err() == nil {
		inst := r.provider.Current()
		if inst == nil {
			if !waitSignalOrTimer(ctx, r.readyCh, 250*time.Millisecond) {
				return
			}
			continue
		}
		err := r.runSession(ctx, inst)
		if ctx.Err() != nil {
			return
		}
		if errors.Is(err, errExecutorRestarted) {
			attempt = 0
			continue
		}
		if err != nil {
			r.logger.WarnContext(ctx, "event uplink session ended; reconnecting", "error", err)
		}
		delay := r.backoff(attempt)
		attempt++
		if !waitSignalOrTimer(ctx, r.readyCh, delay) {
			return
		}
	}
}

var errExecutorRestarted = errors.New("executor instance restarted")

func (r *Reporter) runSession(ctx context.Context, inst *daemonprocess.Instance) error {
	wsURL, err := buildWSURL(r.serverURL, r.uplinkPath)
	if err != nil {
		return fmt.Errorf("build uplink ws url: %w", err)
	}
	hdr := http.Header{}
	hdr.Set("Authorization", "Bearer "+r.token)

	conn, resp, err := r.dialer.DialContext(ctx, wsURL, hdr)
	if resp != nil && resp.Body != nil {
		if closeErr := resp.Body.Close(); closeErr != nil {
			r.logger.DebugContext(ctx, "close ws dial response body", "error", closeErr)
		}
	}
	if err != nil {
		return fmt.Errorf("dial uplink websocket: %w", err)
	}
	defer func() {
		if closeErr := conn.Close(); closeErr != nil {
			r.logger.DebugContext(ctx, "close uplink websocket", "error", closeErr)
		}
	}()

	execClient := newExecutorClient(inst)
	if err := r.performHello(ctx, conn, execClient, inst); err != nil {
		return err
	}
	return r.relayBatches(ctx, conn, execClient, inst)
}

func (r *Reporter) performHello(
	ctx context.Context,
	conn *websocket.Conn,
	execClient executorv1connect.ExecutorServiceClient,
	inst *daemonprocess.Instance,
) error {
	statusData, err := fetchExecutorStatus(ctx, execClient, inst.Token)
	if err != nil {
		return fmt.Errorf("fetch executor status for hello: %w", err)
	}
	r.publishStatus(statusData)

	instID := statusData.GetInstance().GetInstanceId()
	startedAt := statusData.GetInstance().GetStartedAt()
	if instID == "" {
		instID = inst.InstanceID
	}
	if startedAt == nil && !inst.StartedAt.IsZero() {
		startedAt = timestamppb.New(inst.StartedAt)
	}

	hello := &executorv1.ReportFrame{
		Body: &executorv1.ReportFrame_Hello{
			Hello: &executorv1.Hello{
				InstanceId: instID,
				StartedAt:  startedAt,
				Sessions:   statusData.GetHeldSessions(),
			},
		},
	}
	if err := writeProtoFrame(conn, hello); err != nil {
		return fmt.Errorf("send hello frame: %w", err)
	}

	reply, err := readProtoReply(conn)
	if err != nil {
		return fmt.Errorf("read resume reply: %w", err)
	}
	resume := reply.GetResume()
	if resume == nil {
		return errors.New("expected Resume reply to Hello")
	}
	if err := sendAck(ctx, execClient, inst.Token, true, resume.GetSessions()); err != nil {
		return fmt.Errorf("deliver resume to executor: %w", err)
	}
	return nil
}

func (r *Reporter) relayBatches(
	ctx context.Context,
	conn *websocket.Conn,
	execClient executorv1connect.ExecutorServiceClient,
	inst *daemonprocess.Instance,
) error {
	sessCtx, cancel := context.WithCancel(ctx)
	defer cancel()

	var writeMu sync.Mutex
	inFlight := make(chan struct{}, r.maxInFly)
	errCh := make(chan error, 3)

	conn.SetPongHandler(func(string) error {
		return conn.SetReadDeadline(time.Now().Add(r.heartbeat * 3))
	})

	// Reader goroutine: consumes Ack replies and delivers them to the executor.
	go func() {
		errCh <- r.readReplyLoop(sessCtx, conn, execClient, inst.Token, inFlight)
	}()

	// Heartbeat & restart watcher goroutine.
	go func() {
		errCh <- r.heartbeatLoop(sessCtx, conn, &writeMu, inst)
	}()

	// Stream goroutine: reads numbered batches from local executor and writes Events frames.
	go func() {
		errCh <- r.streamExecutorBatches(sessCtx, conn, &writeMu, execClient, inst.Token, inFlight)
	}()

	err := <-errCh
	cancel()
	if closeErr := conn.Close(); closeErr != nil {
		r.logger.DebugContext(ctx, "close uplink websocket after error", "error", closeErr)
	}
	return err
}

func (r *Reporter) readReplyLoop(
	ctx context.Context,
	conn *websocket.Conn,
	execClient executorv1connect.ExecutorServiceClient,
	token string,
	inFlight chan struct{},
) error {
	for {
		reply, err := readProtoReply(conn)
		if err != nil {
			return fmt.Errorf("read ack reply: %w", err)
		}
		select {
		case <-inFlight:
		default:
		}
		if ack := reply.GetAck(); ack != nil {
			if err := sendAck(ctx, execClient, token, false, ack.GetSessions()); err != nil {
				return fmt.Errorf("deliver ack to executor: %w", err)
			}
		}
	}
}

func (r *Reporter) heartbeatLoop(ctx context.Context, conn *websocket.Conn, writeMu *sync.Mutex, inst *daemonprocess.Instance) error {
	ticker := time.NewTicker(r.heartbeat)
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			return fmt.Errorf("heartbeat stopped: %w", ctx.Err())
		case <-r.readyCh:
			if cur := r.provider.Current(); cur != nil && cur.PID != inst.PID {
				return errExecutorRestarted
			}
		case <-ticker.C:
			writeMu.Lock()
			err := conn.WriteControl(websocket.PingMessage, nil, time.Now().Add(defaultWriteTimeout))
			writeMu.Unlock()
			if err != nil {
				return fmt.Errorf("write websocket ping: %w", err)
			}
		}
	}
}

func (r *Reporter) streamExecutorBatches(
	ctx context.Context,
	conn *websocket.Conn,
	writeMu *sync.Mutex,
	execClient executorv1connect.ExecutorServiceClient,
	token string,
	inFlight chan struct{},
) error {
	req := connect.NewRequest(&executorv1.StreamEventsRequest{})
	req.Header().Set("Authorization", "Bearer "+token)
	stream, err := execClient.StreamEvents(ctx, req)
	if err != nil {
		return fmt.Errorf("open executor event stream: %w", err)
	}
	defer func() {
		if closeErr := stream.Close(); closeErr != nil {
			r.logger.DebugContext(ctx, "close executor event stream", "error", closeErr)
		}
	}()

	for stream.Receive() {
		msg := stream.Msg()
		if len(msg.GetSessions()) == 0 {
			continue
		}
		select {
		case inFlight <- struct{}{}:
		case <-ctx.Done():
			return fmt.Errorf("wait for in-flight window: %w", ctx.Err())
		}
		frame := &executorv1.ReportFrame{
			Body: &executorv1.ReportFrame_Events{
				Events: &executorv1.Events{
					InstanceId: msg.GetInstanceId(),
					Sessions:   msg.GetSessions(),
				},
			},
		}
		writeMu.Lock()
		writeErr := writeProtoFrame(conn, frame)
		writeMu.Unlock()
		if writeErr != nil {
			return fmt.Errorf("write events frame: %w", writeErr)
		}
	}
	if err := stream.Err(); err != nil {
		return fmt.Errorf("executor event stream ended: %w", err)
	}
	return errors.New("executor event stream closed")
}

func (r *Reporter) statusLoop(ctx context.Context) {
	ticker := time.NewTicker(r.statusPoll)
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
			r.pollOnce(ctx)
		}
	}
}

func (r *Reporter) pollOnce(ctx context.Context) {
	inst := r.provider.Current()
	if inst == nil {
		return
	}
	callCtx, cancel := context.WithTimeout(ctx, 5*time.Second)
	defer cancel()
	data, err := fetchExecutorStatus(callCtx, newExecutorClient(inst), inst.Token)
	if err != nil {
		return
	}
	r.publishStatus(data)
}

func (r *Reporter) publishStatus(data *executorv1.GetStatusData) {
	if r.onStatus == nil || data == nil {
		return
	}
	r.onStatus(eventreporter.ExecutorStatus{
		RunningTurns:          int(data.GetRunningTurns()),
		ActiveBackgroundTasks: int(data.GetActiveBackgroundTasks()),
		ActiveLogins:          int(data.GetActiveLogins()),
		UnackedEvents:         data.GetUnackedEvents(),
	})
}

func newExecutorClient(inst *daemonprocess.Instance) executorv1connect.ExecutorServiceClient {
	return executorv1connect.NewExecutorServiceClient(inst.HTTPClient, inst.BaseURL)
}

func fetchExecutorStatus(ctx context.Context, client executorv1connect.ExecutorServiceClient, token string) (*executorv1.GetStatusData, error) {
	req := connect.NewRequest(&executorv1.GetStatusRequest{})
	req.Header().Set("Authorization", "Bearer "+token)
	res, err := client.GetStatus(ctx, req)
	if err != nil {
		return nil, fmt.Errorf("call executor GetStatus: %w", err)
	}
	if res.Msg.GetCode() != 0 {
		return nil, fmt.Errorf("executor GetStatus code=%d msg=%s", res.Msg.GetCode(), res.Msg.GetMsg())
	}
	return res.Msg.GetData(), nil
}

func sendAck(ctx context.Context, client executorv1connect.ExecutorServiceClient, token string, isResume bool, sessions []*executorv1.SessionCursor) error {
	req := connect.NewRequest(&executorv1.AckEventsRequest{
		IsResume: isResume,
		Sessions: sessions,
	})
	req.Header().Set("Authorization", "Bearer "+token)
	res, err := client.AckEvents(ctx, req)
	if err != nil {
		return fmt.Errorf("call executor AckEvents: %w", err)
	}
	if res.Msg.GetCode() != 0 {
		return fmt.Errorf("executor AckEvents code=%d msg=%s", res.Msg.GetCode(), res.Msg.GetMsg())
	}
	return nil
}

func writeProtoFrame(conn *websocket.Conn, frame *executorv1.ReportFrame) error {
	raw, err := proto.Marshal(frame)
	if err != nil {
		return fmt.Errorf("marshal report frame: %w", err)
	}
	if err := conn.SetWriteDeadline(time.Now().Add(defaultWriteTimeout)); err != nil {
		return fmt.Errorf("set write deadline: %w", err)
	}
	if err := conn.WriteMessage(websocket.BinaryMessage, raw); err != nil {
		return fmt.Errorf("write binary message: %w", err)
	}
	return nil
}

func readProtoReply(conn *websocket.Conn) (*executorv1.ReportReply, error) {
	if err := conn.SetReadDeadline(time.Now().Add(defaultReadTimeout)); err != nil {
		return nil, fmt.Errorf("set read deadline: %w", err)
	}
	msgType, raw, err := conn.ReadMessage()
	if err != nil {
		return nil, fmt.Errorf("read websocket message: %w", err)
	}
	if msgType != websocket.BinaryMessage {
		return nil, fmt.Errorf("unexpected websocket frame type %d", msgType)
	}
	var reply executorv1.ReportReply
	if err := proto.Unmarshal(raw, &reply); err != nil {
		return nil, fmt.Errorf("unmarshal report reply: %w", err)
	}
	return &reply, nil
}

func buildWSURL(serverURL, path string) (string, error) {
	parsed, err := url.Parse(serverURL)
	if err != nil {
		return "", fmt.Errorf("parse server url: %w", err)
	}
	switch parsed.Scheme {
	case "https":
		parsed.Scheme = "wss"
	case "http":
		parsed.Scheme = "ws"
	case "ws", "wss":
	default:
		return "", fmt.Errorf("unsupported server url scheme %q", parsed.Scheme)
	}
	parsed.Path = strings.TrimRight(parsed.Path, "/") + path
	return parsed.String(), nil
}

func waitSignalOrTimer(ctx context.Context, ch <-chan struct{}, delay time.Duration) bool {
	timer := time.NewTimer(delay)
	defer timer.Stop()
	select {
	case <-ctx.Done():
		return false
	case <-ch:
		return true
	case <-timer.C:
		return true
	}
}
