package daemonapi

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net"
	"net/http"
	"net/url"
	"syscall"
	"time"

	"github.com/gorilla/websocket"
	"google.golang.org/protobuf/encoding/protojson"

	daemon "github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1"
)

// ErrStreamDisconnected indicates a recoverable stream read failure.
var ErrStreamDisconnected = errors.New("daemon stream disconnected")

// Watch follows the renderer or native stream, resuming by sequence after disconnects.
func (c *Client) Watch(ctx context.Context, main bool, topics []string, receive func(*daemon.ServerFrame) error) error {
	var after uint64
	for {
		err := c.watchConnection(ctx, main, topics, &after, receive)
		if err != nil && !errors.Is(err, ErrStreamDisconnected) {
			return err
		}
		timer := time.NewTimer(250 * time.Millisecond)
		select {
		case <-ctx.Done():
			timer.Stop()
			return nil
		case <-timer.C:
		}
	}
}

func (c *Client) watchConnection(ctx context.Context, main bool, topics []string, after *uint64, receive func(*daemon.ServerFrame) error) (err error) {
	addr, headers, err := c.streamCredentials(ctx, main)
	if err != nil {
		return err
	}
	dial := websocket.Dialer{TLSClientConfig: c.tls, Subprotocols: []string{"batonai.v1.json"}, HandshakeTimeout: 5 * time.Second}
	conn, res, err := dial.DialContext(ctx, addr, headers)
	if err != nil {
		if res != nil {
			err = errors.Join(err, res.Body.Close())
		}
		return fmt.Errorf("connect daemon stream: %w", err)
	}
	closed := make(chan error, 1)
	ctxClose := context.AfterFunc(ctx, func() { closed <- closeStream(conn) })
	defer func() {
		if ctxClose() {
			err = errors.Join(err, closeStream(conn))
		} else {
			err = errors.Join(err, <-closed)
		}
	}()
	if len(topics) != 0 {
		if err := sendFrame(conn, &daemon.ClientFrame{Kind: &daemon.ClientFrame_Subscribe{Subscribe: &daemon.Subscribe{Topics: topics}}}); err != nil {
			return err
		}
	}
	if err := resume(conn, *after); err != nil {
		return err
	}
	return receiveFrames(conn, after, receive)
}

func closeStream(conn *websocket.Conn) error {
	if err := conn.Close(); err != nil && !errors.Is(err, net.ErrClosed) && !errors.Is(err, syscall.EPIPE) {
		return fmt.Errorf("close daemon stream: %w", err)
	}
	return nil
}

func (c *Client) streamCredentials(ctx context.Context, main bool) (string, http.Header, error) {
	if main {
		return c.endpoint.WSURL, http.Header{"Authorization": {"Bearer " + c.endpoint.Token}}, nil
	}
	data, _, err := c.Call(ctx, "IssueStreamTicket", "{}")
	if err != nil {
		return "", nil, fmt.Errorf("issue tool stream ticket: %w", err)
	}
	var ticket struct{ Data struct{ Ticket string } }
	if err := json.Unmarshal(data, &ticket); err != nil {
		return "", nil, fmt.Errorf("decode tool stream ticket: %w", err)
	}
	if ticket.Data.Ticket == "" {
		return "", nil, errors.New("invalid tool stream ticket")
	}
	return c.endpoint.WSURL + "?ticket=" + url.QueryEscape(ticket.Data.Ticket), http.Header{"Origin": {c.endpoint.ToolOrigin}}, nil
}

func receiveFrames(conn *websocket.Conn, after *uint64, receive func(*daemon.ServerFrame) error) error {
	conn.SetReadLimit(1 << 20)
	for {
		_, data, err := conn.ReadMessage()
		if err != nil {
			return fmt.Errorf("read daemon stream frame: %w", errors.Join(ErrStreamDisconnected, err))
		}
		frame := &daemon.ServerFrame{}
		if err := protojson.Unmarshal(data, frame); err != nil {
			return fmt.Errorf("decode daemon stream frame: %w", err)
		}
		if frame.GetHeartbeat() != nil {
			continue
		}
		if err := receive(frame); err != nil {
			return fmt.Errorf("consume daemon stream frame: %w", err)
		}
		if seq := frame.GetSeq(); seq != 0 || frame.GetResyncRequired() != nil {
			*after = seq
			if err := advance(conn, frame); err != nil {
				return err
			}
		}
	}
}

func advance(conn *websocket.Conn, frame *daemon.ServerFrame) error {
	if frame.GetResyncRequired() != nil {
		return resume(conn, frame.GetSeq())
	}
	return sendFrame(conn, &daemon.ClientFrame{Kind: &daemon.ClientFrame_Ack{Ack: &daemon.Ack{Seq: frame.GetSeq()}}})
}

func resume(conn *websocket.Conn, after uint64) error {
	return sendFrame(conn, &daemon.ClientFrame{Kind: &daemon.ClientFrame_Resume{Resume: &daemon.Resume{AfterSeq: after}}})
}

func sendFrame(conn *websocket.Conn, frame *daemon.ClientFrame) error {
	data, err := (protojson.MarshalOptions{UseProtoNames: true}).Marshal(frame)
	if err != nil {
		return fmt.Errorf("encode client stream frame: %w", err)
	}
	if err := conn.WriteMessage(websocket.TextMessage, data); err != nil {
		return fmt.Errorf("send client stream frame: %w", err)
	}
	return nil
}
