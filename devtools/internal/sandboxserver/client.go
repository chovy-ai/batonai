package sandboxserver

import (
	"context"
	"fmt"
	"net/http"
	"strings"
	"time"

	"connectrpc.com/connect"
	"github.com/gorilla/websocket"

	"github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1/daemonv1connect"
	sandboxv1 "github.com/chovy-ai/batonai/shared/gen/batonai/sandbox/v1"
	"github.com/chovy-ai/batonai/shared/gen/batonai/sandbox/v1/sandboxv1connect"
)

// ControlClient calls a sandbox's SandboxService and proxied daemon routes using BATONAI_SANDBOX_CONTROL_KEY.
type ControlClient struct {
	baseURL    string
	controlKey string
	httpClient *http.Client
	sandbox    sandboxv1connect.SandboxServiceClient
}

// NewControlClient constructs a client targeting a running sandbox HTTP URL.
func NewControlClient(baseURL, controlKey string) *ControlClient {
	baseURL = strings.TrimRight(baseURL, "/")
	httpClient := &http.Client{Timeout: 15 * time.Second}
	authOpt := connect.WithInterceptors(bearerInterceptor(controlKey))
	return &ControlClient{
		baseURL:    baseURL,
		controlKey: controlKey,
		httpClient: httpClient,
		sandbox:    sandboxv1connect.NewSandboxServiceClient(httpClient, baseURL, connect.WithProtoJSON(), authOpt),
	}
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
		connect.WithInterceptors(bearerInterceptor(c.controlKey)),
	)
}

// ConversationService returns a Connect client targeting the proxied AgentConversationService.
func (c *ControlClient) ConversationService() daemonv1connect.AgentConversationServiceClient {
	return daemonv1connect.NewAgentConversationServiceClient(
		c.httpClient,
		c.DaemonBaseURL(),
		connect.WithProtoJSON(),
		connect.WithInterceptors(bearerInterceptor(c.controlKey)),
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
	conn, res, err := dialer.DialContext(ctx, wsURL, header)
	if err != nil {
		return nil, res, fmt.Errorf("dial proxied daemon stream: %w", err)
	}
	return conn, res, nil
}

func bearerInterceptor(token string) connect.UnaryInterceptorFunc {
	return func(next connect.UnaryFunc) connect.UnaryFunc {
		return func(ctx context.Context, req connect.AnyRequest) (connect.AnyResponse, error) {
			req.Header().Set("Authorization", "Bearer "+token)
			return next(ctx, req)
		}
	}
}
