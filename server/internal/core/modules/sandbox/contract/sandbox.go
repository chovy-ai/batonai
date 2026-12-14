// Package contract defines cloud sandbox lifecycle, vendor orchestration, and executor RPC proxying.
package contract

import (
	"context"
	"time"

	"github.com/chovy-ai/batonai/shared/errs"
)

// Sandbox kind, vendor, and lifecycle constants (authoritative per AGENTS.md & C8).
const (
	KindAgent       = "agent"
	VendorAgent37   = "agent37"
	ProtocolVersion = 1

	StatusStarting = "starting"
	StatusRunning  = "running"
	StatusStopped  = "stopped"
	StatusFailed   = "failed"
	StatusDeleted  = "deleted"
)

// Business error codes (prefix 302 registered in shared/errs/prefixes.json).
var (
	ErrNotFound            = errs.New(302001, "sandbox_not_found", "sandbox not found")
	ErrPermissionDenied    = errs.New(302002, "sandbox_permission_denied", "caller is not permitted to access this sandbox")
	ErrInvalidArgument     = errs.New(302003, "sandbox_invalid_argument", "invalid sandbox request")
	ErrUnsupportedKind     = errs.New(302004, "sandbox_unsupported_kind", "unsupported sandbox kind")
	ErrUnsupportedProtocol = errs.New(302005, "sandbox_unsupported_protocol", "unsupported sandbox protocol version")
	ErrVendorUnavailable   = errs.New(302006, "sandbox_vendor_unavailable", "sandbox vendor API failed")
	ErrSandboxUnavailable  = errs.New(302007, "sandbox_unavailable", "sandbox endpoint is unreachable")
	ErrUnknownNative       = errs.New(302008, "sandbox_unknown_native_session", "native session is not open on the sandbox executor")
)

// Sandbox is the durable cloud record for one provisioned sandbox instance.
type Sandbox struct {
	ID                string
	WorkspaceID       string
	UserID            string
	Kind              string
	Vendor            string
	VendorInstanceID  string
	EndpointURL       string
	Status            string
	Idle              bool
	Reason            string
	Version           string
	InstanceID        string
	InstanceStartedAt *time.Time
	CreatedAt         time.Time
	UpdatedAt         time.Time
}

// CreateInput provisions a new sandbox instance in workspaceID.
type CreateInput struct {
	WorkspaceID string
	UserID      string
	Kind        string
	Vendor      string
	Template    string
}

// RegisterInput records a sandbox process startup announcement.
type RegisterInput struct {
	SandboxID string
	Kind      string
	Version   string
	Protocol  uint32
}

// RecordStatusInput updates lifecycle and idle state reported by a sandbox.
type RecordStatusInput struct {
	SandboxID string
	Status    string
	Idle      bool
	Reason    string
}

// ExecutorInstance identifies one lifetime of the sandbox's executor process (C19).
type ExecutorInstance struct {
	InstanceID string
	StartedAt  time.Time
}

// RecordInstanceResult indicates whether the sandbox switched to a strictly newer executor instance.
type RecordInstanceResult struct {
	Advanced bool
	Sandbox  Sandbox
}

// LaunchConfig carries per-turn runtime configuration sent to the executor (§5.2).
type LaunchConfig struct {
	Instructions           string
	Env                    map[string]string
	Args                   []string
	DisableNativeSubagents bool
}

// OpenSessionInput opens a native provider session on the sandbox executor.
type OpenSessionInput struct {
	WorkspaceID     string
	SandboxID       string
	NativeSessionID string
	ConversationID  string
	Provider        string
	Cwd             string
	Home            string
	Model           string
	ReasoningEffort string
	PermissionMode  string
	NativeRef       string
	Launch          *LaunchConfig
}

// SendTurnInput dispatches an idempotent turn to an open native session.
type SendTurnInput struct {
	WorkspaceID     string
	SandboxID       string
	NativeSessionID string
	TurnID          string
	Text            string
	Compact         bool
	Model           string
	ReasoningEffort string
	Speed           string
	Launch          *LaunchConfig
}

// SendTurnResult captures executor instance identity and deduplication status for Send.
type SendTurnResult struct {
	Instance     ExecutorInstance
	Status       string
	Deduplicated bool
}

