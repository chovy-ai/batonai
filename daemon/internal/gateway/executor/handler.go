// Package executor adapts Connect ExecutorService and ProviderAuthService RPCs onto infra/executor and infra/providerauth.
package executor

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"

	"connectrpc.com/connect"
	"google.golang.org/protobuf/types/known/timestamppb"

	infraexec "github.com/chovy-ai/batonai/daemon/internal/infra/executor"
	"github.com/chovy-ai/batonai/daemon/internal/infra/providerauth"
	"github.com/chovy-ai/batonai/daemon/internal/shared/rpc/reply"
	"github.com/chovy-ai/batonai/daemon/internal/shared/rpc/route"
	executorv1 "github.com/chovy-ai/batonai/shared/gen/batonai/executor/v1"
	"github.com/chovy-ai/batonai/shared/gen/batonai/executor/v1/executorv1connect"
)

// Handler serves ExecutorService and ProviderAuthService over Connect.
type Handler struct {
	exec infraexec.Service
	auth providerauth.Service
}

var (
	_ executorv1connect.ExecutorServiceHandler     = (*Handler)(nil)
	_ executorv1connect.ProviderAuthServiceHandler = (*Handler)(nil)
)

// New constructs Connect handlers for the stateless cloud executor.
func New(exec infraexec.Service, auth providerauth.Service) *Handler {
	return &Handler{exec: exec, auth: auth}
}

// Routes returns Connect mount functions for both ExecutorService and ProviderAuthService.
func (h *Handler) Routes() []route.Connect {
	return []route.Connect{
		func(opts ...connect.HandlerOption) (string, http.Handler) {
			return executorv1connect.NewExecutorServiceHandler(h, opts...)
		},
		func(opts ...connect.HandlerOption) (string, http.Handler) {
			return executorv1connect.NewProviderAuthServiceHandler(h, opts...)
		},
	}
}

// Open opens a native provider session idempotently by native_session_id.
func (h *Handler) Open(ctx context.Context, req *connect.Request[executorv1.OpenRequest]) (*connect.Response[executorv1.OpenResponse], error) {
	msg := req.Msg
	spec, err := fromProtoSpec(msg.GetSpec())
	if err != nil {
		return reply.Of(ctx, &executorv1.OpenResponse{}, err), nil
	}
	res, err := h.exec.Open(ctx, msg.GetNativeSessionId(), msg.GetConversationId(), spec)
	if err != nil {
		return reply.Of(ctx, &executorv1.OpenResponse{}, err), nil
	}
	return reply.Of(ctx, &executorv1.OpenResponse{
		Data: &executorv1.OpenData{
			Instance:    toProtoInstance(res.Instance),
			AlreadyOpen: res.AlreadyOpen,
		},
	}, nil), nil
}

// Send dispatches a turn idempotently by turn_id.
func (h *Handler) Send(ctx context.Context, req *connect.Request[executorv1.SendRequest]) (*connect.Response[executorv1.SendResponse], error) {
	msg := req.Msg
	input, err := fromProtoInput(msg.GetInput())
	if err != nil {
		return reply.Of(ctx, &executorv1.SendResponse{}, err), nil
	}
	res, err := h.exec.Send(ctx, msg.GetNativeSessionId(), msg.GetTurnId(), input)
	if err != nil {
		return reply.Of(ctx, &executorv1.SendResponse{}, err), nil
	}
	return reply.Of(ctx, &executorv1.SendResponse{
		Data: &executorv1.SendData{
			Instance:     toProtoInstance(res.Instance),
			Status:       res.Status,
			Deduplicated: res.Deduplicated,
		},
	}, nil), nil
}

