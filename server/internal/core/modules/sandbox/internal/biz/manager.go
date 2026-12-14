package biz

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/chovy-ai/batonai/server/internal/core/modules/sandbox/contract"
)

// ErrRecordNotFound is returned by Store implementations when a sandbox row does not exist.
var ErrRecordNotFound = errors.New("sandbox record not found")

// Record is the persisted sandbox row including the encrypted control_key.
type Record struct {
	Sandbox              contract.Sandbox
	ControlKeyCiphertext []byte
}

// Store is the single-module PostgreSQL repository interface for sandbox.
type Store interface {
	Insert(ctx context.Context, rec *Record) error
	Get(ctx context.Context, id string) (Record, error)
	ListByWorkspace(ctx context.Context, workspaceID string) ([]Record, error)
	UpdateRegistration(ctx context.Context, id, version string, updatedAt time.Time) error
	UpdateStatus(ctx context.Context, id, status string, idle bool, reason string, updatedAt time.Time) error
	UpdateEndpointAndStatus(ctx context.Context, id, endpointURL, status string, updatedAt time.Time) error
	UpdateInstanceIfNewer(ctx context.Context, id, instanceID string, startedAt, updatedAt time.Time) (Record, bool, error)
	MarkDeleted(ctx context.Context, id string, updatedAt time.Time) error
}

