// Package biz implements sandbox lifecycle rules, command delivery, and authorization.
package biz

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"errors"
	"fmt"
	"io"
	"slices"
	"strings"
	"time"

	"github.com/chovy-ai/batonai/server/internal/core/modules/sandbox/contract"
)

// ErrRecordNotFound is returned by Store implementations when a sandbox row does not exist.
var ErrRecordNotFound = errors.New("sandbox record not found")

// Record is the persisted sandbox row including its control_key (plaintext in phase 1, C26).
type Record struct {
	Sandbox    contract.Sandbox
	ControlKey string
	// DiskID is the persistent disk the sandbox last registered with; empty until the first Register
	// and after the vendor instance is replaced (C27).
	DiskID string
}

// Store is the single-module PostgreSQL repository interface for sandbox.
type Store interface {
	Insert(ctx context.Context, rec *Record) error
	Get(ctx context.Context, id string) (Record, error)
	ListByWorkspace(ctx context.Context, workspaceID string) ([]Record, error)
	ListByUser(ctx context.Context, userID string) ([]Record, error)
	// UpdateRegistration records the announced version and disk. A disk_id different from a recorded
	// non-empty one returns diskReplaced and writes OutboxTopicDiskLost in the same transaction (C27).
	UpdateRegistration(ctx context.Context, id, version, diskID, state string, reportedAt time.Time) (diskReplaced bool, err error)
	UpdateStatus(ctx context.Context, id, status string, idle bool, reason string, reportedAt time.Time) error
	UpdateEndpointAndState(ctx context.Context, id, endpointURL, state string, updatedAt time.Time) error
	UpdateState(ctx context.Context, id, state string, updatedAt time.Time) error
	// ReplaceVendorInstance points the sandbox at a new vendor instance and, in the same
	// transaction, writes OutboxTopicDiskLost (C27).
	ReplaceVendorInstance(ctx context.Context, id string, inst VendorInstance, controlKey, state string, at time.Time) error
	// MarkDeleted soft-deletes the sandbox and writes OutboxTopicDiskLost in one transaction.
	MarkDeleted(ctx context.Context, id string, at time.Time) error
	UpdateInstanceIfNewer(ctx context.Context, id, instanceID string, startedAt, updatedAt time.Time) (Record, bool, error)
}

// sandboxMountPath is the persistent disk mount point every sandbox image expects (deploy/sandboxes).
const sandboxMountPath = "/home/node"

// ErrVendorInstanceNotFound is returned by Vendor when the instance no longer exists at the vendor.
var ErrVendorInstanceNotFound = errors.New("vendor instance not found")

// VendorCreateRequest provisions one remote cloud sandbox instance.
type VendorCreateRequest struct {
	Name         string
	Template     string
	InstanceType string
	// MountPath is where the vendor mounts the instance's persistent disk; empty keeps the vendor default.
	MountPath string
	Env       map[string]string
}

// VendorInstance describes a vendor-provisioned sandbox instance.
type VendorInstance struct {
	VendorInstanceID string
	EndpointURL      string
	Status           string
}

// Vendor abstracts cloud sandbox providers such as Agent37 or E2B.
type Vendor interface {
	Name() string
	CreateInstance(ctx context.Context, req *VendorCreateRequest) (VendorInstance, error)
	StartInstance(ctx context.Context, vendorInstanceID string) (VendorInstance, error)
	DeleteInstance(ctx context.Context, vendorInstanceID string) error
}