// Steer sends mid-turn guidance idempotently by message_id.
func (h *Handler) Steer(ctx context.Context, req *connect.Request[executorv1.SteerRequest]) (*connect.Response[executorv1.SteerResponse], error) {
	msg := req.Msg
	input, err := fromProtoInput(msg.GetInput())
	if err != nil {
		return reply.Of(ctx, &executorv1.SteerResponse{}, err), nil
	}
	res, err := h.exec.Steer(ctx, msg.GetNativeSessionId(), msg.GetMessageId(), input)
	if err != nil {
		return reply.Of(ctx, &executorv1.SteerResponse{}, err), nil
	}
	return reply.Of(ctx, &executorv1.SteerResponse{
		Data: &executorv1.SteerData{
			Instance:     toProtoInstance(res.Instance),
			Deduplicated: res.Deduplicated,
		},
	}, nil), nil
}

// Respond replies to an approval or question interaction idempotently by interaction_id.
func (h *Handler) Respond(ctx context.Context, req *connect.Request[executorv1.RespondRequest]) (*connect.Response[executorv1.RespondResponse], error) {
	msg := req.Msg
	resp := fromProtoResponse(msg.GetResponse())
	res, err := h.exec.Respond(ctx, msg.GetNativeSessionId(), msg.GetInteractionId(), resp)
	if err != nil {
		return reply.Of(ctx, &executorv1.RespondResponse{}, err), nil
	}
	return reply.Of(ctx, &executorv1.RespondResponse{
		Data: &executorv1.RespondData{
			Instance:     toProtoInstance(res.Instance),
			Deduplicated: res.Deduplicated,
		},
	}, nil), nil
}

// SetPermissionMode updates the runtime permission level for a native session.
func (h *Handler) SetPermissionMode(ctx context.Context, req *connect.Request[executorv1.SetPermissionModeRequest]) (*connect.Response[executorv1.SetPermissionModeResponse], error) {
	msg := req.Msg
	inst, err := h.exec.SetPermissionMode(ctx, msg.GetNativeSessionId(), infraexec.PermissionMode(msg.GetPermissionMode()))
	if err != nil {
		return reply.Of(ctx, &executorv1.SetPermissionModeResponse{}, err), nil
	}
	return reply.Of(ctx, &executorv1.SetPermissionModeResponse{
		Data: &executorv1.SetPermissionModeData{Instance: toProtoInstance(inst)},
	}, nil), nil
}

// Interrupt interrupts an active turn idempotently by turn_id.
func (h *Handler) Interrupt(ctx context.Context, req *connect.Request[executorv1.InterruptRequest]) (*connect.Response[executorv1.InterruptResponse], error) {
	msg := req.Msg
	res, err := h.exec.Interrupt(ctx, msg.GetNativeSessionId(), msg.GetTurnId())
	if err != nil {
		return reply.Of(ctx, &executorv1.InterruptResponse{}, err), nil
	}
	return reply.Of(ctx, &executorv1.InterruptResponse{
		Data: &executorv1.InterruptData{
			Instance:     toProtoInstance(res.Instance),
			Deduplicated: res.Deduplicated,
		},
	}, nil), nil
}

// StopBackgroundTasks cancels active provider background tasks.
func (h *Handler) StopBackgroundTasks(ctx context.Context, req *connect.Request[executorv1.StopBackgroundTasksRequest]) (*connect.Response[executorv1.StopBackgroundTasksResponse], error) {
	msg := req.Msg
	inst, err := h.exec.StopBackgroundTasks(ctx, msg.GetNativeSessionId(), msg.GetTaskRefs())
	if err != nil {
		return reply.Of(ctx, &executorv1.StopBackgroundTasksResponse{}, err), nil
	}
	return reply.Of(ctx, &executorv1.StopBackgroundTasksResponse{
		Data: &executorv1.StopBackgroundTasksData{Instance: toProtoInstance(inst)},
	}, nil), nil
}

// Close closes an open native session idempotently.
func (h *Handler) Close(ctx context.Context, req *connect.Request[executorv1.CloseRequest]) (*connect.Response[executorv1.CloseResponse], error) {
	inst, err := h.exec.Close(ctx, req.Msg.GetNativeSessionId())
	if err != nil {
		return reply.Of(ctx, &executorv1.CloseResponse{}, err), nil
	}
	return reply.Of(ctx, &executorv1.CloseResponse{
		Data: &executorv1.CloseData{Instance: toProtoInstance(inst)},
	}, nil), nil
}

