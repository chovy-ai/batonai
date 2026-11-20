package main

import (
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/gorilla/websocket"
	"google.golang.org/protobuf/encoding/protojson"

	"github.com/chovy-ai/batonai/daemon/internal/app/ws"
	"github.com/chovy-ai/batonai/daemon/internal/infra/clock"
	"github.com/chovy-ai/batonai/daemon/internal/infra/config"
	"github.com/chovy-ai/batonai/daemon/internal/infra/trace"
	"github.com/chovy-ai/batonai/daemon/internal/platform/native"
	"github.com/chovy-ai/batonai/daemon/internal/platform/native/nativeimpl"
	"github.com/chovy-ai/batonai/daemon/internal/platform/stream/streamimpl"
	"github.com/chovy-ai/batonai/daemon/internal/platform/ticket/ticketimpl"
	daemonv1 "github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1"
)

// A daemon module's notification request reaches the main process's stream connection as a
// native_request frame (stage 12.4 acceptance).
func TestNotificationReachesMainProcessStream(t *testing.T) {
	t.Parallel()
	const token = "native-test-token"
	flags, err := config.ParseFlags([]string{"--allowed-origin=app://batonai"})
	if err != nil {
		t.Fatal(err)
	}
	cfg, err := config.Resolve(flags, token, "tls", nil)
	if err != nil {
		t.Fatal(err)
	}
	logger := slog.New(slog.DiscardHandler)
	hub := streamimpl.New(clock.System{}, logger)
	t.Cleanup(hub.Close)
	requester := nativeimpl.New(hub, logger)
	server := httptest.NewServer(ws.New(cfg, ticketimpl.New(clock.System{}, logger), hub, requester, logger, trace.New()))
	t.Cleanup(server.Close)
	conn := dialMainStream(t, "ws"+strings.TrimPrefix(server.URL, "http")+"/stream", token)
	request := native.Request{ID: "notify-1", Notification: &native.Notification{Title: "Done", Body: "Saved", Destination: "task"}}
	if err := requester.Request(t.Context(), request); err != nil {
		t.Fatal(err)
	}
	got := readNativeRequest(t, conn)
	shown := got.GetShowNotification()
	if got.GetRequestId() != "notify-1" || shown.GetTitle() != "Done" || shown.GetBody() != "Saved" || shown.GetDestination() != "task" {
		t.Fatalf("unexpected native request %v", got)
	}
}

// dialMainStream connects as the main process and resumes from the start of the stream.
func dialMainStream(t *testing.T, url, token string) *websocket.Conn {
	t.Helper()
	dialer := websocket.Dialer{Subprotocols: []string{"batonai.v1.json"}, HandshakeTimeout: time.Second}
	conn, res, err := dialer.DialContext(t.Context(), url, http.Header{"Authorization": {"Bearer " + token}})
	if err != nil {
		t.Fatal(err)
	}
	if err := res.Body.Close(); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		if err := conn.Close(); err != nil {
			t.Error(err)
		}
	})
	resume, err := protojson.Marshal(&daemonv1.ClientFrame{Kind: &daemonv1.ClientFrame_Resume{Resume: &daemonv1.Resume{}}})
	if err != nil {
		t.Fatal(err)
	}
	if err := conn.WriteMessage(websocket.TextMessage, resume); err != nil {
		t.Fatal(err)
	}
	return conn
}

// readNativeRequest skips heartbeats until a native request frame arrives.
func readNativeRequest(t *testing.T, conn *websocket.Conn) *daemonv1.NativeRequest {
	t.Helper()
	if err := conn.SetReadDeadline(time.Now().Add(5 * time.Second)); err != nil {
		t.Fatal(err)
	}
	for {
		_, data, err := conn.ReadMessage()
		if err != nil {
			t.Fatalf("no native request frame: %v", err)
		}
		var frame daemonv1.ServerFrame
		if err := protojson.Unmarshal(data, &frame); err != nil {
			t.Fatal(err)
		}
		if got := frame.GetNativeRequest(); got != nil {
			return got
		}
	}
}
