// Package sandboxapi adapts Connect RPC calls from core/modules/sandbox to a running sandbox's
// SandboxService, ExecutorService, and ProviderAuthService endpoints (docs/server-design.md S25).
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

// OpenSession calls ExecutorService.Open via the sandbox proxy.
func (c *Client) OpenSession(ctx context.Context, endpointURL, controlKey string, in *contract.OpenSessionInput) (contract.ExecutorInstance, error) {
	cli := c.executorClient(endpointURL)
	req := c.prepare(connect.NewRequest(&executorv1.OpenRequest{
		NativeSessionId: in.NativeSessionID,
		ConversationId:  in.ConversationID,
		Spec: &executorv1.OpenSpec{
			Provider:        in.Provider,
			Cwd:             in.Cwd,
			Home:            in.Home,
			Model:           in.Model,
			ReasoningEffort: in.ReasoningEffort,
			PermissionMode:  in.PermissionMode,
			NativeRef:       in.NativeRef,
			Launch:          toProtoLaunch(in.Launch),
		},
	}), controlKey)
	res, err := cli.Open(ctx, req)
	if err != nil {
		return contract.ExecutorInstance{}, fmt.Errorf("call executor Open: %w", contract.ErrSandboxUnavailable)
	}
	if err := checkEnvelope(res.Msg.GetCode(), res.Msg.GetMsg(), "open"); err != nil {
		return contract.ExecutorInstance{}, err
	}
	return fromProtoInstance(res.Msg.GetData().GetInstance()), nil
}

// SendTurn calls ExecutorService.Send via the sandbox proxy.
func (c *Client) SendTurn(ctx context.Context, endpointURL, controlKey string, in *contract.SendTurnInput) (contract.SendTurnResult, error) {
	cli := c.executorClient(endpointURL)
	req := c.prepare(connect.NewRequest(&executorv1.SendRequest{
		NativeSessionId: in.NativeSessionID,
		TurnId:          in.TurnID,
		Input: &executorv1.TurnInput{
			Text:            in.Text,
			Compact:         in.Compact,
			Model:           in.Model,
			ReasoningEffort: in.ReasoningEffort,
			Speed:           in.Speed,
			Launch:          toProtoLaunch(in.Launch),
		},
	}), controlKey)
	res, err := cli.Send(ctx, req)
	if err != nil {
		return contract.SendTurnResult{}, fmt.Errorf("call executor Send: %w", contract.ErrSandboxUnavailable)
	}
	if err := checkEnvelope(res.Msg.GetCode(), res.Msg.GetMsg(), "send"); err != nil {
		return contract.SendTurnResult{}, err
	}
	d := res.Msg.GetData()
	return contract.SendTurnResult{
		Instance:     fromProtoInstance(d.GetInstance()),
		Status:       d.GetStatus(),
		Deduplicated: d.GetDeduplicated(),
	}, nil
}

// SteerTurn calls ExecutorService.Steer via the sandbox proxy.
func (c *Client) SteerTurn(ctx context.Context, endpointURL, controlKey string, in *contract.SteerTurnInput) (contract.ExecutorInstance, error) {
	cli := c.executorClient(endpointURL)
	req := c.prepare(connect.NewRequest(&executorv1.SteerRequest{
		NativeSessionId: in.NativeSessionID,
		MessageId:       in.MessageID,
		Input:           &executorv1.TurnInput{Text: in.Text},
	}), controlKey)
	res, err := cli.Steer(ctx, req)
	if err != nil {
		return contract.ExecutorInstance{}, fmt.Errorf("call executor Steer: %w", contract.ErrSandboxUnavailable)
	}
	if err := checkEnvelope(res.Msg.GetCode(), res.Msg.GetMsg(), "steer"); err != nil {
		return contract.ExecutorInstance{}, err
	}
	return fromProtoInstance(res.Msg.GetData().GetInstance()), nil
}

// RespondInteraction calls ExecutorService.Respond via the sandbox proxy.
func (c *Client) RespondInteraction(ctx context.Context, endpointURL, controlKey string, in *contract.RespondInteractionInput) (contract.ExecutorInstance, error) {
	cli := c.executorClient(endpointURL)
	answers := make(map[string]*executorv1.AnswerValues, len(in.Answers))
	for k, vals := range in.Answers {
		answers[k] = &executorv1.AnswerValues{Values: vals}
	}
	req := c.prepare(connect.NewRequest(&executorv1.RespondRequest{
		NativeSessionId: in.NativeSessionID,
		InteractionId:   in.InteractionID,
		Response: &executorv1.InteractionResponsePayload{
			Status:  in.Status,
			Scope:   in.Scope,
			Answers: answers,
			Msg:     in.Msg,
		},
	}), controlKey)
	res, err := cli.Respond(ctx, req)
	if err != nil {
		return contract.ExecutorInstance{}, fmt.Errorf("call executor Respond: %w", contract.ErrSandboxUnavailable)
	}
	if err := checkEnvelope(res.Msg.GetCode(), res.Msg.GetMsg(), "respond"); err != nil {
		return contract.ExecutorInstance{}, err
	}
	return fromProtoInstance(res.Msg.GetData().GetInstance()), nil
}

