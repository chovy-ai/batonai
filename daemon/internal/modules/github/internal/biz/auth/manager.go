// Package auth coordinates GitHub CLI authentication flows and auth status broadcasts.
package auth

import (
	"context"
	"fmt"
	"strings"

	"github.com/chovy-ai/batonai/daemon/internal/modules/github/contract"
	bizrepo "github.com/chovy-ai/batonai/daemon/internal/modules/github/internal/biz/repo"
)

// Gateway wraps gh CLI authentication primitives provided by the data layer.
type Gateway interface {
	GetAuthStatus(ctx context.Context) (contract.AuthStatus, error)
	StartLogin(ctx context.Context, input contract.StartLoginInput, onUpdate func(contract.LoginSession)) (contract.LoginSession, error)
	GetLoginSession(ctx context.Context, loginID string) (contract.LoginSession, error)
	CancelLogin(ctx context.Context, loginID string) error
	LoginWithToken(ctx context.Context, host, token string) (contract.AuthStatus, error)
	SwitchAccount(ctx context.Context, host, login string) (contract.AuthStatus, error)
	Logout(ctx context.Context, host, login string) (contract.AuthStatus, error)
	RefreshScopes(ctx context.Context, host string, scopes []string, onUpdate func(contract.LoginSession)) (contract.LoginSession, error)
}

// EventPublisher emits real-time GitHub authentication updates to subscribers.
type EventPublisher interface {
	PublishLoginUpdated(ctx context.Context, session *contract.LoginSession)
	PublishAuthUpdated(ctx context.Context, status *contract.AuthStatus)
}

// Manager implements contract.AuthService.
type Manager struct {
	gateway   Gateway
	publisher EventPublisher
}

var _ contract.AuthService = (*Manager)(nil)

// NewManager constructs an auth Manager.
func NewManager(gateway Gateway, publisher EventPublisher) *Manager {
	return &Manager{gateway: gateway, publisher: publisher}
}

// GetAuthStatus returns gh CLI installation status and all authenticated accounts.
func (m *Manager) GetAuthStatus(ctx context.Context) (contract.AuthStatus, error) {
	status, err := m.gateway.GetAuthStatus(ctx)
	if err != nil {
		return contract.AuthStatus{}, fmt.Errorf("get auth status: %w", err)
	}
	return status, nil
}

// StartLogin initiates an in-app `gh auth login --web` session and streams progress updates.
func (m *Manager) StartLogin(ctx context.Context, input contract.StartLoginInput) (contract.LoginSession, error) {
	host, err := bizrepo.ValidateHost(input.Host)
	if err != nil {
		return contract.LoginSession{}, fmt.Errorf("validate host: %w", err)
	}
	norm := contract.StartLoginInput{
		Host:   host,
		Scopes: cleanScopes(input.Scopes),
	}
	session, err := m.gateway.StartLogin(ctx, norm, m.makeLoginUpdateHandler(ctx))
	if err != nil {
		return contract.LoginSession{}, fmt.Errorf("start login: %w", err)
	}
	if m.publisher != nil {
		m.publisher.PublishLoginUpdated(ctx, &session)
	}
	return session, nil
}

// GetLoginSession returns the latest snapshot of an in-app login session.
func (m *Manager) GetLoginSession(ctx context.Context, loginID string) (contract.LoginSession, error) {
	loginID = strings.TrimSpace(loginID)
	if loginID == "" {
		return contract.LoginSession{}, fmt.Errorf("%w: login_id is required", contract.ErrInvalidInput)
	}
	session, err := m.gateway.GetLoginSession(ctx, loginID)
	if err != nil {
		return contract.LoginSession{}, fmt.Errorf("get login session: %w", err)
	}
	return session, nil
}

// CancelLogin terminates an active login session.
func (m *Manager) CancelLogin(ctx context.Context, loginID string) error {
	loginID = strings.TrimSpace(loginID)
	if loginID == "" {
		return fmt.Errorf("%w: login_id is required", contract.ErrInvalidInput)
	}
	if err := m.gateway.CancelLogin(ctx, loginID); err != nil {
		return fmt.Errorf("cancel login: %w", err)
	}
	return nil
}