// ListModels returns available models for a provider.
func (h *Handler) ListModels(ctx context.Context, req *connect.Request[executorv1.ListModelsRequest]) (*connect.Response[executorv1.ListModelsResponse], error) {
	inst, models, err := h.exec.ListModels(ctx, infraexec.Provider(req.Msg.GetProvider()))
	if err != nil {
		return reply.Of(ctx, &executorv1.ListModelsResponse{}, err), nil
	}
	out := make([]*executorv1.ModelInfo, 0, len(models))
	for i := range models {
		m := &models[i]
		efforts := make([]*executorv1.ReasoningEffortOption, 0, len(m.ReasoningEfforts))
		for _, e := range m.ReasoningEfforts {
			efforts = append(efforts, &executorv1.ReasoningEffortOption{Value: e.ID, Description: e.Description})
		}
		speeds := make([]*executorv1.SpeedOption, 0, len(m.Speeds))
		for _, s := range m.Speeds {
			speeds = append(speeds, &executorv1.SpeedOption{Value: s.ID, Description: s.Description})
		}
		out = append(out, &executorv1.ModelInfo{
			Id:                     m.ID,
			Name:                   m.Name,
			Description:            m.Description,
			IsDefault:              m.Default,
			ReasoningEfforts:       efforts,
			DefaultReasoningEffort: m.DefaultReasoningEffort,
			Speeds:                 speeds,
			DefaultSpeed:           m.DefaultSpeed,
		})
	}
	return reply.Of(ctx, &executorv1.ListModelsResponse{
		Data: &executorv1.ListModelsData{Instance: toProtoInstance(inst), Models: out},
	}, nil), nil
}

// Probe checks provider CLI availability.
func (h *Handler) Probe(ctx context.Context, req *connect.Request[executorv1.ProbeRequest]) (*connect.Response[executorv1.ProbeResponse], error) {
	inst, rt, err := h.exec.Probe(ctx, infraexec.Provider(req.Msg.GetProvider()))
	if err != nil {
		return reply.Of(ctx, &executorv1.ProbeResponse{}, err), nil
	}
	return reply.Of(ctx, &executorv1.ProbeResponse{
		Data: &executorv1.ProbeData{
			Instance:  toProtoInstance(inst),
			Available: rt.Available,
			Path:      rt.Path,
			Version:   rt.Version,
			Reason:    string(rt.Reason),
		},
	}, nil), nil
}

// ListRuntimeSkills lists skills installed in the provider runtime.
func (h *Handler) ListRuntimeSkills(ctx context.Context, req *connect.Request[executorv1.ListRuntimeSkillsRequest]) (*connect.Response[executorv1.ListRuntimeSkillsResponse], error) {
	inst, skills, err := h.exec.ListRuntimeSkills(ctx, infraexec.Provider(req.Msg.GetProvider()))
	if err != nil {
		return reply.Of(ctx, &executorv1.ListRuntimeSkillsResponse{}, err), nil
	}
	out := make([]*executorv1.RuntimeSkillInfo, 0, len(skills))
	for _, s := range skills {
		out = append(out, &executorv1.RuntimeSkillInfo{Name: s.Name, Description: s.Description, Path: s.Path})
	}
	return reply.Of(ctx, &executorv1.ListRuntimeSkillsResponse{
		Data: &executorv1.ListRuntimeSkillsData{Instance: toProtoInstance(inst), Skills: out},
	}, nil), nil
}

