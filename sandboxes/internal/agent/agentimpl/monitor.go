package agentimpl

import (
	"context"
	"encoding/json"
	"fmt"
	"log/slog"
	"net/http"
	"net/url"
	"sync"
	"time"

	"connectrpc.com/connect"
	"github.com/gorilla/websocket"
	"google.golang.org/protobuf/proto"

	"github.com/chovy-ai/batonai/sandboxes/internal/agent/daemonprocess"
	"github.com/chovy-ai/batonai/sandboxes/internal/agent/daemonproxy"
	"github.com/chovy-ai/batonai/sandboxes/internal/registry"
	daemonv1 "github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1"
	"github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1/daemonv1connect"
)

const (
	monitorPollInterval = 10 * time.Second
	monitorTimeout      = 10 * time.Second
	wsProtoSubprotocol  = "batonai.v1.proto"
)

type convSummaryState struct {
	running bool
	bgTasks int32
}

// DaemonMonitor tracks conversations, delegated subtasks, agent sessions, background tasks,
// and scheduled memory dreaming on the local daemon for idle detection (§9.11.8).
type DaemonMonitor struct {
	provider daemonproxy.InstanceProvider
	idle     *IdleTracker
	logger   *slog.Logger

	mu       sync.Mutex
	cancel   context.CancelFunc
	notifyCh chan struct{}
	convs    map[string]convSummaryState
	wg       sync.WaitGroup
}

// NewDaemonMonitor constructs a daemon activity monitor feeding idle.
func NewDaemonMonitor(provider daemonproxy.InstanceProvider, idle *IdleTracker, logger *slog.Logger) *DaemonMonitor {
	if logger == nil {
		logger = slog.New(slog.DiscardHandler)
	}
	return &DaemonMonitor{
		provider: provider,
		idle:     idle,
		logger:   logger.With("module", "daemonmonitor"),
		notifyCh: make(chan struct{}, 1),
		convs:    make(map[string]convSummaryState),
	}
}

// Start begins observing the local daemon in the background.
func (m *DaemonMonitor) Start(ctx context.Context) {
	m.mu.Lock()
	if m.cancel != nil {
		m.mu.Unlock()
		return
	}
	runCtx, cancel := context.WithCancel(context.WithoutCancel(ctx))
	m.cancel = cancel
	m.mu.Unlock()

	m.wg.Go(func() { m.run(runCtx) })
}

// NotifyDaemonReady wakes the monitor immediately after daemon startup or restart.
func (m *DaemonMonitor) NotifyDaemonReady() {
	select {
	case m.notifyCh <- struct{}{}:
	default:
	}
}

// RefreshMaintenance synchronously checks dreaming and delegation state before declaring idle.
func (m *DaemonMonitor) RefreshMaintenance(ctx context.Context) bool {
	inst := m.provider.Current()
	if inst == nil {
		return false
	}
	checkCtx, cancel := context.WithTimeout(ctx, monitorTimeout)
	defer cancel()
	if err := m.syncMemory(checkCtx, inst); err != nil {
		m.logger.DebugContext(ctx, "refresh memory dreaming state", "error", err)
	}
	if err := m.syncDelegations(checkCtx, inst); err != nil {
		m.logger.DebugContext(ctx, "refresh delegation state", "error", err)
	}
	return true
}

// Stop terminates background monitoring and waits for clean shutdown.
func (m *DaemonMonitor) Stop() {
	m.mu.Lock()
	cancel := m.cancel
	m.cancel = nil
	m.mu.Unlock()
	if cancel != nil {
		cancel()
	}
	m.wg.Wait()
}

func (m *DaemonMonitor) run(ctx context.Context) {
	attempt := 0
	for {
		if ctx.Err() != nil {
			return
		}
		inst := m.provider.Current()
		if inst == nil {
			if !m.waitRetry(ctx, registry.Backoff(attempt)) {
				return
			}
			attempt++
			continue
		}
		connected, err := m.observeOnce(ctx, inst)
		if connected {
			attempt = 0
		}
		if ctx.Err() != nil {
			return
		}
		if err != nil {
			m.logger.WarnContext(ctx, "daemon monitor disconnected; retrying", "error", err)
		}
		if !m.waitRetry(ctx, registry.Backoff(attempt)) {
			return
		}
		attempt++
	}
}

