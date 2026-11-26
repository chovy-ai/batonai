package service

import (
	"context"
	"net/http"

	"connectrpc.com/connect"

	"github.com/chovy-ai/batonai/daemon/internal/modules/github/contract"
	"github.com/chovy-ai/batonai/daemon/internal/shared/rpc/reply"
	v1 "github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1"
	"github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1/daemonv1connect"
)

// AuthService serves Connect RPCs for GitHub CLI authentication.
type AuthService struct {
	auth contract.AuthService
}

var _ daemonv1connect.GitHubAuthServiceHandler = (*AuthService)(nil)

// NewAuthService constructs a GitHubAuthService Connect handler.
func NewAuthService(auth contract.AuthService) *AuthService {
	return &AuthService{auth: auth}
}

// Route mounts GitHubAuthService on the Connect mux.
func (s *AuthService) Route(opts ...connect.HandlerOption) (string, http.Handler) {
	return daemonv1connect.NewGitHubAuthServiceHandler(s, opts...)
}

// GetGitHubAuthStatus reports gh CLI availability and authenticated accounts.
func (s *AuthService) GetGitHubAuthStatus(ctx context.Context, _ *connect.Request[v1.GetGitHubAuthStatusRequest]) (*connect.Response[v1.GetGitHubAuthStatusResponse], error) {
	status, err := s.auth.GetAuthStatus(ctx)
	return reply.Of(ctx, &v1.GetGitHubAuthStatusResponse{
		Data: &v1.GetGitHubAuthStatusData{Auth: authStatusToProto(&status)},
	}, err), nil
}

// StartGitHubLogin initiates a non-interactive gh auth login --web session.
func (s *AuthService) StartGitHubLogin(ctx context.Context, req *connect.Request[v1.StartGitHubLoginRequest]) (*connect.Response[v1.StartGitHubLoginResponse], error) {
	msg := req.Msg
	session, err := s.auth.StartLogin(ctx, contract.StartLoginInput{
		Host:   msg.GetHost(),
		Scopes: msg.GetScopes(),
	})
	return reply.Of(ctx, &v1.StartGitHubLoginResponse{
		Data: &v1.StartGitHubLoginData{Session: loginSessionToProto(&session)},
	}, err), nil
}

// GetGitHubLoginSession returns the latest snapshot of an in-progress or completed login session.
func (s *AuthService) GetGitHubLoginSession(ctx context.Context, req *connect.Request[v1.GetGitHubLoginSessionRequest]) (*connect.Response[v1.GetGitHubLoginSessionResponse], error) {
	session, err := s.auth.GetLoginSession(ctx, req.Msg.GetLoginId())
	return reply.Of(ctx, &v1.GetGitHubLoginSessionResponse{
		Data: &v1.GetGitHubLoginSessionData{Session: loginSessionToProto(&session)},
	}, err), nil
}

// CancelGitHubLogin terminates an active gh login session.
func (s *AuthService) CancelGitHubLogin(ctx context.Context, req *connect.Request[v1.CancelGitHubLoginRequest]) (*connect.Response[v1.CancelGitHubLoginResponse], error) {
	err := s.auth.CancelLogin(ctx, req.Msg.GetLoginId())
	return reply.Of(ctx, &v1.CancelGitHubLoginResponse{
		Data: &v1.CancelGitHubLoginData{},
	}, err), nil
}

// LoginGitHubWithToken authenticates gh CLI using a personal access token.
func (s *AuthService) LoginGitHubWithToken(ctx context.Context, req *connect.Request[v1.LoginGitHubWithTokenRequest]) (*connect.Response[v1.LoginGitHubWithTokenResponse], error) {
	msg := req.Msg
	status, err := s.auth.LoginWithToken(ctx, msg.GetHost(), msg.GetToken())
	return reply.Of(ctx, &v1.LoginGitHubWithTokenResponse{
		Data: &v1.LoginGitHubWithTokenData{Auth: authStatusToProto(&status)},
	}, err), nil
}

// SwitchGitHubAccount switches the active gh CLI account on a host.
func (s *AuthService) SwitchGitHubAccount(ctx context.Context, req *connect.Request[v1.SwitchGitHubAccountRequest]) (*connect.Response[v1.SwitchGitHubAccountResponse], error) {
	msg := req.Msg
	status, err := s.auth.SwitchAccount(ctx, msg.GetHost(), msg.GetLogin())
	return reply.Of(ctx, &v1.SwitchGitHubAccountResponse{
		Data: &v1.SwitchGitHubAccountData{Auth: authStatusToProto(&status)},
	}, err), nil
}

// LogoutGitHub logs out an account from gh CLI.
func (s *AuthService) LogoutGitHub(ctx context.Context, req *connect.Request[v1.LogoutGitHubRequest]) (*connect.Response[v1.LogoutGitHubResponse], error) {
	msg := req.Msg
	status, err := s.auth.Logout(ctx, msg.GetHost(), msg.GetLogin())
	return reply.Of(ctx, &v1.LogoutGitHubResponse{
		Data: &v1.LogoutGitHubData{Auth: authStatusToProto(&status)},
	}, err), nil
}

// RefreshGitHubScopes initiates a gh auth refresh session for additional OAuth scopes.
func (s *AuthService) RefreshGitHubScopes(ctx context.Context, req *connect.Request[v1.RefreshGitHubScopesRequest]) (*connect.Response[v1.RefreshGitHubScopesResponse], error) {
	msg := req.Msg
	session, err := s.auth.RefreshScopes(ctx, msg.GetHost(), msg.GetScopes())
	return reply.Of(ctx, &v1.RefreshGitHubScopesResponse{
		Data: &v1.RefreshGitHubScopesData{Session: loginSessionToProto(&session)},
	}, err), nil
}
