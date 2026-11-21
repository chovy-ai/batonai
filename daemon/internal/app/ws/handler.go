// Package ws adapts authenticated WebSocket frames to daemon transport contracts.
package ws

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"net"
	"net/http"
	"slices"
	"strings"
	"time"

	"github.com/gorilla/websocket"
	"google.golang.org/protobuf/encoding/protojson"
	"google.golang.org/protobuf/proto"

	"github.com/chovy-ai/batonai/daemon/internal/infra/auth"
	"github.com/chovy-ai/batonai/daemon/internal/infra/config"
	"github.com/chovy-ai/batonai/daemon/internal/infra/trace"
	"github.com/chovy-ai/batonai/daemon/internal/platform/native"
	"github.com/chovy-ai/batonai/daemon/internal/platform/stream"
	"github.com/chovy-ai/batonai/daemon/internal/platform/ticket"
	"github.com/chovy-ai/batonai/shared/errs"
	daemonv1 "github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1"
)

const (
	jsonProtocol    = "batonai.v1.json"
	protoProtocol   = "batonai.v1.proto"
	heartbeatPeriod = 15 * time.Second
	readTimeout     = 30 * time.Second
	writeTimeout    = 10 * time.Second
)

// Handler authenticates WebSocket clients and converts frames to domain messages.
type Handler struct {
	origins []string
	auth    auth.Middleware
	tickets ticket.Service
	hub     stream.Hub
	native  native.Requester
	logger  *slog.Logger
	tracer  trace.Tracer
	redact  *strings.Replacer
}

var _ http.Handler = (*Handler)(nil)

// New constructs the adapter without opening a socket.
func New(cfg config.Values, tickets ticket.Service, hub stream.Hub, native native.Requester, logger *slog.Logger, tracer trace.Tracer) *Handler {
	return &Handler{origins: cfg.AllowedOrigins(), auth: auth.New(cfg.Token(), logger), tickets: tickets, hub: hub, native: native, logger: logger.With("module", "ws"), tracer: tracer, redact: strings.NewReplacer(cfg.Token(), "[redacted]")}
}

// ServeHTTP upgrades and serves an authorized local stream until disconnect.
func (h *Handler) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	origins := r.Header.Values("Origin")
	originAllowed := len(origins) == 1 && slices.Contains(h.origins, origins[0])
	if len(origins) > 0 && !originAllowed {
		http.Error(w, "forbidden stream origin", http.StatusForbidden)
		return
	}
	protocols := websocket.Subprotocols(r)
	if !websocket.IsWebSocketUpgrade(r) || (!slices.Contains(protocols, jsonProtocol) && !slices.Contains(protocols, protoProtocol)) {
		http.Error(w, "unsupported stream upgrade", http.StatusBadRequest)
		return
	}
	tickets, hasTicket := r.URL.Query()["ticket"]
	audience := stream.Main
	if originAllowed {
		audience = stream.Renderer
		if len(r.Header.Values("Authorization")) != 0 || len(tickets) != 1 || !h.tickets.Consume(tickets[0]) {
			http.Error(w, "invalid stream ticket", http.StatusUnauthorized)
			return
		}
	} else if hasTicket || !h.auth.Authorized(r) {
		http.Error(w, "invalid stream authorization", http.StatusUnauthorized)
		return
	}
	upgrader := websocket.Upgrader{
		Subprotocols:     []string{protoProtocol, jsonProtocol},
		HandshakeTimeout: writeTimeout,
		CheckOrigin:      func(*http.Request) bool { return len(origins) == 0 || originAllowed },
	}
	conn, err := upgrader.Upgrade(w, r, nil)
	if err != nil {
		return
	}
	ctx, span := h.tracer.Start(r.Context(), "WebSocket /stream", r.Header)
	defer span.End()
	defer h.closeSocket(ctx, conn)
	c, err := h.hub.Connect(audience)
	if err != nil {
		return
	}
	defer c.Close()
	h.serveConnection(ctx, conn, audience, c)
}

