// Package contract defines cloud sandbox lifecycle, vendor orchestration, and command delivery.
// See docs/domains/cloud-agent-design.md 7.1 and 7.2.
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

	// State is the server-decided lifecycle; only the server writes it.
	StateProvisioning = "provisioning"
	StateRunning      = "running"
	StatePaused       = "paused"
	StateDeleted      = "deleted"

	// Status is the process status the sandbox reports about itself (§9.11.4).
	StatusStarting = "starting"
	StatusRunning  = "running"
	StatusFailed   = "failed"

	// OutboxTopicDiskLost is written when the sandbox's persistent disk is gone: Register reported a
	// different disk_id, the vendor instance was replaced, or the sandbox was deleted (C27).
	// Payload: DiskLostEvent.
	OutboxTopicDiskLost = "sandbox.disk_lost"

	DiskLostReasonDiskReplaced     = "disk_replaced"
	DiskLostReasonInstanceReplaced = "instance_replaced"
	DiskLostReasonDeleted          = "deleted"
)

// DiskLostEvent is the payload of OutboxTopicDiskLost: conversations created on the sandbox before
// At ran on the lost disk.
type DiskLostEvent struct {
	SandboxID string    `json:"sandbox_id"`
	Reason    string    `json:"reason"`
	At        time.Time `json:"at"`
}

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
	ErrUnknownTemplate     = errs.New(302009, "sandbox_unknown_template", "unknown sandbox template")
)

// Template describes one configured cloud sandbox template available for provisioning.
type Template struct {
	ID                 string
	DisplayName        string
	Description        string
	Kind               string
	Vendor             string
	VendorTemplateName string
	DefaultPort        int32
	InstanceType       string
	IsDefault          bool
	Tags               []string
}

// Sandbox is the durable cloud record for one provisioned sandbox instance.
type Sandbox struct {
	ID                string
	WorkspaceID       string
	UserID            string
	Kind              string
	Vendor            string
	Template          string
	VendorInstanceID  string
	EndpointURL       string
	State             string
	Status            string
	Idle              bool
	Reason            string
	Version           string
	ReportedAt        *time.Time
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
	// DiskID identifies the persistent disk; the sandbox writes it once on first start (C27).
	DiskID string
}

// RegisterResult is the outcome of Register. DiskReplacedAt is set when the reported disk_id differs
// from the recorded one: conversations created before it ran on the lost disk.
type RegisterResult struct {
	SandboxID      string
	DiskReplacedAt *time.Time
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

// Command is one immutable command delivered to the sandbox's local queue (C22). The sandbox
// module treats Payload as opaque JSON owned by the conversation module.
type Command struct {
	ID              string
	ConversationID  string
	Seq             int64
	Kind            string
	TurnID          string
	NativeSessionID string
	Payload         string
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
	// ListTemplates returns configured sandbox templates, optionally filtered by kind.
	ListTemplates(ctx context.Context, kind string) ([]Template, error)
	// PickForUser returns the user's newest sandbox that is not deleted (phase 1: one per user).
	PickForUser(ctx context.Context, workspaceID, userID string) (Sandbox, error)
	// EnsureAwake wakes a paused sandbox through the vendor API before the server calls it.
	EnsureAwake(ctx context.Context, sandboxID string) (Sandbox, error)
	// DeliverCommands pushes commands to the sandbox and returns the IDs it stored (best effort, C22).
	DeliverCommands(ctx context.Context, sandboxID string, cmds []Command) ([]string, error)
	// Register records a sandbox process start. A changed disk_id writes OutboxTopicDiskLost in the
	// same transaction and is returned in DiskReplacedAt (C27).
	Register(ctx context.Context, in *RegisterInput) (RegisterResult, error)
	RecordStatus(ctx context.Context, in *RecordStatusInput) error
	RecordInstance(ctx context.Context, sandboxID string, inst ExecutorInstance) (RecordInstanceResult, error)
	Drain(ctx context.Context, workspaceID, sandboxID string) error
	Shutdown(ctx context.Context, workspaceID, sandboxID string) error
	Delete(ctx context.Context, workspaceID, sandboxID string) error

	GenerateTitle(ctx context.Context, workspaceID, sandboxID, provider, model, text string) (string, error)

	GetProviderAuthStatus(ctx context.Context, workspaceID, sandboxID, provider string) ([]ProviderAccount, error)
	StartProviderLogin(ctx context.Context, workspaceID, sandboxID, provider string) (ProviderLoginSession, error)
	GetProviderLoginSession(ctx context.Context, workspaceID, sandboxID, loginID string) (ProviderLoginSession, error)
	SubmitProviderAuthCode(ctx context.Context, workspaceID, sandboxID, loginID, code string) (ProviderLoginSession, error)
	CancelProviderLogin(ctx context.Context, workspaceID, sandboxID, loginID string) (ProviderLoginSession, error)
	LogoutProvider(ctx context.Context, workspaceID, sandboxID, provider string) error
	ReportProviderLoginProgress(ctx context.Context, in *LoginProgressInput) error
}
