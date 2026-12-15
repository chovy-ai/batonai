// Package sandbox implements the Kitex CloudSandboxService handler.
package sandbox

import (
	"context"
	"fmt"

	"google.golang.org/protobuf/types/known/timestamppb"

	cloudsandboxv1 "github.com/chovy-ai/batonai/server/gen/kitex_gen/batonai/cloudsandbox/v1"
	"github.com/chovy-ai/batonai/server/internal/core/flow"
	"github.com/chovy-ai/batonai/server/internal/core/modules/sandbox/contract"
	"github.com/chovy-ai/batonai/server/internal/framework/principal"
)

// Handler translates Kitex CloudSandboxService RPCs onto sandbox/contract.Service.
type Handler struct {
	svc   contract.Service
	flows *flow.Flows
}

var _ cloudsandboxv1.CloudSandboxService = (*Handler)(nil)

// New constructs a CloudSandboxService Kitex handler.
func New(svc contract.Service, flows *flow.Flows) *Handler {
	return &Handler{svc: svc, flows: flows}
}

// CreateSandbox provisions a new sandbox in the caller's workspace.
func (h *Handler) CreateSandbox(ctx context.Context, req *cloudsandboxv1.CreateSandboxRequest) (*cloudsandboxv1.CreateSandboxResponse, error) {
	wsID, userID, err := requireWorkspaceCaller(ctx)
	if err != nil {
		return nil, err
	}
	sb, err := h.svc.Create(ctx, &contract.CreateInput{
		WorkspaceID: wsID,
		UserID:      userID,
		Kind:        req.GetKind(),
		Vendor:      req.GetVendor(),
		Template:    req.GetTemplate(),
	})
	if err != nil {
		return nil, fmt.Errorf("create sandbox: %w", err)
	}
	return &cloudsandboxv1.CreateSandboxResponse{Sandbox: toProtoSandbox(&sb)}, nil
}

// GetSandbox returns one sandbox owned by the caller's workspace.
func (h *Handler) GetSandbox(ctx context.Context, req *cloudsandboxv1.GetSandboxRequest) (*cloudsandboxv1.GetSandboxResponse, error) {
	wsID, _, err := requireWorkspaceCaller(ctx)
	if err != nil {
		return nil, err
	}
	sb, err := h.svc.Get(ctx, wsID, req.GetSandboxId())
	if err != nil {
		return nil, fmt.Errorf("get sandbox: %w", err)
	}
	return &cloudsandboxv1.GetSandboxResponse{Sandbox: toProtoSandbox(&sb)}, nil
}

// ListSandboxes lists active sandboxes in the caller's workspace.
func (h *Handler) ListSandboxes(ctx context.Context, _ *cloudsandboxv1.ListSandboxesRequest) (*cloudsandboxv1.ListSandboxesResponse, error) {
	wsID, _, err := requireWorkspaceCaller(ctx)
	if err != nil {
		return nil, err
	}
	list, err := h.svc.List(ctx, wsID)
	if err != nil {
		return nil, fmt.Errorf("list sandboxes: %w", err)
	}
	out := make([]*cloudsandboxv1.Sandbox, 0, len(list))
	for i := range list {
		out = append(out, toProtoSandbox(&list[i]))
	}
	return &cloudsandboxv1.ListSandboxesResponse{Sandboxes: out}, nil
}

// ListSandboxTemplates lists configured sandbox templates available for provisioning.
func (h *Handler) ListSandboxTemplates(ctx context.Context, req *cloudsandboxv1.ListSandboxTemplatesRequest) (*cloudsandboxv1.ListSandboxTemplatesResponse, error) {
	if _, _, err := requireWorkspaceCaller(ctx); err != nil {
		return nil, err
	}
	templates, err := h.svc.ListTemplates(ctx, req.GetKind())
	if err != nil {
		return nil, fmt.Errorf("list sandbox templates: %w", err)
	}
	out := make([]*cloudsandboxv1.SandboxTemplate, 0, len(templates))
	for i := range templates {
		out = append(out, toProtoSandboxTemplate(&templates[i]))
	}
	return &cloudsandboxv1.ListSandboxTemplatesResponse{Templates: out}, nil
}