func (m *DaemonMonitor) observeOnce(ctx context.Context, inst *daemonprocess.Instance) (bool, error) {
	conn, err := dialInternalRendererStream(ctx, inst)
	if err != nil {
		return false, err
	}
	defer func() {
		if closeErr := conn.Close(); closeErr != nil {
			return
		}
	}()

	done := make(chan struct{})
	defer close(done)
	go func() {
		select {
		case <-ctx.Done():
			if closeErr := conn.Close(); closeErr != nil {
				return
			}
		case <-done:
		}
	}()

	var writeMu sync.Mutex
	conn.SetPingHandler(func(appData string) error {
		writeMu.Lock()
		defer writeMu.Unlock()
		return conn.WriteControl(websocket.PongMessage, []byte(appData), time.Now().Add(monitorTimeout))
	})

	if err := writeMonitorFrame(conn, &writeMu, &daemonv1.ClientFrame{
		Kind: &daemonv1.ClientFrame_Subscribe{
			Subscribe: &daemonv1.Subscribe{Topics: []string{"conversations", "delegation", "agent-sessions"}},
		},
	}); err != nil {
		return false, fmt.Errorf("subscribe monitor topics: %w", err)
	}
	if err := writeMonitorFrame(conn, &writeMu, &daemonv1.ClientFrame{
		Kind: &daemonv1.ClientFrame_Resume{
			Resume: &daemonv1.Resume{AfterSeq: 0},
		},
	}); err != nil {
		return false, fmt.Errorf("resume monitor stream: %w", err)
	}
	m.syncAll(ctx, inst)

	var pollWG sync.WaitGroup
	pollWG.Go(func() { m.pollMaintenance(ctx, inst, done) })
	defer pollWG.Wait()

	return m.readMonitorLoop(ctx, conn, inst)
}

func (m *DaemonMonitor) readMonitorLoop(ctx context.Context, conn *websocket.Conn, inst *daemonprocess.Instance) (bool, error) {
	for {
		msgType, data, err := conn.ReadMessage()
		if err != nil {
			return true, fmt.Errorf("read monitor stream: %w", err)
		}
		if msgType != websocket.BinaryMessage {
			continue
		}
		var frame daemonv1.ServerFrame
		if err := proto.Unmarshal(data, &frame); err != nil {
			continue
		}
		if frame.GetResyncRequired() != nil {
			m.syncAll(ctx, inst)
			continue
		}
		if evt := frame.GetEvent(); evt != nil {
			m.handleEvent(ctx, inst, evt)
		}
	}
}

func (m *DaemonMonitor) pollMaintenance(ctx context.Context, inst *daemonprocess.Instance, done <-chan struct{}) {
	ticker := time.NewTicker(monitorPollInterval)
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-done:
			return
		case <-ticker.C:
			checkCtx, cancel := context.WithTimeout(ctx, monitorTimeout)
			if err := m.syncMemory(checkCtx, inst); err != nil {
				m.logger.DebugContext(ctx, "poll memory dreaming failed", "error", err)
			}
			if err := m.syncDelegations(checkCtx, inst); err != nil {
				m.logger.DebugContext(ctx, "poll delegations failed", "error", err)
			}
			cancel()
		}
	}
}

func (m *DaemonMonitor) syncAll(ctx context.Context, inst *daemonprocess.Instance) {
	syncCtx, cancel := context.WithTimeout(ctx, monitorTimeout)
	defer cancel()
	if err := m.syncConversations(syncCtx, inst); err != nil {
		m.logger.WarnContext(ctx, "sync conversations failed", "error", err)
	}
	if err := m.syncDelegations(syncCtx, inst); err != nil {
		m.logger.WarnContext(ctx, "sync delegations failed", "error", err)
	}
	if err := m.syncAgentSessions(syncCtx, inst); err != nil {
		m.logger.WarnContext(ctx, "sync agent sessions failed", "error", err)
	}
	if err := m.syncMemory(syncCtx, inst); err != nil {
		m.logger.WarnContext(ctx, "sync memory stores failed", "error", err)
	}
}