// ListRuntimeMCPServers lists MCP servers configured in the provider runtime.
func (h *Handler) ListRuntimeMCPServers(ctx context.Context, req *connect.Request[executorv1.ListRuntimeMCPServersRequest]) (*connect.Response[executorv1.ListRuntimeMCPServersResponse], error) {
	inst, servers, err := h.exec.ListRuntimeMCPServers(ctx, infraexec.Provider(req.Msg.GetProvider()))
	if err != nil {
		return reply.Of(ctx, &executorv1.ListRuntimeMCPServersResponse{}, err), nil
	}
	out := make([]*executorv1.RuntimeMCPServerInfo, 0, len(servers))
	for _, srv := range servers {
		var nativeJSON string
		if len(srv.Server.NativeConfig) > 0 {
			if raw, marshalErr := json.Marshal(srv.Server.NativeConfig); marshalErr == nil {
				nativeJSON = string(raw)
			}
		}
		out = append(out, &executorv1.RuntimeMCPServerInfo{
			Path: srv.Path,
			Server: &executorv1.MCPServer{
				Name:             srv.Server.Name,
				Command:          srv.Server.Command,
				Args:             srv.Server.Args,
				Env:              srv.Server.Env,
				Url:              srv.Server.URL,
				NativeConfigJson: nativeJSON,
			},
		})
	}
	return reply.Of(ctx, &executorv1.ListRuntimeMCPServersResponse{
		Data: &executorv1.ListRuntimeMCPServersData{Instance: toProtoInstance(inst), Servers: out},
	}, nil), nil
}

// ReadUsage returns provider account/session usage as JSON.
func (h *Handler) ReadUsage(ctx context.Context, req *connect.Request[executorv1.ReadUsageRequest]) (*connect.Response[executorv1.ReadUsageResponse], error) {
	msg := req.Msg
	snap, err := h.exec.ReadUsage(ctx, infraexec.Provider(msg.GetProvider()), infraexec.UsageScope{
		NativeRef: msg.GetNativeRef(),
		Cwd:       msg.GetCwd(),
	}, msg.GetForce())
	if err != nil {
		return reply.Of(ctx, &executorv1.ReadUsageResponse{}, err), nil
	}
	return reply.Of(ctx, &executorv1.ReadUsageResponse{
		Data: &executorv1.ReadUsageData{
			Instance:  toProtoInstance(snap.Instance),
			UsageJson: string(snap.UsageJSON),
		},
	}, nil), nil
}

// GenerateTitle synthesizes a short title using the provider runtime.
func (h *Handler) GenerateTitle(ctx context.Context, req *connect.Request[executorv1.GenerateTitleRequest]) (*connect.Response[executorv1.GenerateTitleResponse], error) {
	msg := req.Msg
	inst, title, err := h.exec.GenerateTitle(ctx, infraexec.Provider(msg.GetProvider()), msg.GetModel(), msg.GetText())
	if err != nil {
		return reply.Of(ctx, &executorv1.GenerateTitleResponse{}, err), nil
	}
	return reply.Of(ctx, &executorv1.GenerateTitleResponse{
		Data: &executorv1.GenerateTitleData{
			Instance: toProtoInstance(inst),
			Title:    title,
		},
	}, nil), nil
}

// GetStatus returns local executor workload counts and unacknowledged event floors.
func (h *Handler) GetStatus(ctx context.Context, _ *connect.Request[executorv1.GetStatusRequest]) (*connect.Response[executorv1.GetStatusResponse], error) {
	snap := h.exec.GetStatus(ctx)
	floors := make([]*executorv1.SessionFloor, 0, len(snap.HeldSessions))
	for _, f := range snap.HeldSessions {
		floors = append(floors, &executorv1.SessionFloor{
			ConversationId: f.ConversationID,
			FirstHeldSeq:   f.FirstHeldSeq,
		})
	}
	return reply.Of(ctx, &executorv1.GetStatusResponse{
		Data: &executorv1.GetStatusData{
			Instance:              toProtoInstance(snap.Instance),
			RunningTurns:          snap.RunningTurns,
			ActiveBackgroundTasks: snap.ActiveBackgroundTasks,
			ActiveLogins:          snap.ActiveLogins,
			UnackedEvents:         snap.UnackedEvents,
			HeldSessions:          floors,
		},
	}, nil), nil
}