// RegisterSandbox records a sandbox process startup announcement (caller must be kind=sandbox).
func (h *Handler) RegisterSandbox(ctx context.Context, req *cloudsandboxv1.RegisterSandboxRequest) (*cloudsandboxv1.RegisterSandboxResponse, error) {
	sandboxID, err := requireSandboxCaller(ctx, "")
	if err != nil {
		return nil, err
	}
	id, err := h.flows.RegisterSandbox(ctx, &contract.RegisterInput{
		SandboxID: sandboxID,
		Kind:      req.GetKind(),
		Version:   req.GetVersion(),
		Protocol:  req.GetProtocol(),
		DiskID:    req.GetDiskId(),
	})
	if err != nil {
		return nil, fmt.Errorf("register sandbox: %w", err)
	}
	return &cloudsandboxv1.RegisterSandboxResponse{SandboxId: id}, nil
}

// ReportSandboxStatus updates lifecycle and idle state reported by the sandbox itself.
func (h *Handler) ReportSandboxStatus(ctx context.Context, req *cloudsandboxv1.ReportSandboxStatusRequest) (*cloudsandboxv1.ReportSandboxStatusResponse, error) {
	sandboxID, err := requireSandboxCaller(ctx, req.GetSandboxId())
	if err != nil {
		return nil, err
	}
	if err := h.svc.RecordStatus(ctx, &contract.RecordStatusInput{
		SandboxID: sandboxID,
		Status:    req.GetStatus(),
		Idle:      req.GetIdle(),
		Reason:    req.GetReason(),
	}); err != nil {
		return nil, fmt.Errorf("report sandbox status: %w", err)
	}
	return &cloudsandboxv1.ReportSandboxStatusResponse{}, nil
}

// DrainSandbox instructs a sandbox to stop accepting new turns.
func (h *Handler) DrainSandbox(ctx context.Context, req *cloudsandboxv1.DrainSandboxRequest) (*cloudsandboxv1.DrainSandboxResponse, error) {
	wsID, _, err := requireWorkspaceCaller(ctx)
	if err != nil {
		return nil, err
	}
	if err := h.svc.Drain(ctx, wsID, req.GetSandboxId()); err != nil {
		return nil, fmt.Errorf("drain sandbox: %w", err)
	}
	return &cloudsandboxv1.DrainSandboxResponse{}, nil
}

// ShutdownSandbox instructs a sandbox process to stop gracefully.
func (h *Handler) ShutdownSandbox(ctx context.Context, req *cloudsandboxv1.ShutdownSandboxRequest) (*cloudsandboxv1.ShutdownSandboxResponse, error) {
	wsID, _, err := requireWorkspaceCaller(ctx)
	if err != nil {
		return nil, err
	}
	if err := h.svc.Shutdown(ctx, wsID, req.GetSandboxId()); err != nil {
		return nil, fmt.Errorf("shutdown sandbox: %w", err)
	}
	return &cloudsandboxv1.ShutdownSandboxResponse{}, nil
}

// DeleteSandbox deletes a sandbox instance from the vendor and database.
func (h *Handler) DeleteSandbox(ctx context.Context, req *cloudsandboxv1.DeleteSandboxRequest) (*cloudsandboxv1.DeleteSandboxResponse, error) {
	wsID, _, err := requireWorkspaceCaller(ctx)
	if err != nil {
		return nil, err
	}
	if err := h.svc.Delete(ctx, wsID, req.GetSandboxId()); err != nil {
		return nil, fmt.Errorf("delete sandbox: %w", err)
	}
	return &cloudsandboxv1.DeleteSandboxResponse{}, nil
}

// GetProviderAuthStatus queries provider CLI login status inside the sandbox.
func (h *Handler) GetProviderAuthStatus(ctx context.Context, req *cloudsandboxv1.GetProviderAuthStatusRequest) (*cloudsandboxv1.GetProviderAuthStatusResponse, error) {
	wsID, _, err := requireWorkspaceCaller(ctx)
	if err != nil {
		return nil, err
	}
	accounts, err := h.svc.GetProviderAuthStatus(ctx, wsID, req.GetSandboxId(), req.GetProvider())
	if err != nil {
		return nil, fmt.Errorf("get provider auth status: %w", err)
	}
	out := make([]*cloudsandboxv1.ProviderAccount, 0, len(accounts))
	for _, a := range accounts {
		out = append(out, &cloudsandboxv1.ProviderAccount{
			Provider: a.Provider,
			LoggedIn: a.LoggedIn,
			Account:  a.Account,
			Detail:   a.Detail,
		})
	}
	return &cloudsandboxv1.GetProviderAuthStatusResponse{Accounts: out}, nil
}

