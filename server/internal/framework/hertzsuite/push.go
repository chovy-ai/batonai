package hertzsuite

import (
	"context"
	"encoding/json"
	"net/http"
	"time"

	"github.com/cloudwego/hertz/pkg/app"
	"github.com/hertz-contrib/websocket"

	"github.com/chovy-ai/batonai/server/internal/framework/principal"
	"github.com/chovy-ai/batonai/server/internal/framework/trace"
)

const pushPingInterval = 20 * time.Second

// PushHint tells a client to catch up on durable conversation events via seq (C10, §7.4).
type PushHint struct {
	ConversationID string `json:"conversation_id"`
	Seq            int64  `json:"seq"`
}

// PushDelta streams live in-progress item updates with UTF-16 offsets (C10, §7.4).
type PushDelta struct {
	ConversationID string `json:"conversation_id"`
	ItemID         string `json:"item_id"`
	Op             string `json:"op"`              // "append" or "replace"
	Field          string `json:"field,omitempty"` // "text" or "output" (for append)
	Content        string `json:"content,omitempty"`
	Offset         int    `json:"offset,omitempty"` // UTF-16 code units before append
	ItemJSON       string `json:"item_json,omitempty"`
}

// PushMessage is one JSON WebSocket push frame sent from gateway to connected clients.
type PushMessage struct {
	Type  string     `json:"type"` // "hint" or "delta"
	Hint  *PushHint  `json:"hint,omitempty"`
	Delta *PushDelta `json:"delta,omitempty"`
}

// PushSubscriber delivers workspace-scoped push messages (backed by Redis Pub/Sub).
type PushSubscriber interface {
	Subscribe(ctx context.Context, workspaceID string) (<-chan PushMessage, func(), error)
}

// MountPush registers the client WebSocket push endpoint (e.g. /v1/stream).
func (s *Server) MountPush(path string, sub PushSubscriber) {
	upgrader := websocket.HertzUpgrader{
		CheckOrigin: func(*app.RequestContext) bool { return true },
	}
	s.hertz.GET(path, func(ctx context.Context, c *app.RequestContext) {
		workspaceID := resolvePushWorkspace(ctx, c)
		if workspaceID == "" {
			c.SetStatusCode(http.StatusUnauthorized)
			return
		}
		if err := upgrader.Upgrade(c, func(conn *websocket.Conn) {
			s.servePushConn(ctx, conn, sub, workspaceID)
		}); err != nil {
			s.logger.WarnContext(ctx, "upgrade push websocket failed", "path", path, "error", err, "trace_id", trace.ID(ctx))
			c.SetStatusCode(http.StatusBadRequest)
		}
	})
}

func resolvePushWorkspace(ctx context.Context, c *app.RequestContext) string {
	if p, ok := principal.FromContext(ctx); ok && p.WorkspaceID != "" {
		return p.WorkspaceID
	}
	return c.Query("workspace_id")
}

func (s *Server) servePushConn(ctx context.Context, conn *websocket.Conn, sub PushSubscriber, workspaceID string) {
	defer func() {
		if err := conn.Close(); err != nil {
			s.logger.DebugContext(ctx, "close push websocket", "error", err)
		}
	}()
	msgCh, unsubscribe, err := sub.Subscribe(ctx, workspaceID)
	if err != nil {
		s.logger.WarnContext(ctx, "subscribe workspace push failed", "workspace_id", workspaceID, "error", err)
		return
	}
	defer unsubscribe()

	done := make(chan struct{})
	go func() {
		defer close(done)
		for {
			if _, _, readErr := conn.ReadMessage(); readErr != nil {
				return
			}
		}
	}()

	ticker := time.NewTicker(pushPingInterval)
	defer ticker.Stop()

	for {
		select {
		case <-ctx.Done():
			return
		case <-done:
			return
		case <-ticker.C:
			if conn.WriteControl(websocket.PingMessage, nil, time.Now().Add(uplinkWriteTimeout)) != nil {
				return
			}
		case msg, ok := <-msgCh:
			if !ok || !writePushMessage(conn, &msg) {
				return
			}
		}
	}
}

func writePushMessage(conn *websocket.Conn, msg *PushMessage) bool {
	raw, err := json.Marshal(msg)
	if err != nil {
		return true
	}
	if err := conn.SetWriteDeadline(time.Now().Add(uplinkWriteTimeout)); err != nil {
		return false
	}
	return conn.WriteMessage(websocket.TextMessage, raw) == nil
}