func (m *DaemonMonitor) syncConversations(ctx context.Context, inst *daemonprocess.Instance) error {
	client := daemonv1connect.NewAgentConversationServiceClient(
		inst.HTTPClient, inst.BaseURL, connect.WithProtoJSON(),
	)
	req := connect.NewRequest(&daemonv1.ListConversationsRequest{})
	req.Header().Set("Authorization", "Bearer "+inst.Token)
	res, err := client.ListConversations(ctx, req)
	if err != nil {
		return fmt.Errorf("list conversations: %w", err)
	}
	if res.Msg.GetCode() != 0 {
		return fmt.Errorf("list conversations: code=%d msg=%s", res.Msg.GetCode(), res.Msg.GetMsg())
	}
	next := make(map[string]convSummaryState, len(res.Msg.GetData().GetConversations()))
	for _, conv := range res.Msg.GetData().GetConversations() {
		next[conv.GetConversationId()] = convSummaryState{
			running: conv.GetStatus() == "running",
			bgTasks: conv.GetBackgroundTasks(),
		}
	}
	m.mu.Lock()
	m.convs = next
	running, bgTasks := sumConvStates(m.convs)
	m.mu.Unlock()
	m.idle.SetConversationActivity(running, bgTasks)
	return nil
}

func (m *DaemonMonitor) syncDelegations(ctx context.Context, inst *daemonprocess.Instance) error {
	client := daemonv1connect.NewDelegationServiceClient(
		inst.HTTPClient, inst.BaseURL, connect.WithProtoJSON(),
	)
	req := connect.NewRequest(&daemonv1.ListSummariesRequest{})
	req.Header().Set("Authorization", "Bearer "+inst.Token)
	res, err := client.ListSummaries(ctx, req)
	if err != nil {
		return fmt.Errorf("list delegation summaries: %w", err)
	}
	if res.Msg.GetCode() != 0 {
		return fmt.Errorf("list delegation summaries: code=%d msg=%s", res.Msg.GetCode(), res.Msg.GetMsg())
	}
	running := 0
	for _, sum := range res.Msg.GetData().GetSummaries() {
		running += int(sum.GetRunning())
	}
	m.idle.SetDelegationActivity(running)
	return nil
}

func (m *DaemonMonitor) syncAgentSessions(ctx context.Context, inst *daemonprocess.Instance) error {
	client := daemonv1connect.NewAgentSessionServiceClient(
		inst.HTTPClient, inst.BaseURL, connect.WithProtoJSON(),
	)
	req := connect.NewRequest(&daemonv1.ListSessionsRequest{})
	req.Header().Set("Authorization", "Bearer "+inst.Token)
	res, err := client.ListSessions(ctx, req)
	if err != nil {
		return fmt.Errorf("list agent sessions: %w", err)
	}
	if res.Msg.GetCode() != 0 {
		return fmt.Errorf("list agent sessions: code=%d msg=%s", res.Msg.GetCode(), res.Msg.GetMsg())
	}
	running := 0
	for _, sess := range res.Msg.GetData().GetSessions() {
		if sess.GetActiveTurnId() != "" {
			running++
		}
	}
	m.idle.SetAgentSessionActivity(running)
	return nil
}

func (m *DaemonMonitor) syncMemory(ctx context.Context, inst *daemonprocess.Instance) error {
	client := daemonv1connect.NewMemoryServiceClient(
		inst.HTTPClient, inst.BaseURL, connect.WithProtoJSON(),
	)
	req := connect.NewRequest(&daemonv1.ListMemoryStoresRequest{})
	req.Header().Set("Authorization", "Bearer "+inst.Token)
	res, err := client.ListMemoryStores(ctx, req)
	if err != nil {
		return fmt.Errorf("list memory stores: %w", err)
	}
	if res.Msg.GetCode() != 0 {
		return fmt.Errorf("list memory stores: code=%d msg=%s", res.Msg.GetCode(), res.Msg.GetMsg())
	}
	running := res.Msg.GetData().GetDreamingRunning()
	if !running {
		for _, st := range res.Msg.GetData().GetStores() {
			if st.GetDreamingRunning() {
				running = true
				break
			}
		}
	}
	m.idle.SetDreamingRunning(running)
	return nil
}

func (m *DaemonMonitor) handleEvent(ctx context.Context, inst *daemonprocess.Instance, evt *daemonv1.Event) {
	switch evt.GetTopic() {
	case "conversations":
		m.handleConversationEvent(evt.GetPayload())
	case "delegation":
		syncCtx, cancel := context.WithTimeout(ctx, monitorTimeout)
		if err := m.syncDelegations(syncCtx, inst); err != nil {
			m.logger.DebugContext(ctx, "sync delegations on event failed", "error", err)
		}
		cancel()
	case "agent-sessions":
		syncCtx, cancel := context.WithTimeout(ctx, monitorTimeout)
		if err := m.syncAgentSessions(syncCtx, inst); err != nil {
			m.logger.DebugContext(ctx, "sync agent sessions on event failed", "error", err)
		}
		cancel()
	}
}

