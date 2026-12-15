// Package sandboxapi adapts Connect RPC calls from core/modules/sandbox to a running sandbox's
// SandboxService, AgentCommandService, the executor's read-only queries and ProviderAuthService (docs/server-design.md S25).
package sandboxapi

import (
	"context"
	"fmt"
	"net/http"
	"strings"
	"time"

	"connectrpc.com/connect"

	"github.com/chovy-ai/batonai/server/internal/core/modules/sandbox/contract"
	"github.com/chovy-ai/batonai/server/internal/core/modules/sandbox/internal/biz"
	executorv1 "github.com/chovy-ai/batonai/shared/gen/batonai/executor/v1"
	"github.com/chovy-ai/batonai/shared/gen/batonai/executor/v1/executorv1connect"
	agentsandboxv1 "github.com/chovy-ai/batonai/shared/gen/batonai/sandbox/agent/v1"
	"github.com/chovy-ai/batonai/shared/gen/batonai/sandbox/agent/v1/agentsandboxv1connect"
	sandboxv1 "github.com/chovy-ai/batonai/shared/gen/batonai/sandbox/v1"
	"github.com/chovy-ai/batonai/shared/gen/batonai/sandbox/v1/sandboxv1connect"
)

const (
	executorProxyPath         = "/agent/v1/daemon"
	codeUnknownNativeSession  = 217001
	defaultSandboxCallTimeout = 30 * time.Second
)

// Client implements biz.SandboxClient over Connect ProtoJSON with dual-header authentication
// (`Authorization: Bearer <control_key>` plus optional `X-Agent37-Key`).
type Client struct {
	httpClient *http.Client
	agent37Key string
}

var _ biz.SandboxClient = (*Client)(nil)

// New constructs a sandbox Connect client.
func New(httpClient *http.Client, agent37Key string) *Client {
	if httpClient == nil {
		httpClient = &http.Client{Timeout: defaultSandboxCallTimeout}
	}
	return &Client{httpClient: httpClient, agent37Key: agent37Key}
}

// Drain calls SandboxService.Drain on the sandbox.
func (c *Client) Drain(ctx context.Context, endpointURL, controlKey string) error {
	cli := sandboxv1connect.NewSandboxServiceClient(c.httpClient, strings.TrimRight(endpointURL, "/"), connect.WithProtoJSON())
	req := c.prepare(connect.NewRequest(&sandboxv1.DrainRequest{}), controlKey)
	res, err := cli.Drain(ctx, req)
	if err != nil {
		return fmt.Errorf("call sandbox Drain: %w", contract.ErrSandboxUnavailable)
	}
	return checkEnvelope(res.Msg.GetCode(), res.Msg.GetMsg(), "drain")
}

// Shutdown calls SandboxService.Shutdown on the sandbox.
func (c *Client) Shutdown(ctx context.Context, endpointURL, controlKey string) error {
	cli := sandboxv1connect.NewSandboxServiceClient(c.httpClient, strings.TrimRight(endpointURL, "/"), connect.WithProtoJSON())
	req := c.prepare(connect.NewRequest(&sandboxv1.ShutdownRequest{}), controlKey)
	res, err := cli.Shutdown(ctx, req)
	if err != nil {
		return fmt.Errorf("call sandbox Shutdown: %w", contract.ErrSandboxUnavailable)
	}
	return checkEnvelope(res.Msg.GetCode(), res.Msg.GetMsg(), "shutdown")
}

// DeliverCommands calls AgentCommandService.DeliverCommands on the sandbox (C22).
func (c *Client) DeliverCommands(ctx context.Context, endpointURL, controlKey string, cmds []contract.Command) ([]string, error) {
	cli := agentsandboxv1connect.NewAgentCommandServiceClient(c.httpClient, strings.TrimRight(endpointURL, "/"), connect.WithProtoJSON())
	in := make([]*agentsandboxv1.Command, 0, len(cmds))
	for i := range cmds {
		cmd := &cmds[i]
		in = append(in, &agentsandboxv1.Command{
			Id:              cmd.ID,
			ConversationId:  cmd.ConversationID,
			Seq:             cmd.Seq,
			Kind:            cmd.Kind,
			TurnId:          cmd.TurnID,
			NativeSessionId: cmd.NativeSessionID,
			Payload:         cmd.Payload,
		})
	}
	res, err := cli.DeliverCommands(ctx, c.prepare(connect.NewRequest(&agentsandboxv1.DeliverCommandsRequest{Commands: in}), controlKey))
	if err != nil {
		return nil, fmt.Errorf("call sandbox DeliverCommands: %w", contract.ErrSandboxUnavailable)
	}
	if err := checkEnvelope(res.Msg.GetCode(), res.Msg.GetMsg(), "deliver_commands"); err != nil {
		return nil, err
	}
	return res.Msg.GetData().GetStoredIds(), nil
}