// StreamEvents streams numbered execution event batches over loopback to the sandbox runtime.
func (h *Handler) StreamEvents(ctx context.Context, _ *connect.Request[executorv1.StreamEventsRequest], stream *connect.ServerStream[executorv1.StreamEventsResponse]) error {
	for {
		batch, err := h.exec.NextBatch(ctx)
		if err != nil {
			return fmt.Errorf("read next event batch: %w", err)
		}
		sessions := make([]*executorv1.SessionEvents, 0, len(batch.Sessions))
		for _, s := range batch.Sessions {
			evs := make([]*executorv1.ExecutionEvent, 0, len(s.Events))
			for _, e := range s.Events {
				evs = append(evs, &executorv1.ExecutionEvent{
					NativeSessionId: e.NativeSessionID,
					TurnId:          e.TurnID,
					Type:            e.Type,
					PayloadJson:     e.PayloadJSON,
				})
			}
			sessions = append(sessions, &executorv1.SessionEvents{
				ConversationId: s.ConversationID,
				FirstSeq:       s.FirstSeq,
				Events:         evs,
			})
		}
		if err := stream.Send(&executorv1.StreamEventsResponse{
			InstanceId: batch.InstanceID,
			Sessions:   sessions,
		}); err != nil {
			return fmt.Errorf("send event batch: %w", err)
		}
	}
}

// AckEvents delivers server Resume or Ack cursors back into the executor buffer.
func (h *Handler) AckEvents(ctx context.Context, req *connect.Request[executorv1.AckEventsRequest]) (*connect.Response[executorv1.AckEventsResponse], error) {
	cursors := make([]infraexec.SessionCursor, 0, len(req.Msg.GetSessions()))
	for _, c := range req.Msg.GetSessions() {
		cursors = append(cursors, infraexec.SessionCursor{
			ConversationID: c.GetConversationId(),
			AckedSeq:       c.GetAckedSeq(),
			Rejected:       c.GetRejected(),
		})
	}
	inst := h.exec.AckEvents(req.Msg.GetIsResume(), cursors)
	return reply.Of(ctx, &executorv1.AckEventsResponse{
		Data: &executorv1.AckEventsData{Instance: toProtoInstance(inst)},
	}, nil), nil
}

// GetAuthStatus inspects provider CLI login status.
func (h *Handler) GetAuthStatus(ctx context.Context, req *connect.Request[executorv1.GetAuthStatusRequest]) (*connect.Response[executorv1.GetAuthStatusResponse], error) {
	accounts, err := h.auth.GetAuthStatus(ctx, req.Msg.GetProvider())
	if err != nil {
		return reply.Of(ctx, &executorv1.GetAuthStatusResponse{}, err), nil
	}
	out := make([]*executorv1.ProviderAccount, 0, len(accounts))
	for _, a := range accounts {
		out = append(out, &executorv1.ProviderAccount{
			Provider: a.Provider,
			LoggedIn: a.LoggedIn,
			Account:  a.Account,
			Detail:   a.Detail,
		})
	}
	return reply.Of(ctx, &executorv1.GetAuthStatusResponse{
		Data: &executorv1.GetAuthStatusData{
			Instance: toProtoInstance(h.exec.Instance()),
			Accounts: out,
		},
	}, nil), nil
}

// StartLogin initiates an in-sandbox provider CLI login session.
func (h *Handler) StartLogin(ctx context.Context, req *connect.Request[executorv1.StartLoginRequest]) (*connect.Response[executorv1.StartLoginResponse], error) {
	sess, err := h.auth.StartLogin(ctx, req.Msg.GetProvider(), nil)
	if err != nil {
		return reply.Of(ctx, &executorv1.StartLoginResponse{}, err), nil
	}
	return reply.Of(ctx, &executorv1.StartLoginResponse{
		Data: &executorv1.StartLoginData{
			Instance: toProtoInstance(h.exec.Instance()),
			Session:  toProtoLoginSession(&sess),
		},
	}, nil), nil
}