func (m *DaemonMonitor) handleConversationEvent(payload string) {
	var header struct {
		Type string `json:"type"`
	}
	if err := json.Unmarshal([]byte(payload), &header); err != nil {
		return
	}
	switch header.Type {
	case "conversation.summaries":
		var msg struct {
			Conversations []struct {
				ID              string `json:"conversation_id"`
				Status          string `json:"status"`
				BackgroundTasks int32  `json:"background_tasks"`
			} `json:"conversations"`
		}
		if err := json.Unmarshal([]byte(payload), &msg); err != nil {
			return
		}
		m.mu.Lock()
		for _, conv := range msg.Conversations {
			m.convs[conv.ID] = convSummaryState{
				running: conv.Status == "running",
				bgTasks: conv.BackgroundTasks,
			}
		}
		running, bgTasks := sumConvStates(m.convs)
		m.mu.Unlock()
		m.idle.SetConversationActivity(running, bgTasks)
	case "conversation.deleted":
		var msg struct {
			ConversationID string `json:"conversation_id"`
		}
		if err := json.Unmarshal([]byte(payload), &msg); err != nil {
			return
		}
		m.mu.Lock()
		delete(m.convs, msg.ConversationID)
		running, bgTasks := sumConvStates(m.convs)
		m.mu.Unlock()
		m.idle.SetConversationActivity(running, bgTasks)
	}
}

func (m *DaemonMonitor) waitRetry(ctx context.Context, delay time.Duration) bool {
	timer := time.NewTimer(delay)
	defer timer.Stop()
	select {
	case <-ctx.Done():
		return false
	case <-m.notifyCh:
		return true
	case <-timer.C:
		return true
	}
}

func dialInternalRendererStream(ctx context.Context, inst *daemonprocess.Instance) (*websocket.Conn, error) {
	client := daemonv1connect.NewDaemonServiceClient(
		inst.HTTPClient, inst.BaseURL, connect.WithProtoJSON(),
	)
	req := connect.NewRequest(&daemonv1.IssueStreamTicketRequest{})
	req.Header().Set("Authorization", "Bearer "+inst.Token)
	res, err := client.IssueStreamTicket(ctx, req)
	if err != nil {
		return nil, fmt.Errorf("issue monitor stream ticket: %w", err)
	}
	if res.Msg.GetCode() != 0 || res.Msg.GetData().GetTicket() == "" {
		return nil, fmt.Errorf("invalid monitor stream ticket response: code=%d", res.Msg.GetCode())
	}
	dialer := websocket.Dialer{
		TLSClientConfig:  inst.TLSConfig.Clone(),
		HandshakeTimeout: monitorTimeout,
		Subprotocols:     []string{wsProtoSubprotocol},
	}
	streamURL := inst.WSURL + "?ticket=" + url.QueryEscape(res.Msg.GetData().GetTicket())
	conn, httpRes, err := dialer.DialContext(ctx, streamURL, http.Header{"Origin": {inst.Origin}})
	if httpRes != nil && httpRes.Body != nil {
		if closeErr := httpRes.Body.Close(); closeErr != nil && err == nil {
			err = closeErr
		}
	}
	if err != nil {
		return nil, fmt.Errorf("dial monitor stream: %w", err)
	}
	return conn, nil
}

func writeMonitorFrame(conn *websocket.Conn, mu *sync.Mutex, frame *daemonv1.ClientFrame) error {
	data, err := proto.Marshal(frame)
	if err != nil {
		return fmt.Errorf("marshal monitor frame: %w", err)
	}
	mu.Lock()
	defer mu.Unlock()
	if err := conn.SetWriteDeadline(time.Now().Add(monitorTimeout)); err != nil {
		return fmt.Errorf("set monitor write deadline: %w", err)
	}
	if err := conn.WriteMessage(websocket.BinaryMessage, data); err != nil {
		return fmt.Errorf("write monitor frame: %w", err)
	}
	return nil
}

func sumConvStates(convs map[string]convSummaryState) (running, bgTasks int) {
	for _, st := range convs {
		if st.running {
			running++
		}
		if st.bgTasks > 0 {
			bgTasks += int(st.bgTasks)
		}
	}
	return running, bgTasks
}