// StartProviderLogin initiates provider CLI login inside the sandbox.
func (h *Handler) StartProviderLogin(ctx context.Context, req *cloudsandboxv1.StartProviderLoginRequest) (*cloudsandboxv1.StartProviderLoginResponse, error) {
	wsID, _, err := requireWorkspaceCaller(ctx)
	if err != nil {
		return nil, err
	}
	sess, err := h.svc.StartProviderLogin(ctx, wsID, req.GetSandboxId(), req.GetProvider())
	if err != nil {
		return nil, fmt.Errorf("start provider login: %w", err)
	}
	return &cloudsandboxv1.StartProviderLoginResponse{Session: toProtoLoginSession(&sess)}, nil
}

// GetProviderLoginSession fetches current login session progress from the sandbox.
func (h *Handler) GetProviderLoginSession(ctx context.Context, req *cloudsandboxv1.GetProviderLoginSessionRequest) (*cloudsandboxv1.GetProviderLoginSessionResponse, error) {
	wsID, _, err := requireWorkspaceCaller(ctx)
	if err != nil {
		return nil, err
	}
	sess, err := h.svc.GetProviderLoginSession(ctx, wsID, req.GetSandboxId(), req.GetLoginId())
	if err != nil {
		return nil, fmt.Errorf("get provider login session: %w", err)
	}
	return &cloudsandboxv1.GetProviderLoginSessionResponse{Session: toProtoLoginSession(&sess)}, nil
}

// SubmitProviderAuthCode forwards a user auth code directly in memory to the sandbox executor.
func (h *Handler) SubmitProviderAuthCode(ctx context.Context, req *cloudsandboxv1.SubmitProviderAuthCodeRequest) (*cloudsandboxv1.SubmitProviderAuthCodeResponse, error) {
	wsID, _, err := requireWorkspaceCaller(ctx)
	if err != nil {
		return nil, err
	}
	sess, err := h.svc.SubmitProviderAuthCode(ctx, wsID, req.GetSandboxId(), req.GetLoginId(), req.GetCode())
	if err != nil {
		return nil, fmt.Errorf("submit provider auth code: %w", err)
	}
	return &cloudsandboxv1.SubmitProviderAuthCodeResponse{Session: toProtoLoginSession(&sess)}, nil
}

// CancelProviderLogin cancels a running provider login inside the sandbox.
func (h *Handler) CancelProviderLogin(ctx context.Context, req *cloudsandboxv1.CancelProviderLoginRequest) (*cloudsandboxv1.CancelProviderLoginResponse, error) {
	wsID, _, err := requireWorkspaceCaller(ctx)
	if err != nil {
		return nil, err
	}
	sess, err := h.svc.CancelProviderLogin(ctx, wsID, req.GetSandboxId(), req.GetLoginId())
	if err != nil {
		return nil, fmt.Errorf("cancel provider login: %w", err)
	}
	return &cloudsandboxv1.CancelProviderLoginResponse{Session: toProtoLoginSession(&sess)}, nil
}

// LogoutProvider signs out a provider CLI inside the sandbox.
func (h *Handler) LogoutProvider(ctx context.Context, req *cloudsandboxv1.LogoutProviderRequest) (*cloudsandboxv1.LogoutProviderResponse, error) {
	wsID, _, err := requireWorkspaceCaller(ctx)
	if err != nil {
		return nil, err
	}
	if err := h.svc.LogoutProvider(ctx, wsID, req.GetSandboxId(), req.GetProvider()); err != nil {
		return nil, fmt.Errorf("logout provider: %w", err)
	}
	return &cloudsandboxv1.LogoutProviderResponse{}, nil
}