// SandboxClient invokes Connect endpoints inside the sandbox: SandboxService, command delivery,
// the executor's read-only queries and ProviderAuthService.
type SandboxClient interface {
	Drain(ctx context.Context, endpointURL, controlKey string) error
	Shutdown(ctx context.Context, endpointURL, controlKey string) error
	DeliverCommands(ctx context.Context, endpointURL, controlKey string, cmds []contract.Command) ([]string, error)
	GenerateTitle(ctx context.Context, endpointURL, controlKey, provider, model, text string) (string, error)

	GetProviderAuthStatus(ctx context.Context, endpointURL, controlKey, provider string) ([]contract.ProviderAccount, error)
	StartProviderLogin(ctx context.Context, endpointURL, controlKey, provider string) (contract.ProviderLoginSession, error)
	GetProviderLoginSession(ctx context.Context, endpointURL, controlKey, loginID string) (contract.ProviderLoginSession, error)
	SubmitProviderAuthCode(ctx context.Context, endpointURL, controlKey, loginID, code string) (contract.ProviderLoginSession, error)
	CancelProviderLogin(ctx context.Context, endpointURL, controlKey, loginID string) (contract.ProviderLoginSession, error)
	LogoutProvider(ctx context.Context, endpointURL, controlKey, provider string) error
}

// TokenSigner signs sandbox Bearer tokens verified by the gateway. Sandbox tokens are permanent:
// they carry no expiry, and the sandbox keeps them root-only (architecture §9.11.10).
type TokenSigner interface {
	SignSandboxToken(workspaceID, sandboxID string) (string, error)
}

// IDGen generates unique sandbox IDs.
type IDGen interface {
	NewID() (string, error)
}

// Clock returns current UTC time.
type Clock interface {
	Now() time.Time
}

// ManagerConfig configures available templates, default template, and public server URL.
type ManagerConfig struct {
	ServerPublicURL string
	DefaultTemplate string
	Templates       []contract.Template
}

// Manager implements contract.Service.
type Manager struct {
	store     Store
	vendor    Vendor
	client    SandboxClient
	signer    TokenSigner
	ids       IDGen
	clock     Clock
	cfg       ManagerConfig
	templates []contract.Template
}

var _ contract.Service = (*Manager)(nil)

// NewManager constructs a sandbox Manager.
func NewManager(store Store, vendor Vendor, client SandboxClient, signer TokenSigner, ids IDGen, clk Clock, cfg ManagerConfig) *Manager {
	if cfg.DefaultTemplate == "" {
		cfg.DefaultTemplate = "batonai-agent"
	}
	templates := normalizeCatalog(cfg.Templates, cfg.DefaultTemplate)
	return &Manager{
		store:     store,
		vendor:    vendor,
		client:    client,
		signer:    signer,
		ids:       ids,
		clock:     clk,
		cfg:       cfg,
		templates: templates,
	}
}

// Create provisions a new cloud sandbox through the vendor API. The sandbox token and control_key
// are injected as environment variables; the record starts in state provisioning until Register.
func (m *Manager) Create(ctx context.Context, in *contract.CreateInput) (contract.Sandbox, error) {
	if in == nil || in.WorkspaceID == "" || in.UserID == "" {
		return contract.Sandbox{}, fmt.Errorf("create sandbox: %w", contract.ErrInvalidArgument.With("field", "workspace_id/user_id"))
	}
	kind := in.Kind
	if kind == "" {
		kind = contract.KindAgent
	}
	if kind != contract.KindAgent {
		return contract.Sandbox{}, fmt.Errorf("create sandbox: %w", contract.ErrUnsupportedKind.With("kind", kind))
	}
	if m.vendor == nil {
		return contract.Sandbox{}, fmt.Errorf("create sandbox: %w", contract.ErrVendorUnavailable)
	}
	tpl, err := m.resolveTemplate(kind, in.Template)
	if err != nil {
		return contract.Sandbox{}, fmt.Errorf("create sandbox: %w", err)
	}
	sandboxID, err := m.ids.NewID()
	if err != nil {
		return contract.Sandbox{}, fmt.Errorf("generate sandbox id: %w", err)
	}
	now := m.clock.Now().UTC()
	vInst, controlKey, err := m.provision(ctx, in.WorkspaceID, sandboxID, &tpl)
	if err != nil {
		return contract.Sandbox{}, err
	}
	rec := Record{
		Sandbox: contract.Sandbox{
			ID:               sandboxID,
			WorkspaceID:      in.WorkspaceID,
			UserID:           in.UserID,
			Kind:             kind,
			Vendor:           m.vendor.Name(),
			Template:         tpl.ID,
			VendorInstanceID: vInst.VendorInstanceID,
			EndpointURL:      vInst.EndpointURL,
			State:            contract.StateProvisioning,
			CreatedAt:        now,
			UpdatedAt:        now,
		},
		ControlKey: controlKey,
	}
	if err := m.store.Insert(ctx, &rec); err != nil {
		if cleanErr := m.cleanupOrphanInstance(ctx, vInst.VendorInstanceID); cleanErr != nil {
			return contract.Sandbox{}, fmt.Errorf("persist sandbox record: %w; cleanup orphan vendor instance %s: %w", err, vInst.VendorInstanceID, cleanErr)
		}
		return contract.Sandbox{}, fmt.Errorf("persist sandbox record: %w", err)
	}
	return rec.Sandbox, nil
}