// VendorCreateRequest provisions one remote cloud sandbox instance.
type VendorCreateRequest struct {
	Name     string
	Template string
	Env      map[string]string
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

// SandboxClient invokes Connect endpoints inside the sandbox (SandboxService, ExecutorService, ProviderAuthService).
type SandboxClient interface {
	Drain(ctx context.Context, endpointURL, controlKey string) error
	Shutdown(ctx context.Context, endpointURL, controlKey string) error

	OpenSession(ctx context.Context, endpointURL, controlKey string, in *contract.OpenSessionInput) (contract.ExecutorInstance, error)
	SendTurn(ctx context.Context, endpointURL, controlKey string, in *contract.SendTurnInput) (contract.SendTurnResult, error)
	SteerTurn(ctx context.Context, endpointURL, controlKey string, in *contract.SteerTurnInput) (contract.ExecutorInstance, error)
	RespondInteraction(ctx context.Context, endpointURL, controlKey string, in *contract.RespondInteractionInput) (contract.ExecutorInstance, error)
	SetPermissionMode(ctx context.Context, endpointURL, controlKey, nativeSessionID, mode string) (contract.ExecutorInstance, error)
	InterruptTurn(ctx context.Context, endpointURL, controlKey, nativeSessionID, turnID string) (contract.ExecutorInstance, error)
	StopBackgroundTasks(ctx context.Context, endpointURL, controlKey, nativeSessionID string, taskRefs []string) (contract.ExecutorInstance, error)
	CloseSession(ctx context.Context, endpointURL, controlKey, nativeSessionID string) (contract.ExecutorInstance, error)
	GenerateTitle(ctx context.Context, endpointURL, controlKey, provider, model, text string) (string, error)

	GetProviderAuthStatus(ctx context.Context, endpointURL, controlKey, provider string) ([]contract.ProviderAccount, error)
	StartProviderLogin(ctx context.Context, endpointURL, controlKey, provider string) (contract.ProviderLoginSession, error)
	GetProviderLoginSession(ctx context.Context, endpointURL, controlKey, loginID string) (contract.ProviderLoginSession, error)
	SubmitProviderAuthCode(ctx context.Context, endpointURL, controlKey, loginID, code string) (contract.ProviderLoginSession, error)
	CancelProviderLogin(ctx context.Context, endpointURL, controlKey, loginID string) (contract.ProviderLoginSession, error)
	LogoutProvider(ctx context.Context, endpointURL, controlKey, provider string) error
}

// TokenSigner signs sandbox Bearer tokens verified by the gateway.
type TokenSigner interface {
	SignSandboxToken(workspaceID, sandboxID string, expiresAt time.Time) (string, error)
}

// IDGen generates unique sandbox IDs.
type IDGen interface {
	NewID() (string, error)
}

// Clock returns current UTC time.
type Clock interface {
	Now() time.Time
}

// ManagerConfig configures default template, public server URL, and token lifetimes.
type ManagerConfig struct {
	ServerPublicURL string
	DefaultTemplate string
	TokenTTL        time.Duration
}

// Manager implements contract.Service.
type Manager struct {
	store  Store
	vendor Vendor
	client SandboxClient
	sealer *KeySealer
	signer TokenSigner
	ids    IDGen
	clock  Clock
	cfg    ManagerConfig
}

var _ contract.Service = (*Manager)(nil)

// NewManager constructs a sandbox Manager.
func NewManager(
	store Store,
	vendor Vendor,
	client SandboxClient,
	sealer *KeySealer,
	signer TokenSigner,
	ids IDGen,
	clk Clock,
	cfg ManagerConfig,
) *Manager {
	if cfg.DefaultTemplate == "" {
		cfg.DefaultTemplate = "batonai-agent"
	}
	if cfg.TokenTTL <= 0 {
		cfg.TokenTTL = 30 * 24 * time.Hour
	}
	return &Manager{
		store:  store,
		vendor: vendor,
		client: client,
		sealer: sealer,
		signer: signer,
		ids:    ids,
		clock:  clk,
		cfg:    cfg,
	}
}

// Create provisions a new cloud sandbox via the configured vendor and stores its encrypted control_key.
func (m *Manager) Create(ctx context.Context, in *contract.CreateInput) (contract.Sandbox, error) {
	if in == nil || in.WorkspaceID == "" {
		return contract.Sandbox{}, fmt.Errorf("create sandbox: %w", contract.ErrInvalidArgument.With("field", "workspace_id"))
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

	sandboxID, err := m.ids.NewID()
	if err != nil {
		return contract.Sandbox{}, fmt.Errorf("generate sandbox id: %w", err)
	}
	controlKey, err := randomHex(32)
	if err != nil {
		return contract.Sandbox{}, fmt.Errorf("generate control key: %w", err)
	}
	sealedKey, err := m.sealer.Seal(controlKey)
	if err != nil {
		return contract.Sandbox{}, fmt.Errorf("seal control key: %w", err)
	}
	now := m.clock.Now().UTC()
	sbToken, err := m.signer.SignSandboxToken(in.WorkspaceID, sandboxID, now.Add(m.cfg.TokenTTL))
	if err != nil {
		return contract.Sandbox{}, fmt.Errorf("sign sandbox token: %w", err)
	}

	template := in.Template
	if template == "" {
		template = m.cfg.DefaultTemplate
	}
	vInst, err := m.vendor.CreateInstance(ctx, &VendorCreateRequest{
		Name:     "batonai-" + sandboxID,
		Template: template,
		Env: map[string]string{
			"BATONAI_SERVER_URL":          m.cfg.ServerPublicURL,
			"BATONAI_SANDBOX_TOKEN":       sbToken,
			"BATONAI_SANDBOX_CONTROL_KEY": controlKey,
			"BATONAI_SANDBOX_HOME":        "/home/node/batonai",
			"BATONAI_REGISTRY_MODE":       "rest",
		},
	})
	if err != nil {
		return contract.Sandbox{}, fmt.Errorf("provision vendor sandbox: %w", contract.ErrVendorUnavailable.With("vendor", m.vendor.Name()))
	}

	rec := Record{
		Sandbox: contract.Sandbox{
			ID:               sandboxID,
			WorkspaceID:      in.WorkspaceID,
			UserID:           in.UserID,
			Kind:             kind,
			Vendor:           m.vendor.Name(),
			VendorInstanceID: vInst.VendorInstanceID,
			EndpointURL:      vInst.EndpointURL,
			Status:           contract.StatusStarting,
			CreatedAt:        now,
			UpdatedAt:        now,
		},
		ControlKeyCiphertext: sealedKey,
	}
	if err := m.store.Insert(ctx, &rec); err != nil {
		return contract.Sandbox{}, fmt.Errorf("persist sandbox record: %w", err)
	}
	return rec.Sandbox, nil
}

// Get fetches one sandbox and verifies workspace ownership.
func (m *Manager) Get(ctx context.Context, workspaceID, sandboxID string) (contract.Sandbox, error) {
	rec, err := m.loadAuthorized(ctx, workspaceID, sandboxID)
	if err != nil {
		return contract.Sandbox{}, err
	}
	return rec.Sandbox, nil
}

// List returns all non-deleted sandboxes belonging to workspaceID.
func (m *Manager) List(ctx context.Context, workspaceID string) ([]contract.Sandbox, error) {
	if workspaceID == "" {
		return nil, fmt.Errorf("list sandboxes: %w", contract.ErrInvalidArgument.With("field", "workspace_id"))
	}
	recs, err := m.store.ListByWorkspace(ctx, workspaceID)
	if err != nil {
		return nil, fmt.Errorf("list workspace sandboxes: %w", err)
	}
	out := make([]contract.Sandbox, 0, len(recs))
	for i := range recs {
		if recs[i].Sandbox.Status == contract.StatusDeleted {
			continue
		}
		out = append(out, recs[i].Sandbox)
	}
	return out, nil
}

// EnsureAwake wakes a sleeping/stopped sandbox via its vendor adapter if needed.
func (m *Manager) EnsureAwake(ctx context.Context, workspaceID, sandboxID string) (contract.Sandbox, error) {
	rec, err := m.loadAuthorized(ctx, workspaceID, sandboxID)
	if err != nil {
		return contract.Sandbox{}, err
	}
	if rec.Sandbox.Status == contract.StatusRunning {
		return rec.Sandbox, nil
	}
	if m.vendor != nil && rec.Sandbox.VendorInstanceID != "" {
		vInst, startErr := m.vendor.StartInstance(ctx, rec.Sandbox.VendorInstanceID)
		if startErr != nil {
			return contract.Sandbox{}, fmt.Errorf("wake sandbox %s: %w", sandboxID, contract.ErrVendorUnavailable)
		}
		endpoint := rec.Sandbox.EndpointURL
		if vInst.EndpointURL != "" {
			endpoint = vInst.EndpointURL
		}
		now := m.clock.Now().UTC()
		if err := m.store.UpdateEndpointAndStatus(ctx, sandboxID, endpoint, contract.StatusStarting, now); err != nil {
			return contract.Sandbox{}, fmt.Errorf("update woken sandbox: %w", err)
		}
		rec.Sandbox.EndpointURL = endpoint
		rec.Sandbox.Status = contract.StatusStarting
		rec.Sandbox.UpdatedAt = now
	}
	return rec.Sandbox, nil
}

// Register handles a sandbox's startup registration announcement.
func (m *Manager) Register(ctx context.Context, in *contract.RegisterInput) (string, error) {
	if in == nil || in.SandboxID == "" {
		return "", fmt.Errorf("register sandbox: %w", contract.ErrInvalidArgument.With("field", "sandbox_id"))
	}
	if in.Kind != contract.KindAgent {
		return "", fmt.Errorf("register sandbox: %w", contract.ErrUnsupportedKind.With("kind", in.Kind))
	}
	if in.Protocol != contract.ProtocolVersion {
		return "", fmt.Errorf("register sandbox: %w", contract.ErrUnsupportedProtocol.With("protocol", in.Protocol))
	}
	if _, err := m.loadByID(ctx, in.SandboxID); err != nil {
		return "", err
	}
	if err := m.store.UpdateRegistration(ctx, in.SandboxID, in.Version, m.clock.Now().UTC()); err != nil {
		return "", fmt.Errorf("update sandbox registration: %w", err)
	}
	return in.SandboxID, nil
}

// RecordStatus persists the latest status and idle flag reported by the sandbox.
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

// RecordInstance monotonically switches the sandbox's active executor instance when started_at is strictly newer (C19).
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

// Drain instructs the sandbox to stop accepting new sessions/turns.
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

// Shutdown instructs the sandbox process to exit gracefully.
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

// Delete removes the vendor instance and marks the sandbox record deleted.
func (m *Manager) Delete(ctx context.Context, workspaceID, sandboxID string) error {
	rec, err := m.loadAuthorized(ctx, workspaceID, sandboxID)
	if err != nil {
		return err
	}
	if m.vendor != nil && rec.Sandbox.VendorInstanceID != "" {
		if err := m.vendor.DeleteInstance(ctx, rec.Sandbox.VendorInstanceID); err != nil {
			return fmt.Errorf("delete vendor sandbox: %w", contract.ErrVendorUnavailable)
		}
	}
	if err := m.store.MarkDeleted(ctx, sandboxID, m.clock.Now().UTC()); err != nil {
		return fmt.Errorf("mark sandbox deleted: %w", err)
	}
	return nil
}

// OpenSession proxies ExecutorService.Open to the sandbox and records instance metadata.
func (m *Manager) OpenSession(ctx context.Context, in *contract.OpenSessionInput) (contract.ExecutorInstance, error) {
	endpoint, key, err := m.resolveTarget(ctx, in.WorkspaceID, in.SandboxID)
	if err != nil {
		return contract.ExecutorInstance{}, err
	}
	inst, err := m.client.OpenSession(ctx, endpoint, key, in)
	if err != nil {
		return contract.ExecutorInstance{}, fmt.Errorf("open session on sandbox: %w", err)
	}
	m.observeInstance(ctx, in.SandboxID, inst)
	return inst, nil
}

// SendTurn proxies ExecutorService.Send idempotently to the sandbox.
func (m *Manager) SendTurn(ctx context.Context, in *contract.SendTurnInput) (contract.SendTurnResult, error) {
	endpoint, key, err := m.resolveTarget(ctx, in.WorkspaceID, in.SandboxID)
	if err != nil {
		return contract.SendTurnResult{}, err
	}
	res, err := m.client.SendTurn(ctx, endpoint, key, in)
	if err != nil {
		return contract.SendTurnResult{}, fmt.Errorf("send turn on sandbox: %w", err)
	}
	m.observeInstance(ctx, in.SandboxID, res.Instance)
	return res, nil
}

// SteerTurn proxies ExecutorService.Steer idempotently to the sandbox.
func (m *Manager) SteerTurn(ctx context.Context, in *contract.SteerTurnInput) (contract.ExecutorInstance, error) {
	endpoint, key, err := m.resolveTarget(ctx, in.WorkspaceID, in.SandboxID)
	if err != nil {
		return contract.ExecutorInstance{}, err
	}
	inst, err := m.client.SteerTurn(ctx, endpoint, key, in)
	if err != nil {
		return contract.ExecutorInstance{}, fmt.Errorf("steer turn on sandbox: %w", err)
	}
	m.observeInstance(ctx, in.SandboxID, inst)
	return inst, nil
}

// RespondInteraction proxies ExecutorService.Respond idempotently to the sandbox.
func (m *Manager) RespondInteraction(ctx context.Context, in *contract.RespondInteractionInput) (contract.ExecutorInstance, error) {
	endpoint, key, err := m.resolveTarget(ctx, in.WorkspaceID, in.SandboxID)
	if err != nil {
		return contract.ExecutorInstance{}, err
	}
	inst, err := m.client.RespondInteraction(ctx, endpoint, key, in)
	if err != nil {
		return contract.ExecutorInstance{}, fmt.Errorf("respond interaction on sandbox: %w", err)
	}
	m.observeInstance(ctx, in.SandboxID, inst)
	return inst, nil
}

// SetPermissionMode proxies ExecutorService.SetPermissionMode to the sandbox.
func (m *Manager) SetPermissionMode(ctx context.Context, workspaceID, sandboxID, nativeSessionID, mode string) (contract.ExecutorInstance, error) {
	endpoint, key, err := m.resolveTarget(ctx, workspaceID, sandboxID)
	if err != nil {
		return contract.ExecutorInstance{}, err
	}
	inst, err := m.client.SetPermissionMode(ctx, endpoint, key, nativeSessionID, mode)
	if err != nil {
		return contract.ExecutorInstance{}, fmt.Errorf("set permission mode on sandbox: %w", err)
	}
	m.observeInstance(ctx, sandboxID, inst)
	return inst, nil
}

// InterruptTurn proxies ExecutorService.Interrupt idempotently to the sandbox.
func (m *Manager) InterruptTurn(ctx context.Context, workspaceID, sandboxID, nativeSessionID, turnID string) (contract.ExecutorInstance, error) {
	endpoint, key, err := m.resolveTarget(ctx, workspaceID, sandboxID)
	if err != nil {
		return contract.ExecutorInstance{}, err
	}
	inst, err := m.client.InterruptTurn(ctx, endpoint, key, nativeSessionID, turnID)
	if err != nil {
		return contract.ExecutorInstance{}, fmt.Errorf("interrupt turn on sandbox: %w", err)
	}
	m.observeInstance(ctx, sandboxID, inst)
	return inst, nil
}

// StopBackgroundTasks proxies ExecutorService.StopBackgroundTasks to the sandbox.
func (m *Manager) StopBackgroundTasks(ctx context.Context, workspaceID, sandboxID, nativeSessionID string, taskRefs []string) (contract.ExecutorInstance, error) {
	endpoint, key, err := m.resolveTarget(ctx, workspaceID, sandboxID)
	if err != nil {
		return contract.ExecutorInstance{}, err
	}
	inst, err := m.client.StopBackgroundTasks(ctx, endpoint, key, nativeSessionID, taskRefs)
	if err != nil {
		return contract.ExecutorInstance{}, fmt.Errorf("stop background tasks on sandbox: %w", err)
	}
	m.observeInstance(ctx, sandboxID, inst)
	return inst, nil
}

// CloseSession proxies ExecutorService.Close to the sandbox.
func (m *Manager) CloseSession(ctx context.Context, workspaceID, sandboxID, nativeSessionID string) (contract.ExecutorInstance, error) {
	endpoint, key, err := m.resolveTarget(ctx, workspaceID, sandboxID)
	if err != nil {
		return contract.ExecutorInstance{}, err
	}
	inst, err := m.client.CloseSession(ctx, endpoint, key, nativeSessionID)
	if err != nil {
		return contract.ExecutorInstance{}, fmt.Errorf("close session on sandbox: %w", err)
	}
	m.observeInstance(ctx, sandboxID, inst)
	return inst, nil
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
	key, err := m.sealer.Open(rec.ControlKeyCiphertext)
	if err != nil {
		return "", "", fmt.Errorf("open control key: %w", err)
	}
	return rec.Sandbox.EndpointURL, key, nil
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
	if rec.Sandbox.Status == contract.StatusDeleted {
		return Record{}, fmt.Errorf("load sandbox: %w", contract.ErrNotFound.With("sandbox_id", sandboxID))
	}
	return rec, nil
}

func (m *Manager) observeInstance(ctx context.Context, sandboxID string, inst contract.ExecutorInstance) {
	if inst.InstanceID == "" || inst.StartedAt.IsZero() {
		return
	}
	_, _, _ = m.store.UpdateInstanceIfNewer(ctx, sandboxID, inst.InstanceID, inst.StartedAt.UTC(), m.clock.Now().UTC()) //nolint:errcheck // best-effort monotonic instance refresh from RPC response
}

func isValidReportedStatus(status string) bool {
	return status == contract.StatusStarting || status == contract.StatusRunning || status == contract.StatusFailed
}
