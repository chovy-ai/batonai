// Package providerauth manages in-sandbox coding-agent CLI authentication sessions.
package providerauth

import (
	"context"
	"time"

	"github.com/chovy-ai/batonai/shared/errs"
)

// LoginStatus tracks the lifecycle of a coding-agent provider login session (§5.5).
type LoginStatus string

// LoginStatus values shared across executor, sandbox, and server.
const (
	LoginStatusStarting     LoginStatus = "starting"
	LoginStatusAwaitingUser LoginStatus = "awaiting_user"
	LoginStatusCompleted    LoginStatus = "completed"
	LoginStatusFailed       LoginStatus = "failed"
	LoginStatusCancelled    LoginStatus = "cancelled"
	LoginStatusTimedOut     LoginStatus = "timed_out"
)

// Business error codes (prefix 217 registered in shared/errs/prefixes.json).
var (
	ErrUnsupportedProvider  = errs.New(217010, "provider_auth_unsupported", "provider login is not supported for this provider")
	ErrLoginInProgress      = errs.New(217011, "provider_auth_in_progress", "a login session is already running for this provider")
	ErrLoginNotFound        = errs.New(217012, "provider_auth_not_found", "login session not found")
	ErrLoginNotAwaitingCode = errs.New(217013, "provider_auth_not_awaiting_code", "login session is not awaiting an authorization code")
	ErrLoginFailed          = errs.New(217014, "provider_auth_failed", "provider login failed")
	ErrNotInstalled         = errs.New(217015, "provider_cli_not_installed", "provider CLI is not installed")
)

// Account summarizes authentication state for one coding-agent provider CLI.
type Account struct {
	Provider string
	LoggedIn bool
	Account  string
	Detail   string
}

// LoginSession is a snapshot of an in-memory provider login flow.
type LoginSession struct {
	ID              string
	Provider        string
	Status          LoginStatus
	VerificationURL string
	OneTimeCode     string
	Account         string
	ErrorMsg        string
	CreatedAt       time.Time
	UpdatedAt       time.Time
}

// IsTerminal reports whether the login session has reached an end state.
func (s LoginStatus) IsTerminal() bool {
	return s == LoginStatusCompleted || s == LoginStatusFailed || s == LoginStatusCancelled || s == LoginStatusTimedOut
}

// ProgressCallback receives asynchronous login status updates (never containing submitted auth codes).
type ProgressCallback func(LoginSession)

// Service drives interactive coding-agent CLI logins (Codex device flow, Claude auth code flow)
// entirely in memory without persisting credentials or auth codes outside the provider's own HOME.
type Service interface {
	GetAuthStatus(ctx context.Context, provider string) ([]Account, error)
	StartLogin(ctx context.Context, provider string, onUpdate ProgressCallback) (LoginSession, error)
	GetLoginSession(ctx context.Context, loginID string) (LoginSession, error)
	SubmitAuthCode(ctx context.Context, loginID, code string) (LoginSession, error)
	CancelLogin(ctx context.Context, loginID string) (LoginSession, error)
	Logout(ctx context.Context, provider string) error
	ActiveLoginCount() int
}