// SteerTurnInput sends mid-turn guidance idempotently by MessageID.
type SteerTurnInput struct {
	WorkspaceID     string
	SandboxID       string
	NativeSessionID string
	MessageID       string
	Text            string
}

// RespondInteractionInput delivers an approval or question answer to the executor.
type RespondInteractionInput struct {
	WorkspaceID     string
	SandboxID       string
	NativeSessionID string
	InteractionID   string
	Status          string
	Scope           string
	Answers         map[string][]string
	Msg             string
}

// ProviderAccount summarizes authentication state for one coding-agent CLI in the sandbox.
type ProviderAccount struct {
	Provider string
	LoggedIn bool
	Account  string
	Detail   string
}

// ProviderLoginSession describes one in-sandbox coding-agent CLI login flow.
type ProviderLoginSession struct {
	ID              string
	Provider        string
	Status          string
	VerificationURL string
	OneTimeCode     string
	Account         string
	ErrorMsg        string
	CreatedAt       time.Time
	UpdatedAt       time.Time
}

// LoginProgressInput records asynchronous provider login progress reported by the sandbox (§5.5).
type LoginProgressInput struct {
	SandboxID string
	LoginID   string
	Provider  string
	Status    string
	Account   string
	ErrorMsg  string
}

// Service is the contract exposed by server/internal/core/modules/sandbox.
type Service interface {
	Create(ctx context.Context, in *CreateInput) (Sandbox, error)
	Get(ctx context.Context, workspaceID, sandboxID string) (Sandbox, error)
	List(ctx context.Context, workspaceID string) ([]Sandbox, error)
	EnsureAwake(ctx context.Context, workspaceID, sandboxID string) (Sandbox, error)
	Register(ctx context.Context, in *RegisterInput) (string, error)
	RecordStatus(ctx context.Context, in *RecordStatusInput) error
	RecordInstance(ctx context.Context, sandboxID string, inst ExecutorInstance) (RecordInstanceResult, error)
	Drain(ctx context.Context, workspaceID, sandboxID string) error
	Shutdown(ctx context.Context, workspaceID, sandboxID string) error
	Delete(ctx context.Context, workspaceID, sandboxID string) error

	OpenSession(ctx context.Context, in *OpenSessionInput) (ExecutorInstance, error)
	SendTurn(ctx context.Context, in *SendTurnInput) (SendTurnResult, error)
	SteerTurn(ctx context.Context, in *SteerTurnInput) (ExecutorInstance, error)
	RespondInteraction(ctx context.Context, in *RespondInteractionInput) (ExecutorInstance, error)
	SetPermissionMode(ctx context.Context, workspaceID, sandboxID, nativeSessionID, mode string) (ExecutorInstance, error)
	InterruptTurn(ctx context.Context, workspaceID, sandboxID, nativeSessionID, turnID string) (ExecutorInstance, error)
	StopBackgroundTasks(ctx context.Context, workspaceID, sandboxID, nativeSessionID string, taskRefs []string) (ExecutorInstance, error)
	CloseSession(ctx context.Context, workspaceID, sandboxID, nativeSessionID string) (ExecutorInstance, error)
	GenerateTitle(ctx context.Context, workspaceID, sandboxID, provider, model, text string) (string, error)

	GetProviderAuthStatus(ctx context.Context, workspaceID, sandboxID, provider string) ([]ProviderAccount, error)
	StartProviderLogin(ctx context.Context, workspaceID, sandboxID, provider string) (ProviderLoginSession, error)
	GetProviderLoginSession(ctx context.Context, workspaceID, sandboxID, loginID string) (ProviderLoginSession, error)
	SubmitProviderAuthCode(ctx context.Context, workspaceID, sandboxID, loginID, code string) (ProviderLoginSession, error)
	CancelProviderLogin(ctx context.Context, workspaceID, sandboxID, loginID string) (ProviderLoginSession, error)
	LogoutProvider(ctx context.Context, workspaceID, sandboxID, provider string) error
	ReportProviderLoginProgress(ctx context.Context, in *LoginProgressInput) error
}
