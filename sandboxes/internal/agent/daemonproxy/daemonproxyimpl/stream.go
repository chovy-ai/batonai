package daemonproxyimpl

import (
	"context"
	"errors"
	"fmt"
	"net/http"
	"net/url"
	"slices"
	"strings"
	"sync"
	"time"

	"connectrpc.com/connect"
	"github.com/gorilla/websocket"

	"github.com/chovy-ai/batonai/sandboxes/internal/agent"
	"github.com/chovy-ai/batonai/sandboxes/internal/agent/daemonprocess"
	"github.com/chovy-ai/batonai/sandboxes/internal/runtime"
	"github.com/chovy-ai/batonai/shared/envelope"
	daemonv1 "github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1"
	"github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1/daemonv1connect"
)

const (
	wsJSONProtocol  = "batonai.v1.json"
	wsProtoProtocol = "batonai.v1.proto"
	wsHandshakeWait = 10 * time.Second
	wsWriteTimeout  = 10 * time.Second
	wsReadLimit     = 4 << 20
)

func (p *Proxy) serveStream(w http.ResponseWriter, r *http.Request) {
	if p.draining.Load() {
		writeJSONEnvelope(w, r, http.StatusServiceUnavailable, runtime.ErrDraining)
		return
	}
	inst := p.provider.Current()
	if inst == nil {
		writeJSONEnvelope(w, r, http.StatusServiceUnavailable, agent.ErrDaemonUnavailable)
		return
	}
	requested := requestedProtocols(r)
	if !websocket.IsWebSocketUpgrade(r) || len(requested) == 0 {
		http.Error(w, "unsupported stream upgrade", http.StatusBadRequest)
		return
	}

	ticket, err := issueDaemonStreamTicket(r.Context(), inst, r.Header)
	if err != nil {
		p.logger.WarnContext(r.Context(), "issue daemon stream ticket failed", "error", err)
		writeJSONEnvelope(w, r, http.StatusServiceUnavailable, agent.ErrDaemonUnavailable)
		return
	}
	daemonConn, err := dialDaemonBusinessStream(r.Context(), inst, ticket, requested, r.Header)
	if err != nil {
		p.logger.WarnContext(r.Context(), "dial daemon business stream failed", "error", err)
		writeJSONEnvelope(w, r, http.StatusServiceUnavailable, agent.ErrDaemonUnavailable)
		return
	}
	defer closeWS(daemonConn)

	negotiated := daemonConn.Subprotocol()
	upgrader := websocket.Upgrader{
		HandshakeTimeout: wsHandshakeWait,
		Subprotocols:     []string{negotiated},
		CheckOrigin:      func(*http.Request) bool { return true },
	}
	clientConn, err := upgrader.Upgrade(w, r, nil)
	if err != nil {
		return
	}
	defer closeWS(clientConn)

	p.activeStreams.Add(1)
	p.notifyActivity()
	defer func() {
		p.activeStreams.Add(-1)
		p.notifyActivity()
	}()

	relayWebSockets(clientConn, daemonConn)
}

func issueDaemonStreamTicket(ctx context.Context, inst *daemonprocess.Instance, inbound http.Header) (string, error) {
	client := daemonv1connect.NewDaemonServiceClient(
		inst.HTTPClient,
		inst.BaseURL,
		connect.WithProtoJSON(),
	)
	req := connect.NewRequest(&daemonv1.IssueStreamTicketRequest{})
	req.Header().Set("Authorization", "Bearer "+inst.Token)
	if tp := inbound.Get("Traceparent"); tp != "" {
		req.Header().Set("Traceparent", tp)
	}
	if tid := inbound.Get(envelope.TraceHeader); tid != "" {
		req.Header().Set(envelope.TraceHeader, tid)
	}
	res, err := client.IssueStreamTicket(ctx, req)
	if err != nil {
		return "", fmt.Errorf("request stream ticket: %w", err)
	}
	if res.Msg.GetCode() != 0 {
		return "", fmt.Errorf("daemon rejected ticket request: code=%d msg=%s", res.Msg.GetCode(), res.Msg.GetMsg())
	}
	ticket := res.Msg.GetData().GetTicket()
	if ticket == "" {
		return "", errors.New("daemon returned empty stream ticket")
	}
	return ticket, nil
}