// ReportProviderLoginProgress records asynchronous login status reported by the sandbox.
func (h *Handler) ReportProviderLoginProgress(ctx context.Context, req *cloudsandboxv1.ReportProviderLoginProgressRequest) (*cloudsandboxv1.ReportProviderLoginProgressResponse, error) {
	sandboxID, err := requireSandboxCaller(ctx, req.GetSandboxId())
	if err != nil {
		return nil, err
	}
	if err := h.svc.ReportProviderLoginProgress(ctx, &contract.LoginProgressInput{
		SandboxID: sandboxID,
		LoginID:   req.GetLoginId(),
		Provider:  req.GetProvider(),
		Status:    req.GetStatus(),
		Account:   req.GetAccount(),
		ErrorMsg:  req.GetErrorMsg(),
	}); err != nil {
		return nil, fmt.Errorf("report provider login progress: %w", err)
	}
	return &cloudsandboxv1.ReportProviderLoginProgressResponse{}, nil
}

func requireWorkspaceCaller(ctx context.Context) (workspaceID, userID string, err error) {
	p, ok := principal.FromContext(ctx)
	if !ok {
		return "default", "anonymous", nil
	}
	if p.Kind != principal.KindUser && p.Kind != principal.KindService {
		return "", "", fmt.Errorf("authorize caller: %w", contract.ErrPermissionDenied)
	}
	wsID := p.WorkspaceID
	if wsID == "" {
		wsID = "default"
	}
	return wsID, p.UserID, nil
}

func requireSandboxCaller(ctx context.Context, targetSandboxID string) (string, error) {
	p, ok := principal.FromContext(ctx)
	if !ok {
		if targetSandboxID == "" {
			return "", fmt.Errorf("authorize sandbox caller: %w", contract.ErrPermissionDenied)
		}
		return targetSandboxID, nil
	}
	if p.Kind != principal.KindSandbox || p.SandboxID == "" {
		return "", fmt.Errorf("authorize sandbox caller: %w", contract.ErrPermissionDenied)
	}
	if targetSandboxID != "" && targetSandboxID != p.SandboxID {
		return "", fmt.Errorf("authorize sandbox caller: %w", contract.ErrPermissionDenied)
	}
	return p.SandboxID, nil
}

func toProtoSandbox(sb *contract.Sandbox) *cloudsandboxv1.Sandbox {
	out := &cloudsandboxv1.Sandbox{
		Id:               sb.ID,
		WorkspaceId:      sb.WorkspaceID,
		Kind:             sb.Kind,
		Vendor:           sb.Vendor,
		VendorInstanceId: sb.VendorInstanceID,
		EndpointUrl:      sb.EndpointURL,
		Status:           sb.Status,
		Idle:             sb.Idle,
		Reason:           sb.Reason,
		Version:          sb.Version,
		InstanceId:       sb.InstanceID,
		CreatedAt:        timestamppb.New(sb.CreatedAt),
		UpdatedAt:        timestamppb.New(sb.UpdatedAt),
		State:            sb.State,
		Template:         sb.Template,
	}
	if sb.ReportedAt != nil {
		out.ReportedAt = timestamppb.New(*sb.ReportedAt)
	}
	if sb.InstanceStartedAt != nil {
		out.InstanceStartedAt = timestamppb.New(*sb.InstanceStartedAt)
	}
	return out
}

func toProtoSandboxTemplate(tpl *contract.Template) *cloudsandboxv1.SandboxTemplate {
	return &cloudsandboxv1.SandboxTemplate{
		Id:                 tpl.ID,
		DisplayName:        tpl.DisplayName,
		Description:        tpl.Description,
		Kind:               tpl.Kind,
		Vendor:             tpl.Vendor,
		VendorTemplateName: tpl.VendorTemplateName,
		DefaultPort:        tpl.DefaultPort,
		InstanceType:       tpl.InstanceType,
		IsDefault:          tpl.IsDefault,
		Tags:               tpl.Tags,
	}
}

func toProtoLoginSession(s *contract.ProviderLoginSession) *cloudsandboxv1.ProviderLoginSession {
	return &cloudsandboxv1.ProviderLoginSession{
		Id:              s.ID,
		Provider:        s.Provider,
		Status:          s.Status,
		VerificationUrl: s.VerificationURL,
		OneTimeCode:     s.OneTimeCode,
		Account:         s.Account,
		ErrorMsg:        s.ErrorMsg,
		CreatedAt:       timestamppb.New(s.CreatedAt),
		UpdatedAt:       timestamppb.New(s.UpdatedAt),
	}
}
