package auth

import (
	"context"
	"errors"
	"testing"

	"github.com/chovy-ai/batonai/daemon/internal/modules/github/contract"
)

type stubAuthGateway struct {
	status      contract.AuthStatus
	session     contract.LoginSession
	onUpdate    func(contract.LoginSession)
	lastHost    string
	lastLogin   string
	lastScopes  []string
	cancelledID string
}

func (g *stubAuthGateway) GetAuthStatus(_ context.Context) (contract.AuthStatus, error) {
	return g.status, nil
}

func (g *stubAuthGateway) StartLogin(_ context.Context, input contract.StartLoginInput, onUpdate func(contract.LoginSession)) (contract.LoginSession, error) {
	g.lastHost = input.Host
	g.lastScopes = input.Scopes
	g.onUpdate = onUpdate
	return g.session, nil
}

func (g *stubAuthGateway) GetLoginSession(_ context.Context, _ string) (contract.LoginSession, error) {
	return g.session, nil
}

func (g *stubAuthGateway) CancelLogin(_ context.Context, loginID string) error {
	g.cancelledID = loginID
	return nil
}

func (g *stubAuthGateway) LoginWithToken(_ context.Context, host, _ string) (contract.AuthStatus, error) {
	g.lastHost = host
	return g.status, nil
}

func (g *stubAuthGateway) SwitchAccount(_ context.Context, host, login string) (contract.AuthStatus, error) {
	g.lastHost = host
	g.lastLogin = login
	return g.status, nil
}

func (g *stubAuthGateway) Logout(_ context.Context, host, login string) (contract.AuthStatus, error) {
	g.lastHost = host
	g.lastLogin = login
	return g.status, nil
}

func (g *stubAuthGateway) RefreshScopes(_ context.Context, host string, scopes []string, onUpdate func(contract.LoginSession)) (contract.LoginSession, error) {
	g.lastHost = host
	g.lastScopes = scopes
	g.onUpdate = onUpdate
	return g.session, nil
}

type recordingPublisher struct {
	loginEvents []contract.LoginSession
	authEvents  []contract.AuthStatus
}

func (p *recordingPublisher) PublishLoginUpdated(_ context.Context, session *contract.LoginSession) {
	p.loginEvents = append(p.loginEvents, *session)
}

func (p *recordingPublisher) PublishAuthUpdated(_ context.Context, status *contract.AuthStatus) {
	p.authEvents = append(p.authEvents, *status)
}

func TestAuthManagerValidationAndPublishing(t *testing.T) {
	t.Parallel()

	gw := &stubAuthGateway{
		status: contract.AuthStatus{Installed: true, Accounts: []contract.AuthAccount{{Host: "github.com", Login: "octocat", Active: true}}},
		session: contract.LoginSession{
			ID:     "login-1",
			Host:   "github.com",
			Status: contract.LoginStatusAwaitingUser,
		},
	}
	pub := &recordingPublisher{}
	mgr := NewManager(gw, pub)

	if _, err := mgr.LoginWithToken(t.Context(), "", "   "); !errors.Is(err, contract.ErrInvalidInput) {
		t.Fatalf("expected ErrInvalidInput for empty token, got %v", err)
	}
	if _, err := mgr.SwitchAccount(t.Context(), "", ""); !errors.Is(err, contract.ErrInvalidInput) {
		t.Fatalf("expected ErrInvalidInput for empty login, got %v", err)
	}
	if _, err := mgr.RefreshScopes(t.Context(), "", nil); !errors.Is(err, contract.ErrInvalidInput) {
		t.Fatalf("expected ErrInvalidInput for empty scopes, got %v", err)
	}

	sess, err := mgr.StartLogin(t.Context(), contract.StartLoginInput{Scopes: []string{" repo ", ""}})
	if err != nil || sess.ID != "login-1" || gw.lastHost != "github.com" || len(gw.lastScopes) != 1 || gw.lastScopes[0] != "repo" {
		t.Fatalf("StartLogin unexpected result: sess=%+v host=%q scopes=%v err=%v", sess, gw.lastHost, gw.lastScopes, err)
	}
	if len(pub.loginEvents) != 1 {
		t.Fatalf("expected 1 login event, got %d", len(pub.loginEvents))
	}

	// Simulate completion callback: should emit login_updated and auth.updated.
	gw.onUpdate(contract.LoginSession{ID: "login-1", Host: "github.com", Status: contract.LoginStatusCompleted, Login: "octocat"})
	if len(pub.loginEvents) != 2 || len(pub.authEvents) != 1 {
		t.Fatalf("expected login_updated + auth.updated on completion, got login=%d auth=%d", len(pub.loginEvents), len(pub.authEvents))
	}

	if _, err := mgr.LoginWithToken(t.Context(), "", "ghp_secret"); err != nil {
		t.Fatalf("LoginWithToken: %v", err)
	}
	if len(pub.authEvents) != 2 {
		t.Fatalf("expected auth.updated after LoginWithToken, got %d", len(pub.authEvents))
	}
}