func dialDaemonBusinessStream(
	ctx context.Context,
	inst *daemonprocess.Instance,
	ticket string,
	subprotocols []string,
	inbound http.Header,
) (*websocket.Conn, error) {
	dialer := websocket.Dialer{
		TLSClientConfig:  inst.TLSConfig.Clone(),
		HandshakeTimeout: wsHandshakeWait,
		Subprotocols:     subprotocols,
	}
	header := http.Header{
		"Origin": {inst.Origin},
	}
	if tp := inbound.Get("Traceparent"); tp != "" {
		header.Set("Traceparent", tp)
	}
	if tid := inbound.Get(envelope.TraceHeader); tid != "" {
		header.Set(envelope.TraceHeader, tid)
	}
	streamURL := inst.WSURL + "?ticket=" + url.QueryEscape(ticket)
	conn, res, err := dialer.DialContext(ctx, streamURL, header)
	if res != nil && res.Body != nil {
		if closeErr := res.Body.Close(); closeErr != nil && err == nil {
			err = closeErr
		}
	}
	if err != nil {
		return nil, fmt.Errorf("dial daemon stream: %w", err)
	}
	return conn, nil
}

func requestedProtocols(r *http.Request) []string {
	var out []string
	for _, proto := range websocket.Subprotocols(r) {
		if (proto == wsProtoProtocol || proto == wsJSONProtocol) && !slices.Contains(out, proto) {
			out = append(out, proto)
		}
	}
	return out
}

func relayWebSockets(clientConn, daemonConn *websocket.Conn) {
	clientConn.SetReadLimit(wsReadLimit)
	daemonConn.SetReadLimit(wsReadLimit)

	var clientWrite safeConn
	var daemonWrite safeConn

	// Forward pings transparently or respond with pong so daemon's 30s read deadline stays alive.
	daemonConn.SetPingHandler(func(appData string) error {
		return daemonWrite.withLock(func() error {
			return daemonConn.WriteControl(websocket.PongMessage, []byte(appData), time.Now().Add(wsWriteTimeout))
		})
	})
	clientConn.SetPingHandler(func(appData string) error {
		return clientWrite.withLock(func() error {
			return clientConn.WriteControl(websocket.PongMessage, []byte(appData), time.Now().Add(wsWriteTimeout))
		})
	})

	var once sync.Once
	stopBoth := func() {
		once.Do(func() {
			closeWS(clientConn)
			closeWS(daemonConn)
		})
	}

	var wg sync.WaitGroup
	wg.Go(func() {
		pumpDirection(clientConn, daemonConn, &daemonWrite)
		stopBoth()
	})
	wg.Go(func() {
		pumpDirection(daemonConn, clientConn, &clientWrite)
		stopBoth()
	})
	wg.Wait()
}

func pumpDirection(src, dst *websocket.Conn, dstLock *safeConn) {
	for {
		msgType, data, err := src.ReadMessage()
		if err != nil {
			propagateClose(err, dst, dstLock)
			return
		}
		writeErr := dstLock.withLock(func() error {
			if err := dst.SetWriteDeadline(time.Now().Add(wsWriteTimeout)); err != nil {
				return fmt.Errorf("set websocket write deadline: %w", err)
			}
			return dst.WriteMessage(msgType, data)
		})
		if writeErr != nil {
			return
		}
	}
}

func propagateClose(readErr error, dst *websocket.Conn, dstLock *safeConn) {
	closeErr, ok := errors.AsType[*websocket.CloseError](readErr)
	if !ok {
		return
	}
	code := closeErr.Code
	if code == websocket.CloseNoStatusReceived || code == websocket.CloseAbnormalClosure {
		return
	}
	payload := websocket.FormatCloseMessage(code, strings.TrimSpace(closeErr.Text))
	if err := dstLock.withLock(func() error {
		return dst.WriteControl(websocket.CloseMessage, payload, time.Now().Add(wsWriteTimeout))
	}); err != nil {
		return
	}
}

func closeWS(conn *websocket.Conn) {
	if conn == nil {
		return
	}
	if err := conn.Close(); err != nil {
		return
	}
}