func (h *Handler) serveConnection(ctx context.Context, conn *websocket.Conn, audience stream.Audience, c stream.Client) {
	h.logger.InfoContext(ctx, "WebSocket connected", "audience", audience)
	reason := "setup_failed"
	defer func() { h.logger.InfoContext(ctx, "WebSocket closed", "audience", audience, "reason", reason) }()
	kind := websocket.BinaryMessage
	if conn.Subprotocol() == jsonProtocol {
		kind = websocket.TextMessage
	}
	conn.SetReadLimit(1 << 20)
	if err := conn.SetReadDeadline(time.Now().Add(readTimeout)); err != nil {
		return
	}
	conn.SetPongHandler(func(string) error {
		if err := conn.SetReadDeadline(time.Now().Add(readTimeout)); err != nil {
			return fmt.Errorf("extend WebSocket read deadline: %w", err)
		}
		return nil
	})
	readerDone, writerDone := make(chan struct{}), make(chan struct{})
	go func() {
		defer close(writerDone)
		h.writeFrames(ctx, conn, kind, c, readerDone)
		h.closeSocket(ctx, conn)
	}()
	reason = h.readFrames(ctx, conn, kind, audience, c)
	close(readerDone)
	h.closeSocket(ctx, conn)
	<-writerDone
}

func (h *Handler) readFrames(ctx context.Context, conn *websocket.Conn, format int, audience stream.Audience, c stream.Client) string {
	for {
		kind, payload, err := conn.ReadMessage()
		if err != nil {
			return closeReason(err, c)
		}
		frame := &daemonv1.ClientFrame{}
		switch {
		case kind != format:
			err = errors.New("frame encoding does not match negotiated protocol")
		case kind == websocket.BinaryMessage:
			err = proto.Unmarshal(payload, frame)
		default:
			err = protojson.Unmarshal(payload, frame)
		}
		if err != nil {
			c.ReportError(errs.ErrInvalidArgument.Code(), "invalid stream frame")
			continue
		}
		h.handleClientFrame(ctx, frame, audience, c)
	}
}

func (h *Handler) handleClientFrame(ctx context.Context, frame *daemonv1.ClientFrame, audience stream.Audience, c stream.Client) {
	switch message := frame.GetKind().(type) {
	case *daemonv1.ClientFrame_Resume:
		c.Resume(message.Resume.GetAfterSeq())
	case *daemonv1.ClientFrame_Ack:
		c.Ack(message.Ack.GetSeq())
	case *daemonv1.ClientFrame_Subscribe:
		if audience == stream.Renderer {
			c.Subscribe(message.Subscribe.GetTopics())
		} else {
			c.ReportError(errs.ErrInvalidArgument.Code(), "subscriptions require a renderer stream")
		}
	case *daemonv1.ClientFrame_Unsubscribe:
		if audience == stream.Renderer {
			c.Unsubscribe(message.Unsubscribe.GetTopics())
		} else {
			c.ReportError(errs.ErrInvalidArgument.Code(), "subscriptions require a renderer stream")
		}
	case *daemonv1.ClientFrame_NativeResult:
		if audience == stream.Main && message.NativeResult.GetRequestId() != "" {
			result := message.NativeResult
			h.native.RecordResult(ctx, native.Result{ID: h.redact.Replace(result.GetRequestId()), Success: result.GetSuccess(), Msg: h.redact.Replace(result.GetMsg())})
		} else {
			c.ReportError(errs.ErrInvalidArgument.Code(), "invalid native result")
		}
	default:
		c.ReportError(errs.ErrInvalidArgument.Code(), "missing frame kind")
	}
}

func (h *Handler) writeFrames(ctx context.Context, conn *websocket.Conn, format int, c stream.Client, readerDone <-chan struct{}) {
	if err := writeHeartbeat(conn, format); err != nil {
		return
	}
	ticker := time.NewTicker(heartbeatPeriod)
	defer ticker.Stop()
	for {
		select {
		case <-readerDone:
			return
		case <-c.Done():
			h.writeClose(ctx, conn, c)
			return
		case <-ticker.C:
			if err := writeHeartbeat(conn, format); err != nil {
				return
			}
		case delivery := <-c.Deliveries():
			if !h.writeDelivery(ctx, conn, format, c, delivery) {
				return
			}
		}
	}
}

func (h *Handler) writeDelivery(ctx context.Context, conn *websocket.Conn, format int, c stream.Client, delivery stream.Delivery) bool {
	for _, frame := range delivery {
		select {
		case <-c.Done():
			h.writeClose(ctx, conn, c)
			return false
		default:
		}
		message, err := serverFrame(frame)
		if err != nil {
			h.logger.ErrorContext(ctx, "translate stream frame failed", "seq", frame.Seq, "error", err)
			continue
		}
		if err := writeFrame(conn, format, message); err != nil {
			return false
		}
	}
	return true
}