// Get returns one sandbox visible in workspaceID.
func (m *Manager) Get(ctx context.Context, workspaceID, sandboxID string) (contract.Sandbox, error) {
	rec, err := m.loadAuthorized(ctx, workspaceID, sandboxID)
	if err != nil {
		return contract.Sandbox{}, err
	}
	return rec.Sandbox, nil
}

// List returns the workspace's sandboxes that are not deleted, newest first.
func (m *Manager) List(ctx context.Context, workspaceID string) ([]contract.Sandbox, error) {
	if workspaceID == "" {
		return nil, fmt.Errorf("list sandboxes: %w", contract.ErrInvalidArgument.With("field", "workspace_id"))
	}
	recs, err := m.store.ListByWorkspace(ctx, workspaceID)
	if err != nil {
		return nil, fmt.Errorf("list workspace sandboxes: %w", err)
	}
	return liveSandboxes(recs), nil
}

// ListTemplates returns configured sandbox templates, optionally filtered by kind.
func (m *Manager) ListTemplates(_ context.Context, kind string) ([]contract.Template, error) {
	kind = strings.TrimSpace(kind)
	if kind != "" && kind != contract.KindAgent {
		return nil, fmt.Errorf("list sandbox templates: %w", contract.ErrUnsupportedKind.With("kind", kind))
	}
	out := make([]contract.Template, 0, len(m.templates))
	for i := range m.templates {
		if kind != "" && m.templates[i].Kind != kind {
			continue
		}
		tpl := m.templates[i]
		tpl.Tags = slices.Clone(tpl.Tags)
		out = append(out, tpl)
	}
	return out, nil
}

// PickForUser returns the user's newest sandbox in workspaceID that is not deleted.
func (m *Manager) PickForUser(ctx context.Context, workspaceID, userID string) (contract.Sandbox, error) {
	if workspaceID == "" || userID == "" {
		return contract.Sandbox{}, fmt.Errorf("pick sandbox: %w", contract.ErrInvalidArgument.With("field", "workspace_id/user_id"))
	}
	recs, err := m.store.ListByUser(ctx, userID)
	if err != nil {
		return contract.Sandbox{}, fmt.Errorf("list user sandboxes: %w", err)
	}
	live := liveSandboxes(recs)
	for i := range live {
		if live[i].WorkspaceID == workspaceID {
			return live[i], nil
		}
	}
	return contract.Sandbox{}, fmt.Errorf("pick sandbox: %w", contract.ErrNotFound.With("user_id", userID))
}

// EnsureAwake wakes a paused sandbox through the vendor API. Other states are returned as they are:
// a provisioning sandbox is still booting and will register itself.
func (m *Manager) EnsureAwake(ctx context.Context, sandboxID string) (contract.Sandbox, error) {
	rec, err := m.loadByID(ctx, sandboxID)
	if err != nil {
		return contract.Sandbox{}, err
	}
	if rec.Sandbox.State != contract.StatePaused || m.vendor == nil || rec.Sandbox.VendorInstanceID == "" {
		return rec.Sandbox, nil
	}
	vInst, err := m.vendor.StartInstance(ctx, rec.Sandbox.VendorInstanceID)
	if errors.Is(err, ErrVendorInstanceNotFound) {
		return m.replaceInstance(ctx, &rec)
	}
	if err != nil {
		return contract.Sandbox{}, fmt.Errorf("wake sandbox %s: %w", sandboxID, contract.ErrVendorUnavailable)
	}
	endpoint := rec.Sandbox.EndpointURL
	if vInst.EndpointURL != "" {
		endpoint = vInst.EndpointURL
	}
	now := m.clock.Now().UTC()
	if err := m.store.UpdateEndpointAndState(ctx, sandboxID, endpoint, contract.StateRunning, now); err != nil {
		return contract.Sandbox{}, fmt.Errorf("update woken sandbox: %w", err)
	}
	rec.Sandbox.EndpointURL = endpoint
	rec.Sandbox.State = contract.StateRunning
	rec.Sandbox.UpdatedAt = now
	return rec.Sandbox, nil
}