// SetPermissionMode calls ExecutorService.SetPermissionMode via the sandbox proxy.
func (c *Client) SetPermissionMode(ctx context.Context, endpointURL, controlKey, nativeSessionID, mode string) (contract.ExecutorInstance, error) {
	cli := c.executorClient(endpointURL)
	req := c.prepare(connect.NewRequest(&executorv1.SetPermissionModeRequest{
		NativeSessionId: nativeSessionID,
		PermissionMode:  mode,
	}), controlKey)
	res, err := cli.SetPermissionMode(ctx, req)
	if err != nil {
		return contract.ExecutorInstance{}, fmt.Errorf("call executor SetPermissionMode: %w", contract.ErrSandboxUnavailable)
	}
	if err := checkEnvelope(res.Msg.GetCode(), res.Msg.GetMsg(), "set_permission_mode"); err != nil {
		return contract.ExecutorInstance{}, err
	}
	return fromProtoInstance(res.Msg.GetData().GetInstance()), nil
}

// InterruptTurn calls ExecutorService.Interrupt via the sandbox proxy.
func (c *Client) InterruptTurn(ctx context.Context, endpointURL, controlKey, nativeSessionID, turnID string) (contract.ExecutorInstance, error) {
	cli := c.executorClient(endpointURL)
	req := c.prepare(connect.NewRequest(&executorv1.InterruptRequest{
		NativeSessionId: nativeSessionID,
		TurnId:          turnID,
	}), controlKey)
	res, err := cli.Interrupt(ctx, req)
	if err != nil {
		return contract.ExecutorInstance{}, fmt.Errorf("call executor Interrupt: %w", contract.ErrSandboxUnavailable)
	}
	if err := checkEnvelope(res.Msg.GetCode(), res.Msg.GetMsg(), "interrupt"); err != nil {
		return contract.ExecutorInstance{}, err
	}
	return fromProtoInstance(res.Msg.GetData().GetInstance()), nil
}

// StopBackgroundTasks calls ExecutorService.StopBackgroundTasks via the sandbox proxy.
func (c *Client) StopBackgroundTasks(ctx context.Context, endpointURL, controlKey, nativeSessionID string, taskRefs []string) (contract.ExecutorInstance, error) {
	cli := c.executorClient(endpointURL)
	req := c.prepare(connect.NewRequest(&executorv1.StopBackgroundTasksRequest{
		NativeSessionId: nativeSessionID,
		TaskRefs:        taskRefs,
	}), controlKey)
	res, err := cli.StopBackgroundTasks(ctx, req)
	if err != nil {
		return contract.ExecutorInstance{}, fmt.Errorf("call executor StopBackgroundTasks: %w", contract.ErrSandboxUnavailable)
	}
	if err := checkEnvelope(res.Msg.GetCode(), res.Msg.GetMsg(), "stop_background_tasks"); err != nil {
		return contract.ExecutorInstance{}, err
	}
	return fromProtoInstance(res.Msg.GetData().GetInstance()), nil
}

// CloseSession calls ExecutorService.Close via the sandbox proxy.
func (c *Client) CloseSession(ctx context.Context, endpointURL, controlKey, nativeSessionID string) (contract.ExecutorInstance, error) {
	cli := c.executorClient(endpointURL)
	req := c.prepare(connect.NewRequest(&executorv1.CloseRequest{
		NativeSessionId: nativeSessionID,
	}), controlKey)
	res, err := cli.Close(ctx, req)
	if err != nil {
		return contract.ExecutorInstance{}, fmt.Errorf("call executor Close: %w", contract.ErrSandboxUnavailable)
	}
	if err := checkEnvelope(res.Msg.GetCode(), res.Msg.GetMsg(), "close"); err != nil {
		return contract.ExecutorInstance{}, err
	}
	return fromProtoInstance(res.Msg.GetData().GetInstance()), nil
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

func toProtoLaunch(l *contract.LaunchConfig) *executorv1.LaunchConfig {
	if l == nil {
		return nil
	}
	return &executorv1.LaunchConfig{
		Instructions:           l.Instructions,
		Env:                    l.Env,
		Args:                   l.Args,
		DisableNativeSubagents: l.DisableNativeSubagents,
	}
}

func fromProtoInstance(p *executorv1.ExecutorInstance) contract.ExecutorInstance {
	if p == nil {
		return contract.ExecutorInstance{}
	}
	var started time.Time
	if p.GetStartedAt() != nil {
		started = p.GetStartedAt().AsTime().UTC()
	}
	return contract.ExecutorInstance{
		InstanceID: p.GetInstanceId(),
		StartedAt:  started,
	}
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