// GenerateTitle calls ExecutorService.GenerateTitle via the sandbox proxy.
func (c *Client) GenerateTitle(ctx context.Context, endpointURL, controlKey, provider, model, text string) (string, error) {
	cli := c.executorClient(endpointURL)
	req := c.prepare(connect.NewRequest(&executorv1.GenerateTitleRequest{
		Provider: provider,
		Model:    model,
		Text:     text,
	}), controlKey)
	res, err := cli.GenerateTitle(ctx, req)
	if err != nil {
		return "", fmt.Errorf("call executor GenerateTitle: %w", contract.ErrSandboxUnavailable)
	}
	if err := checkEnvelope(res.Msg.GetCode(), res.Msg.GetMsg(), "generate_title"); err != nil {
		return "", err
	}
	return res.Msg.GetData().GetTitle(), nil
}

// GetProviderAuthStatus calls ProviderAuthService.GetAuthStatus via the sandbox proxy.
func (c *Client) GetProviderAuthStatus(ctx context.Context, endpointURL, controlKey, provider string) ([]contract.ProviderAccount, error) {
	cli := c.authClient(endpointURL)
	req := c.prepare(connect.NewRequest(&executorv1.GetAuthStatusRequest{Provider: provider}), controlKey)
	res, err := cli.GetAuthStatus(ctx, req)
	if err != nil {
		return nil, fmt.Errorf("call provider auth status: %w", contract.ErrSandboxUnavailable)
	}
	if err := checkEnvelope(res.Msg.GetCode(), res.Msg.GetMsg(), "get_auth_status"); err != nil {
		return nil, err
	}
	in := res.Msg.GetData().GetAccounts()
	out := make([]contract.ProviderAccount, 0, len(in))
	for _, a := range in {
		out = append(out, contract.ProviderAccount{
			Provider: a.GetProvider(),
			LoggedIn: a.GetLoggedIn(),
			Account:  a.GetAccount(),
			Detail:   a.GetDetail(),
		})
	}
	return out, nil
}

// StartProviderLogin calls ProviderAuthService.StartLogin via the sandbox proxy.
func (c *Client) StartProviderLogin(ctx context.Context, endpointURL, controlKey, provider string) (contract.ProviderLoginSession, error) {
	cli := c.authClient(endpointURL)
	req := c.prepare(connect.NewRequest(&executorv1.StartLoginRequest{Provider: provider}), controlKey)
	res, err := cli.StartLogin(ctx, req)
	if err != nil {
		return contract.ProviderLoginSession{}, fmt.Errorf("call provider start login: %w", contract.ErrSandboxUnavailable)
	}
	if err := checkEnvelope(res.Msg.GetCode(), res.Msg.GetMsg(), "start_login"); err != nil {
		return contract.ProviderLoginSession{}, err
	}
	return fromProtoLoginSession(res.Msg.GetData().GetSession()), nil
}

// GetProviderLoginSession calls ProviderAuthService.GetLoginSession via the sandbox proxy.
func (c *Client) GetProviderLoginSession(ctx context.Context, endpointURL, controlKey, loginID string) (contract.ProviderLoginSession, error) {
	cli := c.authClient(endpointURL)
	req := c.prepare(connect.NewRequest(&executorv1.GetLoginSessionRequest{LoginId: loginID}), controlKey)
	res, err := cli.GetLoginSession(ctx, req)
	if err != nil {
		return contract.ProviderLoginSession{}, fmt.Errorf("call provider get login session: %w", contract.ErrSandboxUnavailable)
	}
	if err := checkEnvelope(res.Msg.GetCode(), res.Msg.GetMsg(), "get_login_session"); err != nil {
		return contract.ProviderLoginSession{}, err
	}
	return fromProtoLoginSession(res.Msg.GetData().GetSession()), nil
}