// DeliverCommands pushes commands to the sandbox and returns the IDs it stored. Callers treat a
// failure as "not delivered yet": the sandbox's fallback polling picks the commands up (C22).
func (m *Manager) DeliverCommands(ctx context.Context, sandboxID string, cmds []contract.Command) ([]string, error) {
	if len(cmds) == 0 {
		return nil, nil
	}
	rec, err := m.loadByID(ctx, sandboxID)
	if err != nil {
		return nil, err
	}
	if rec.Sandbox.EndpointURL == "" {
		return nil, fmt.Errorf("deliver commands: %w", contract.ErrSandboxUnavailable.With("sandbox_id", sandboxID))
	}
	stored, err := m.client.DeliverCommands(ctx, rec.Sandbox.EndpointURL, rec.ControlKey, cmds)
	if err != nil {
		return nil, fmt.Errorf("deliver commands to sandbox %s: %w", sandboxID, err)
	}
	return stored, nil
}

// Register records a sandbox's startup announcement. A sandbox that registers is up, so the
// server moves it to running unless it was deleted.
func (m *Manager) Register(ctx context.Context, in *contract.RegisterInput) (contract.RegisterResult, error) {
	if in == nil || in.SandboxID == "" {
		return contract.RegisterResult{}, fmt.Errorf("register sandbox: %w", contract.ErrInvalidArgument.With("field", "sandbox_id"))
	}
	if in.Kind != contract.KindAgent {
		return contract.RegisterResult{}, fmt.Errorf("register sandbox: %w", contract.ErrUnsupportedKind.With("kind", in.Kind))
	}
	if in.Protocol != contract.ProtocolVersion {
		return contract.RegisterResult{}, fmt.Errorf("register sandbox: %w", contract.ErrUnsupportedProtocol.With("protocol", in.Protocol))
	}
	if _, err := m.loadByID(ctx, in.SandboxID); err != nil {
		return contract.RegisterResult{}, err
	}
	now := m.clock.Now().UTC()
	replaced, err := m.store.UpdateRegistration(ctx, in.SandboxID, in.Version, in.DiskID, contract.StateRunning, now)
	if err != nil {
		return contract.RegisterResult{}, fmt.Errorf("update sandbox registration: %w", err)
	}
	out := contract.RegisterResult{SandboxID: in.SandboxID}
	if replaced {
		out.DiskReplacedAt = &now
	}
	return out, nil
}

// RecordStatus overwrites the reported status snapshot; status, idle and reason are written together.
func (m *Manager) RecordStatus(ctx context.Context, in *contract.RecordStatusInput) error {
	if in == nil || in.SandboxID == "" {
		return fmt.Errorf("record sandbox status: %w", contract.ErrInvalidArgument.With("field", "sandbox_id"))
	}
	if !isValidReportedStatus(in.Status) {
		return fmt.Errorf("record sandbox status: %w", contract.ErrInvalidArgument.With("status", in.Status))
	}
	if _, err := m.loadByID(ctx, in.SandboxID); err != nil {
		return err
	}
	if err := m.store.UpdateStatus(ctx, in.SandboxID, in.Status, in.Idle, in.Reason, m.clock.Now().UTC()); err != nil {
		return fmt.Errorf("persist sandbox status: %w", err)
	}
	return nil
}