func closeReason(err error, c stream.Client) string {
	select {
	case <-c.Done():
		return fmt.Sprintf("local_close_%d", c.CloseCode())
	default:
	}
	if closeErr, ok := errors.AsType[*websocket.CloseError](err); ok {
		return fmt.Sprintf("peer_close_%d", closeErr.Code)
	}
	return "read_failed"
}

func (h *Handler) writeClose(ctx context.Context, conn *websocket.Conn, c stream.Client) {
	err := conn.WriteControl(websocket.CloseMessage, websocket.FormatCloseMessage(c.CloseCode(), ""), time.Now().Add(writeTimeout))
	if err != nil && !errors.Is(err, net.ErrClosed) && !errors.Is(err, websocket.ErrCloseSent) {
		h.logger.WarnContext(ctx, "send WebSocket close failed", "error", err)
	}
}

func (h *Handler) closeSocket(ctx context.Context, conn *websocket.Conn) {
	if err := conn.Close(); err != nil && !errors.Is(err, net.ErrClosed) {
		h.logger.WarnContext(ctx, "close WebSocket failed", "error", err)
	}
}

func writeHeartbeat(conn *websocket.Conn, format int) error {
	if err := conn.WriteControl(websocket.PingMessage, nil, time.Now().Add(writeTimeout)); err != nil {
		return fmt.Errorf("send WebSocket ping: %w", err)
	}
	return writeFrame(conn, format, &daemonv1.ServerFrame{Kind: &daemonv1.ServerFrame_Heartbeat{Heartbeat: &daemonv1.Heartbeat{}}})
}

func writeFrame(conn *websocket.Conn, format int, frame *daemonv1.ServerFrame) error {
	var data []byte
	var err error
	if format == websocket.TextMessage {
		data, err = (protojson.MarshalOptions{UseProtoNames: true}).Marshal(frame)
	} else {
		data, err = proto.Marshal(frame)
	}
	if err != nil {
		return fmt.Errorf("encode stream frame: %w", err)
	}
	if err := conn.SetWriteDeadline(time.Now().Add(writeTimeout)); err != nil {
		return fmt.Errorf("set WebSocket write deadline: %w", err)
	}
	if err := conn.WriteMessage(format, data); err != nil {
		return fmt.Errorf("send stream frame: %w", err)
	}
	return nil
}

func serverFrame(in stream.Frame) (*daemonv1.ServerFrame, error) {
	out := &daemonv1.ServerFrame{Seq: in.Seq}
	switch {
	case in.Event != nil:
		event := &daemonv1.Event{Topic: in.Event.Topic}
		if in.Payload != nil {
			payload, err := json.Marshal(in.Payload)
			if err != nil {
				return nil, fmt.Errorf("encode topic payload: %w", err)
			}
			event.Payload = string(payload)
		}
		out.Kind = &daemonv1.ServerFrame_Event{Event: event}
	case in.Subscribed != nil:
		out.Kind = &daemonv1.ServerFrame_Subscribed{Subscribed: &daemonv1.Subscribed{Topics: in.Subscribed}}
	case in.Payload != nil:
		request, ok := in.Payload.(native.Request)
		if !ok {
			return nil, fmt.Errorf("unsupported audience payload %T", in.Payload)
		}
		out.Kind = &daemonv1.ServerFrame_NativeRequest{NativeRequest: nativeRequest(&request)}
	case in.Resync:
		out.Kind = &daemonv1.ServerFrame_ResyncRequired{ResyncRequired: &daemonv1.ResyncRequired{}}
	case in.Error != nil:
		out.Kind = &daemonv1.ServerFrame_Error{Error: &daemonv1.StreamError{Code: in.Error.Code, Msg: in.Error.Msg}}
	default:
		return nil, errors.New("missing stream delivery kind")
	}
	return out, nil
}

func nativeRequest(in *native.Request) *daemonv1.NativeRequest {
	out := &daemonv1.NativeRequest{RequestId: in.ID}
	switch {
	case in.Notification != nil:
		value := in.Notification
		out.Operation = &daemonv1.NativeRequest_ShowNotification{ShowNotification: &daemonv1.ShowNotification{Title: value.Title, Body: value.Body, Destination: value.Destination}}
	case in.Badge != nil:
		out.Operation = &daemonv1.NativeRequest_SetBadge{SetBadge: &daemonv1.SetBadge{Count: in.Badge.Count}}
	case in.Tray != nil:
		out.Operation = &daemonv1.NativeRequest_SetTray{SetTray: &daemonv1.SetTray{Visible: in.Tray.Visible, Tooltip: in.Tray.Tooltip}}
	}
	return out
}
