package sandboxserver

import (
	"context"
	"fmt"
	"maps"
	"net/http"
	"strings"
	"time"

	"connectrpc.com/connect"
	"github.com/gorilla/websocket"

	"github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1/daemonv1connect"
	sandboxv1 "github.com/chovy-ai/batonai/shared/gen/batonai/sandbox/v1"
	"github.com/chovy-ai/batonai/shared/gen/batonai/sandbox/v1/sandboxv1connect"
)

// Agent37KeyHeader is the edge authentication header required by Agent37 instance URLs.
const Agent37KeyHeader = "X-Agent37-Key"

// ControlClientOption customizes a ControlClient.
type ControlClientOption func(*ControlClient)

// WithExtraHeader adds an HTTP header sent on every Connect RPC and WebSocket handshake
// (for example, a cloud provider edge authentication header).
func WithExtraHeader(name, value string) ControlClientOption {
	return func(c *ControlClient) {
		name = strings.TrimSpace(name)
		value = strings.TrimSpace(value)
		if name == "" || value == "" {
			return
		}
		if c.extraHeaders == nil {
			c.extraHeaders = make(http.Header)
		}
		c.extraHeaders.Set(name, value)
	}
}

// WithAgent37Key configures the X-Agent37-Key header for Agent37 instance URLs.
func WithAgent37Key(apiKey string) ControlClientOption {
	return WithExtraHeader(Agent37KeyHeader, apiKey)
}

// ControlClient calls a sandbox's SandboxService and proxied daemon routes using BATONAI_SANDBOX_CONTROL_KEY.
type ControlClient struct {
	baseURL      string
	controlKey   string
	extraHeaders http.Header
	httpClient   *http.Client
	sandbox      sandboxv1connect.SandboxServiceClient
}

// NewControlClient constructs a client targeting a running sandbox HTTP URL.
func NewControlClient(baseURL, controlKey string, opts ...ControlClientOption) *ControlClient {
	baseURL = strings.TrimRight(baseURL, "/")
	c := &ControlClient{
		baseURL:    baseURL,
		controlKey: controlKey,
		httpClient: &http.Client{Timeout: 15 * time.Second},
	}
	for _, opt := range opts {
		if opt != nil {
			opt(c)
		}
	}
	authOpt := connect.WithInterceptors(headerInterceptor(c.controlKey, c.extraHeaders))
	c.sandbox = sandboxv1connect.NewSandboxServiceClient(c.httpClient, baseURL, connect.WithProtoJSON(), authOpt)
	return c
}

// GetStatus invokes SandboxService.GetStatus.
func (c *ControlClient) GetStatus(ctx context.Context) (*sandboxv1.GetStatusResponse, error) {
	res, err := c.sandbox.GetStatus(ctx, connect.NewRequest(&sandboxv1.GetStatusRequest{}))
	if err != nil {
		return nil, fmt.Errorf("call SandboxService.GetStatus: %w", err)
	}
	return res.Msg, nil
}

// Drain invokes SandboxService.Drain.
func (c *ControlClient) Drain(ctx context.Context) (*sandboxv1.DrainResponse, error) {
	res, err := c.sandbox.Drain(ctx, connect.NewRequest(&sandboxv1.DrainRequest{}))
	if err != nil {
		return nil, fmt.Errorf("call SandboxService.Drain: %w", err)
	}
	return res.Msg, nil
}

// Shutdown invokes SandboxService.Shutdown.
func (c *ControlClient) Shutdown(ctx context.Context) (*sandboxv1.ShutdownResponse, error) {
	res, err := c.sandbox.Shutdown(ctx, connect.NewRequest(&sandboxv1.ShutdownRequest{}))
	if err != nil {
		return nil, fmt.Errorf("call SandboxService.Shutdown: %w", err)
	}
	return res.Msg, nil
}

// DaemonBaseURL returns the base URL of the proxied daemon endpoint (<sandboxURL>/agent/v1/daemon).
func (c *ControlClient) DaemonBaseURL() string {
	return c.baseURL + "/agent/v1/daemon"
}

// DaemonService returns a Connect client targeting the proxied DaemonService.
func (c *ControlClient) DaemonService() daemonv1connect.DaemonServiceClient {
	return daemonv1connect.NewDaemonServiceClient(
		c.httpClient,
		c.DaemonBaseURL(),
		connect.WithProtoJSON(),
		connect.WithInterceptors(headerInterceptor(c.controlKey, c.extraHeaders)),
	)
}

// ConversationService returns a Connect client targeting the proxied AgentConversationService.
func (c *ControlClient) ConversationService() daemonv1connect.AgentConversationServiceClient {
	return daemonv1connect.NewAgentConversationServiceClient(
		c.httpClient,
		c.DaemonBaseURL(),
		connect.WithProtoJSON(),
		connect.WithInterceptors(headerInterceptor(c.controlKey, c.extraHeaders)),
	)
}

// DialDaemonStream opens a proxied business /stream WebSocket connection to the sandbox.
func (c *ControlClient) DialDaemonStream(ctx context.Context, subprotocol string) (*websocket.Conn, *http.Response, error) {
	if subprotocol == "" {
		subprotocol = "batonai.v1.json"
	}
	wsURL := strings.Replace(c.DaemonBaseURL(), "http://", "ws://", 1)
	wsURL = strings.Replace(wsURL, "https://", "wss://", 1) + "/stream"
	dialer := websocket.Dialer{
		HandshakeTimeout: 10 * time.Second,
		Subprotocols:     []string{subprotocol},
	}
	header := http.Header{
		"Authorization": {"Bearer " + c.controlKey},
	}
	for name, values := range c.extraHeaders {
		header[name] = append([]string(nil), values...)
	}
	conn, res, err := dialer.DialContext(ctx, wsURL, header)
	if err != nil {
		return nil, res, fmt.Errorf("dial proxied daemon stream: %w", err)
	}
	return conn, res, nil
}

func headerInterceptor(token string, extra http.Header) connect.UnaryInterceptorFunc {
	cloned := make(http.Header, len(extra))
	maps.Copy(cloned, extra)
	return func(next connect.UnaryFunc) connect.UnaryFunc {
		return func(ctx context.Context, req connect.AnyRequest) (connect.AnyResponse, error) {
			req.Header().Set("Authorization", "Bearer "+token)
			for name, values := range cloned {
				for _, v := range values {
					req.Header().Set(name, v)
				}
			}
			return next(ctx, req)
		}
	}
}