// RecordInstance switches the sandbox to a strictly newer executor instance (C19).
func (m *Manager) RecordInstance(ctx context.Context, sandboxID string, inst contract.ExecutorInstance) (contract.RecordInstanceResult, error) {
	if sandboxID == "" || inst.InstanceID == "" || inst.StartedAt.IsZero() {
		return contract.RecordInstanceResult{}, fmt.Errorf("record executor instance: %w", contract.ErrInvalidArgument)
	}
	rec, advanced, err := m.store.UpdateInstanceIfNewer(ctx, sandboxID, inst.InstanceID, inst.StartedAt.UTC(), m.clock.Now().UTC())
	if err != nil {
		if errors.Is(err, ErrRecordNotFound) {
			return contract.RecordInstanceResult{}, fmt.Errorf("record executor instance: %w", contract.ErrNotFound.With("sandbox_id", sandboxID))
		}
		return contract.RecordInstanceResult{}, fmt.Errorf("update sandbox executor instance: %w", err)
	}
	return contract.RecordInstanceResult{Advanced: advanced, Sandbox: rec.Sandbox}, nil
}

// Drain asks the sandbox to stop taking new work.
func (m *Manager) Drain(ctx context.Context, workspaceID, sandboxID string) error {
	endpoint, key, err := m.resolveTarget(ctx, workspaceID, sandboxID)
	if err != nil {
		return err
	}
	if err := m.client.Drain(ctx, endpoint, key); err != nil {
		return fmt.Errorf("drain sandbox %s: %w", sandboxID, err)
	}
	return nil
}

// Shutdown asks the sandbox program to exit.
func (m *Manager) Shutdown(ctx context.Context, workspaceID, sandboxID string) error {
	endpoint, key, err := m.resolveTarget(ctx, workspaceID, sandboxID)
	if err != nil {
		return err
	}
	if err := m.client.Shutdown(ctx, endpoint, key); err != nil {
		return fmt.Errorf("shutdown sandbox %s: %w", sandboxID, err)
	}
	return nil
}

// Delete removes the vendor instance and soft-deletes the record; its conversations are closed
// through OutboxTopicDiskLost (C27).
func (m *Manager) Delete(ctx context.Context, workspaceID, sandboxID string) error {
	rec, err := m.loadAuthorized(ctx, workspaceID, sandboxID)
	if err != nil {
		return err
	}
	if m.vendor != nil && rec.Sandbox.VendorInstanceID != "" {
		err := m.vendor.DeleteInstance(ctx, rec.Sandbox.VendorInstanceID)
		if err != nil && !errors.Is(err, ErrVendorInstanceNotFound) {
			return fmt.Errorf("delete vendor sandbox: %w", contract.ErrVendorUnavailable)
		}
	}
	if err := m.store.MarkDeleted(ctx, sandboxID, m.clock.Now().UTC()); err != nil {
		return fmt.Errorf("mark sandbox deleted: %w", err)
	}
	return nil
}

// GenerateTitle proxies ExecutorService.GenerateTitle to the sandbox.
func (m *Manager) GenerateTitle(ctx context.Context, workspaceID, sandboxID, provider, model, text string) (string, error) {
	endpoint, key, err := m.resolveTarget(ctx, workspaceID, sandboxID)
	if err != nil {
		return "", err
	}
	title, err := m.client.GenerateTitle(ctx, endpoint, key, provider, model, text)
	if err != nil {
		return "", fmt.Errorf("generate title on sandbox: %w", err)
	}
	return title, nil
}

// GetProviderAuthStatus proxies ProviderAuthService.GetAuthStatus to the sandbox.
func (m *Manager) GetProviderAuthStatus(ctx context.Context, workspaceID, sandboxID, provider string) ([]contract.ProviderAccount, error) {
	endpoint, key, err := m.resolveTarget(ctx, workspaceID, sandboxID)
	if err != nil {
		return nil, err
	}
	accounts, err := m.client.GetProviderAuthStatus(ctx, endpoint, key, provider)
	if err != nil {
		return nil, fmt.Errorf("get provider auth status: %w", err)
	}
	return accounts, nil
}