// GetLoginSession returns the latest snapshot of an active or finished login session.
func (h *Handler) GetLoginSession(ctx context.Context, req *connect.Request[executorv1.GetLoginSessionRequest]) (*connect.Response[executorv1.GetLoginSessionResponse], error) {
	sess, err := h.auth.GetLoginSession(ctx, req.Msg.GetLoginId())
	if err != nil {
		return reply.Of(ctx, &executorv1.GetLoginSessionResponse{}, err), nil
	}
	return reply.Of(ctx, &executorv1.GetLoginSessionResponse{
		Data: &executorv1.GetLoginSessionData{
			Instance: toProtoInstance(h.exec.Instance()),
			Session:  toProtoLoginSession(&sess),
		},
	}, nil), nil
}

// SubmitAuthCode forwards a user authorization code in memory to a waiting login session.
func (h *Handler) SubmitAuthCode(ctx context.Context, req *connect.Request[executorv1.SubmitAuthCodeRequest]) (*connect.Response[executorv1.SubmitAuthCodeResponse], error) {
	sess, err := h.auth.SubmitAuthCode(ctx, req.Msg.GetLoginId(), req.Msg.GetCode())
	if err != nil {
		return reply.Of(ctx, &executorv1.SubmitAuthCodeResponse{}, err), nil
	}
	return reply.Of(ctx, &executorv1.SubmitAuthCodeResponse{
		Data: &executorv1.SubmitAuthCodeData{
			Instance: toProtoInstance(h.exec.Instance()),
			Session:  toProtoLoginSession(&sess),
		},
	}, nil), nil
}

// CancelLogin cancels an active login session.
func (h *Handler) CancelLogin(ctx context.Context, req *connect.Request[executorv1.CancelLoginRequest]) (*connect.Response[executorv1.CancelLoginResponse], error) {
	sess, err := h.auth.CancelLogin(ctx, req.Msg.GetLoginId())
	if err != nil {
		return reply.Of(ctx, &executorv1.CancelLoginResponse{}, err), nil
	}
	return reply.Of(ctx, &executorv1.CancelLoginResponse{
		Data: &executorv1.CancelLoginData{
			Instance: toProtoInstance(h.exec.Instance()),
			Session:  toProtoLoginSession(&sess),
		},
	}, nil), nil
}

// Logout signs out of a provider CLI inside the sandbox.
func (h *Handler) Logout(ctx context.Context, req *connect.Request[executorv1.LogoutRequest]) (*connect.Response[executorv1.LogoutResponse], error) {
	if err := h.auth.Logout(ctx, req.Msg.GetProvider()); err != nil {
		return reply.Of(ctx, &executorv1.LogoutResponse{}, err), nil
	}
	return reply.Of(ctx, &executorv1.LogoutResponse{
		Data: &executorv1.LogoutData{Instance: toProtoInstance(h.exec.Instance())},
	}, nil), nil
}

func toProtoInstance(inst infraexec.Instance) *executorv1.ExecutorInstance {
	return &executorv1.ExecutorInstance{
		InstanceId: inst.ID,
		StartedAt:  timestamppb.New(inst.StartedAt),
	}
}

func toProtoLoginSession(s *providerauth.LoginSession) *executorv1.ProviderLoginSession {
	return &executorv1.ProviderLoginSession{
		Id:              s.ID,
		Provider:        s.Provider,
		Status:          string(s.Status),
		VerificationUrl: s.VerificationURL,
		OneTimeCode:     s.OneTimeCode,
		Account:         s.Account,
		ErrorMsg:        s.ErrorMsg,
		CreatedAt:       timestamppb.New(s.CreatedAt),
		UpdatedAt:       timestamppb.New(s.UpdatedAt),
	}
}