// SubmitProviderAuthCode calls ProviderAuthService.SubmitAuthCode via the sandbox proxy.
func (c *Client) SubmitProviderAuthCode(ctx context.Context, endpointURL, controlKey, loginID, code string) (contract.ProviderLoginSession, error) {
	cli := c.authClient(endpointURL)
	req := c.prepare(connect.NewRequest(&executorv1.SubmitAuthCodeRequest{LoginId: loginID, Code: code}), controlKey)
	res, err := cli.SubmitAuthCode(ctx, req)
	if err != nil {
		return contract.ProviderLoginSession{}, fmt.Errorf("call provider submit auth code: %w", contract.ErrSandboxUnavailable)
	}
	if err := checkEnvelope(res.Msg.GetCode(), res.Msg.GetMsg(), "submit_auth_code"); err != nil {
		return contract.ProviderLoginSession{}, err
	}
	return fromProtoLoginSession(res.Msg.GetData().GetSession()), nil
}

// CancelProviderLogin calls ProviderAuthService.CancelLogin via the sandbox proxy.
func (c *Client) CancelProviderLogin(ctx context.Context, endpointURL, controlKey, loginID string) (contract.ProviderLoginSession, error) {
	cli := c.authClient(endpointURL)
	req := c.prepare(connect.NewRequest(&executorv1.CancelLoginRequest{LoginId: loginID}), controlKey)
	res, err := cli.CancelLogin(ctx, req)
	if err != nil {
		return contract.ProviderLoginSession{}, fmt.Errorf("call provider cancel login: %w", contract.ErrSandboxUnavailable)
	}
	if err := checkEnvelope(res.Msg.GetCode(), res.Msg.GetMsg(), "cancel_login"); err != nil {
		return contract.ProviderLoginSession{}, err
	}
	return fromProtoLoginSession(res.Msg.GetData().GetSession()), nil
}

// LogoutProvider calls ProviderAuthService.Logout via the sandbox proxy.
func (c *Client) LogoutProvider(ctx context.Context, endpointURL, controlKey, provider string) error {
	cli := c.authClient(endpointURL)
	req := c.prepare(connect.NewRequest(&executorv1.LogoutRequest{Provider: provider}), controlKey)
	res, err := cli.Logout(ctx, req)
	if err != nil {
		return fmt.Errorf("call provider logout: %w", contract.ErrSandboxUnavailable)
	}
	return checkEnvelope(res.Msg.GetCode(), res.Msg.GetMsg(), "logout")
}

func (c *Client) executorClient(endpointURL string) executorv1connect.ExecutorServiceClient {
	return executorv1connect.NewExecutorServiceClient(
		c.httpClient,
		strings.TrimRight(endpointURL, "/")+executorProxyPath,
		connect.WithProtoJSON(),
	)
}

func (c *Client) authClient(endpointURL string) executorv1connect.ProviderAuthServiceClient {
	return executorv1connect.NewProviderAuthServiceClient(
		c.httpClient,
		strings.TrimRight(endpointURL, "/")+executorProxyPath,
		connect.WithProtoJSON(),
	)
}

func (c *Client) prepare[T any](req *connect.Request[T], controlKey string) *connect.Request[T] {
	req.Header().Set("Authorization", "Bearer "+controlKey)
	if c.agent37Key != "" {
		req.Header().Set("X-Agent37-Key", c.agent37Key)
	}
	return req
}

func checkEnvelope(code int32, msg, op string) error {
	if code == 0 {
		return nil
	}
	if code == codeUnknownNativeSession {
		return fmt.Errorf("executor %s: %w", op, contract.ErrUnknownNative)
	}
	return fmt.Errorf("executor %s failed (code=%d): %s: %w", op, code, msg, contract.ErrSandboxUnavailable)
}

func fromProtoLoginSession(p *executorv1.ProviderLoginSession) contract.ProviderLoginSession {
	if p == nil {
		return contract.ProviderLoginSession{}
	}
	return contract.ProviderLoginSession{
		ID:              p.GetId(),
		Provider:        p.GetProvider(),
		Status:          p.GetStatus(),
		VerificationURL: p.GetVerificationUrl(),
		OneTimeCode:     p.GetOneTimeCode(),
		Account:         p.GetAccount(),
		ErrorMsg:        p.GetErrorMsg(),
		CreatedAt:       p.GetCreatedAt().AsTime().UTC(),
		UpdatedAt:       p.GetUpdatedAt().AsTime().UTC(),
	}
}