// StartProviderLogin proxies ProviderAuthService.StartLogin to the sandbox.
func (m *Manager) StartProviderLogin(ctx context.Context, workspaceID, sandboxID, provider string) (contract.ProviderLoginSession, error) {
	endpoint, key, err := m.resolveTarget(ctx, workspaceID, sandboxID)
	if err != nil {
		return contract.ProviderLoginSession{}, err
	}
	sess, err := m.client.StartProviderLogin(ctx, endpoint, key, provider)
	if err != nil {
		return contract.ProviderLoginSession{}, fmt.Errorf("start provider login: %w", err)
	}
	return sess, nil
}

// GetProviderLoginSession proxies ProviderAuthService.GetLoginSession to the sandbox.
func (m *Manager) GetProviderLoginSession(ctx context.Context, workspaceID, sandboxID, loginID string) (contract.ProviderLoginSession, error) {
	endpoint, key, err := m.resolveTarget(ctx, workspaceID, sandboxID)
	if err != nil {
		return contract.ProviderLoginSession{}, err
	}
	sess, err := m.client.GetProviderLoginSession(ctx, endpoint, key, loginID)
	if err != nil {
		return contract.ProviderLoginSession{}, fmt.Errorf("get provider login session: %w", err)
	}
	return sess, nil
}

// SubmitProviderAuthCode proxies ProviderAuthService.SubmitAuthCode to the sandbox (never stored or logged).
func (m *Manager) SubmitProviderAuthCode(ctx context.Context, workspaceID, sandboxID, loginID, code string) (contract.ProviderLoginSession, error) {
	endpoint, key, err := m.resolveTarget(ctx, workspaceID, sandboxID)
	if err != nil {
		return contract.ProviderLoginSession{}, err
	}
	sess, err := m.client.SubmitProviderAuthCode(ctx, endpoint, key, loginID, code)
	if err != nil {
		return contract.ProviderLoginSession{}, fmt.Errorf("submit provider auth code: %w", err)
	}
	return sess, nil
}

// CancelProviderLogin proxies ProviderAuthService.CancelLogin to the sandbox.
func (m *Manager) CancelProviderLogin(ctx context.Context, workspaceID, sandboxID, loginID string) (contract.ProviderLoginSession, error) {
	endpoint, key, err := m.resolveTarget(ctx, workspaceID, sandboxID)
	if err != nil {
		return contract.ProviderLoginSession{}, err
	}
	sess, err := m.client.CancelProviderLogin(ctx, endpoint, key, loginID)
	if err != nil {
		return contract.ProviderLoginSession{}, fmt.Errorf("cancel provider login: %w", err)
	}
	return sess, nil
}

// LogoutProvider proxies ProviderAuthService.Logout to the sandbox.
func (m *Manager) LogoutProvider(ctx context.Context, workspaceID, sandboxID, provider string) error {
	endpoint, key, err := m.resolveTarget(ctx, workspaceID, sandboxID)
	if err != nil {
		return err
	}
	if err := m.client.LogoutProvider(ctx, endpoint, key, provider); err != nil {
		return fmt.Errorf("logout provider: %w", err)
	}
	return nil
}

// ReportProviderLoginProgress records a sandbox-reported provider login state change (§5.5).
func (m *Manager) ReportProviderLoginProgress(ctx context.Context, in *contract.LoginProgressInput) error {
	if in == nil || in.SandboxID == "" || in.LoginID == "" {
		return fmt.Errorf("report login progress: %w", contract.ErrInvalidArgument)
	}
	if _, err := m.loadByID(ctx, in.SandboxID); err != nil {
		return err
	}
	return nil
}

func (m *Manager) resolveTarget(ctx context.Context, workspaceID, sandboxID string) (endpointURL, controlKey string, err error) {
	rec, err := m.loadAuthorized(ctx, workspaceID, sandboxID)
	if err != nil {
		return "", "", err
	}
	if rec.Sandbox.EndpointURL == "" {
		return "", "", fmt.Errorf("resolve sandbox target: %w", contract.ErrSandboxUnavailable.With("sandbox_id", sandboxID))
	}
	return rec.Sandbox.EndpointURL, rec.ControlKey, nil
}