func fromProtoSpec(p *executorv1.OpenSpec) (*infraexec.Spec, error) {
	if p == nil {
		return nil, fmt.Errorf("decode spec: %w", infraexec.ErrInvalidRequest.With("field", "spec"))
	}
	launch, err := fromProtoLaunch(p.GetLaunch())
	if err != nil {
		return nil, err
	}
	return &infraexec.Spec{
		Provider:        infraexec.Provider(p.GetProvider()),
		Cwd:             p.GetCwd(),
		Home:            p.GetHome(),
		Model:           p.GetModel(),
		ReasoningEffort: p.GetReasoningEffort(),
		PermissionMode:  infraexec.PermissionMode(p.GetPermissionMode()),
		NativeRef:       p.GetNativeRef(),
		Launch:          launch,
	}, nil
}

func fromProtoInput(p *executorv1.TurnInput) (*infraexec.Input, error) {
	if p == nil {
		return nil, fmt.Errorf("decode input: %w", infraexec.ErrInvalidRequest.With("field", "input"))
	}
	launch, err := fromProtoLaunch(p.GetLaunch())
	if err != nil {
		return nil, err
	}
	return &infraexec.Input{
		Text:            p.GetText(),
		Launch:          launch,
		Compact:         p.GetCompact(),
		Model:           p.GetModel(),
		ReasoningEffort: p.GetReasoningEffort(),
		Speed:           p.GetSpeed(),
	}, nil
}

func fromProtoLaunch(p *executorv1.LaunchConfig) (*infraexec.Launch, error) {
	if p == nil {
		return &infraexec.Launch{}, nil
	}
	skills := make([]infraexec.Skill, 0, len(p.GetSkills()))
	for _, s := range p.GetSkills() {
		files := make([]infraexec.SkillFile, 0, len(s.GetFiles()))
		for _, f := range s.GetFiles() {
			files = append(files, infraexec.SkillFile{Path: f.GetPath(), Content: f.GetContent()})
		}
		skills = append(skills, infraexec.Skill{
			Name:        s.GetName(),
			Description: s.GetDescription(),
			Content:     s.GetContent(),
			Files:       files,
		})
	}
	mcps := make([]infraexec.MCPServer, 0, len(p.GetMcpServers()))
	for _, m := range p.GetMcpServers() {
		var native map[string]any
		if m.GetNativeConfigJson() != "" {
			if err := json.Unmarshal([]byte(m.GetNativeConfigJson()), &native); err != nil {
				return nil, fmt.Errorf("decode mcp native_config_json: %w", infraexec.ErrInvalidRequest.With("field", "native_config_json"))
			}
		}
		mcps = append(mcps, infraexec.MCPServer{
			Name:         m.GetName(),
			Command:      m.GetCommand(),
			Args:         m.GetArgs(),
			Env:          m.GetEnv(),
			URL:          m.GetUrl(),
			NativeConfig: native,
		})
	}
	return &infraexec.Launch{
		Instructions:           p.GetInstructions(),
		Env:                    p.GetEnv(),
		Args:                   p.GetArgs(),
		MCPServers:             mcps,
		AllowedTools:           p.GetAllowedTools(),
		DisabledRuntimeSkills:  p.GetDisabledRuntimeSkills(),
		Skills:                 skills,
		WritableDirs:           p.GetWritableDirs(),
		ReadOnlyDirs:           p.GetReadOnlyDirs(),
		DisableNativeMemory:    p.GetDisableNativeMemory(),
		DisableNetwork:         p.GetDisableNetwork(),
		IsolateMCP:             p.GetIsolateMcp(),
		DisableNativeSubagents: p.GetDisableNativeSubagents(),
	}, nil
}

func fromProtoResponse(p *executorv1.InteractionResponsePayload) infraexec.Response {
	if p == nil {
		return infraexec.Response{}
	}
	answers := make(map[string][]string, len(p.GetAnswers()))
	for k, v := range p.GetAnswers() {
		answers[k] = v.GetValues()
	}
	return infraexec.Response{
		Status:  infraexec.InteractionStatus(p.GetStatus()),
		Scope:   infraexec.Scope(p.GetScope()),
		Answers: answers,
		Msg:     p.GetMsg(),
	}
}