// LoginWithToken authenticates gh with a personal access token and broadcasts the updated auth status.
func (m *Manager) LoginWithToken(ctx context.Context, host, token string) (contract.AuthStatus, error) {
	normHost, err := bizrepo.ValidateHost(host)
	if err != nil {
		return contract.AuthStatus{}, fmt.Errorf("validate host: %w", err)
	}
	if strings.TrimSpace(token) == "" {
		return contract.AuthStatus{}, fmt.Errorf("%w: token is required", contract.ErrInvalidInput)
	}
	status, err := m.gateway.LoginWithToken(ctx, normHost, token)
	if err != nil {
		return contract.AuthStatus{}, fmt.Errorf("login with token: %w", err)
	}
	if m.publisher != nil {
		m.publisher.PublishAuthUpdated(ctx, &status)
	}
	return status, nil
}

// SwitchAccount switches the active gh account on host and broadcasts the updated auth status.
func (m *Manager) SwitchAccount(ctx context.Context, host, login string) (contract.AuthStatus, error) {
	normHost, err := bizrepo.ValidateHost(host)
	if err != nil {
		return contract.AuthStatus{}, fmt.Errorf("validate host: %w", err)
	}
	login = strings.TrimSpace(login)
	if login == "" {
		return contract.AuthStatus{}, fmt.Errorf("%w: login is required", contract.ErrInvalidInput)
	}
	status, err := m.gateway.SwitchAccount(ctx, normHost, login)
	if err != nil {
		return contract.AuthStatus{}, fmt.Errorf("switch account: %w", err)
	}
	if m.publisher != nil {
		m.publisher.PublishAuthUpdated(ctx, &status)
	}
	return status, nil
}

// Logout signs out an account on host and broadcasts the updated auth status.
func (m *Manager) Logout(ctx context.Context, host, login string) (contract.AuthStatus, error) {
	normHost, err := bizrepo.ValidateHost(host)
	if err != nil {
		return contract.AuthStatus{}, fmt.Errorf("validate host: %w", err)
	}
	status, err := m.gateway.Logout(ctx, normHost, strings.TrimSpace(login))
	if err != nil {
		return contract.AuthStatus{}, fmt.Errorf("logout: %w", err)
	}
	if m.publisher != nil {
		m.publisher.PublishAuthUpdated(ctx, &status)
	}
	return status, nil
}

// RefreshScopes launches `gh auth refresh` to request additional OAuth scopes.
func (m *Manager) RefreshScopes(ctx context.Context, host string, scopes []string) (contract.LoginSession, error) {
	normHost, err := bizrepo.ValidateHost(host)
	if err != nil {
		return contract.LoginSession{}, fmt.Errorf("validate host: %w", err)
	}
	cleaned := cleanScopes(scopes)
	if len(cleaned) == 0 {
		return contract.LoginSession{}, fmt.Errorf("%w: at least one scope is required", contract.ErrInvalidInput)
	}
	session, err := m.gateway.RefreshScopes(ctx, normHost, cleaned, m.makeLoginUpdateHandler(ctx))
	if err != nil {
		return contract.LoginSession{}, fmt.Errorf("refresh scopes: %w", err)
	}
	if m.publisher != nil {
		m.publisher.PublishLoginUpdated(ctx, &session)
	}
	return session, nil
}

func (m *Manager) makeLoginUpdateHandler(parentCtx context.Context) func(contract.LoginSession) {
	publishCtx := context.WithoutCancel(parentCtx)
	return func(session contract.LoginSession) {
		if m.publisher == nil {
			return
		}
		m.publisher.PublishLoginUpdated(publishCtx, &session)
		if session.Status == contract.LoginStatusCompleted {
			status, err := m.gateway.GetAuthStatus(publishCtx)
			if err == nil {
				m.publisher.PublishAuthUpdated(publishCtx, &status)
			}
		}
	}
}

func cleanScopes(raw []string) []string {
	out := make([]string, 0, len(raw))
	for _, s := range raw {
		if trimmed := strings.TrimSpace(s); trimmed != "" {
			out = append(out, trimmed)
		}
	}
	return out
}