func (m *Manager) loadAuthorized(ctx context.Context, workspaceID, sandboxID string) (Record, error) {
	rec, err := m.loadByID(ctx, sandboxID)
	if err != nil {
		return Record{}, err
	}
	if workspaceID != "" && rec.Sandbox.WorkspaceID != workspaceID {
		return Record{}, fmt.Errorf("authorize sandbox %s: %w", sandboxID, contract.ErrPermissionDenied.With("sandbox_id", sandboxID))
	}
	return rec, nil
}

func (m *Manager) loadByID(ctx context.Context, sandboxID string) (Record, error) {
	if sandboxID == "" {
		return Record{}, fmt.Errorf("load sandbox: %w", contract.ErrInvalidArgument.With("field", "sandbox_id"))
	}
	rec, err := m.store.Get(ctx, sandboxID)
	if err != nil {
		if errors.Is(err, ErrRecordNotFound) {
			return Record{}, fmt.Errorf("load sandbox: %w", contract.ErrNotFound.With("sandbox_id", sandboxID))
		}
		return Record{}, fmt.Errorf("get sandbox %s: %w", sandboxID, err)
	}
	if rec.Sandbox.State == contract.StateDeleted {
		return Record{}, fmt.Errorf("load sandbox: %w", contract.ErrNotFound.With("sandbox_id", sandboxID))
	}
	return rec, nil
}

func liveSandboxes(recs []Record) []contract.Sandbox {
	out := make([]contract.Sandbox, 0, len(recs))
	for i := range recs {
		if recs[i].Sandbox.State == contract.StateDeleted {
			continue
		}
		out = append(out, recs[i].Sandbox)
	}
	return out
}

func isValidReportedStatus(status string) bool {
	return status == contract.StatusStarting || status == contract.StatusRunning || status == contract.StatusFailed
}

func randomHex(numBytes int) (string, error) {
	buf := make([]byte, numBytes)
	if _, err := io.ReadFull(rand.Reader, buf); err != nil {
		return "", fmt.Errorf("generate random bytes: %w", err)
	}
	return hex.EncodeToString(buf), nil
}

// provision creates a vendor instance for sandboxID with a fresh control key and sandbox token.
func (m *Manager) provision(ctx context.Context, workspaceID, sandboxID string, tpl *contract.Template) (VendorInstance, string, error) {
	controlKey, err := randomHex(32)
	if err != nil {
		return VendorInstance{}, "", fmt.Errorf("generate control key: %w", err)
	}
	sbToken, err := m.signer.SignSandboxToken(workspaceID, sandboxID)
	if err != nil {
		return VendorInstance{}, "", fmt.Errorf("sign sandbox token: %w", err)
	}
	vInst, err := m.vendor.CreateInstance(ctx, &VendorCreateRequest{
		Name:         "batonai-" + sandboxID,
		Template:     tpl.VendorTemplateName,
		InstanceType: tpl.InstanceType,
		// The image runs as root, so Agent37 would otherwise mount the disk at /root.
		MountPath: sandboxMountPath,
		Env: map[string]string{
			"BATONAI_SERVER_URL":          m.cfg.ServerPublicURL,
			"BATONAI_SANDBOX_TOKEN":       sbToken,
			"BATONAI_SANDBOX_CONTROL_KEY": controlKey,
			"BATONAI_SANDBOX_HOME":        sandboxMountPath + "/batonai",
		},
	})
	if err != nil {
		return VendorInstance{}, "", fmt.Errorf("provision vendor sandbox: %w", contract.ErrVendorUnavailable.With("vendor", m.vendor.Name()))
	}
	return vInst, controlKey, nil
}

// cleanupOrphanInstance best-effort deletes a freshly provisioned vendor instance when persisting
// its database row fails or the caller context has already been canceled.
func (m *Manager) cleanupOrphanInstance(ctx context.Context, vendorInstanceID string) error {
	if m.vendor == nil || vendorInstanceID == "" {
		return nil
	}
	cleanCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), 10*time.Second)
	defer cancel()
	if err := m.vendor.DeleteInstance(cleanCtx, vendorInstanceID); err != nil {
		return fmt.Errorf("delete orphan vendor instance %s: %w", vendorInstanceID, err)
	}
	return nil
}

// replaceInstance provisions a new vendor instance for a sandbox whose instance the vendor lost.
// The old disk is gone, so conversations on it are closed through OutboxTopicDiskLost (C27).
func (m *Manager) replaceInstance(ctx context.Context, rec *Record) (contract.Sandbox, error) {
	now := m.clock.Now().UTC()
	kind := rec.Sandbox.Kind
	if kind == "" {
		kind = contract.KindAgent
	}
	tpl, err := m.resolveTemplate(kind, rec.Sandbox.Template)
	if err != nil {
		// Fall back to default template only if the previously recorded template was retired.
		tpl, err = m.resolveTemplate(kind, "")
		if err != nil {
			return contract.Sandbox{}, fmt.Errorf("resolve replacement sandbox template: %w", err)
		}
	}
	vInst, controlKey, err := m.provision(ctx, rec.Sandbox.WorkspaceID, rec.Sandbox.ID, &tpl)
	if err != nil {
		return contract.Sandbox{}, err
	}
	if err := m.store.ReplaceVendorInstance(ctx, rec.Sandbox.ID, vInst, controlKey, contract.StateProvisioning, now); err != nil {
		if cleanErr := m.cleanupOrphanInstance(ctx, vInst.VendorInstanceID); cleanErr != nil {
			return contract.Sandbox{}, fmt.Errorf("record replaced vendor instance: %w; cleanup orphan vendor instance %s: %w", err, vInst.VendorInstanceID, cleanErr)
		}
		return contract.Sandbox{}, fmt.Errorf("record replaced vendor instance: %w", err)
	}
	sb := rec.Sandbox
	sb.VendorInstanceID = vInst.VendorInstanceID
	sb.EndpointURL = vInst.EndpointURL
	sb.State = contract.StateProvisioning
	sb.InstanceID = ""
	sb.InstanceStartedAt = nil
	sb.UpdatedAt = now
	return sb, nil
}

func (m *Manager) resolveTemplate(kind, requested string) (contract.Template, error) {
	key := strings.TrimSpace(requested)
	if key == "" {
		for i := range m.templates {
			if m.templates[i].Kind == kind && m.templates[i].IsDefault {
				return m.templates[i], nil
			}
		}
		for i := range m.templates {
			if m.templates[i].Kind == kind {
				return m.templates[i], nil
			}
		}
		return contract.Template{}, fmt.Errorf("resolve default sandbox template: %w", contract.ErrUnknownTemplate.With("kind", kind))
	}
	for i := range m.templates {
		t := &m.templates[i]
		if t.Kind != kind {
			continue
		}
		if t.ID == key || t.VendorTemplateName == key {
			return *t, nil
		}
	}
	return contract.Template{}, fmt.Errorf("resolve sandbox template %q: %w", key, contract.ErrUnknownTemplate.With("template", key))
}

func normalizeCatalog(in []contract.Template, defaultVendorTemplate string) []contract.Template {
	if len(in) == 0 {
		vendorName := strings.TrimSpace(defaultVendorTemplate)
		if vendorName == "" {
			vendorName = "batonai-agent"
		}
		return []contract.Template{
			{
				ID:                 "agent",
				DisplayName:        "Agent (Base)",
				Description:        "Default BatonAI coding-agent sandbox.",
				Kind:               contract.KindAgent,
				Vendor:             contract.VendorAgent37,
				VendorTemplateName: vendorName,
				DefaultPort:        8080,
				InstanceType:       "vm",
				IsDefault:          true,
			},
		}
	}
	out := make([]contract.Template, len(in))
	for i := range in {
		out[i] = in[i]
		out[i].Tags = slices.Clone(in[i].Tags)
	}
	return out
}
