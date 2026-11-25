// Package service exposes Connect RPC handlers for modules/project.
package service

import (
	"context"
	"math"
	"net/http"
	"time"

	"connectrpc.com/connect"
	"google.golang.org/protobuf/types/known/timestamppb"

	"github.com/chovy-ai/batonai/daemon/internal/modules/project/contract"
	bizproject "github.com/chovy-ai/batonai/daemon/internal/modules/project/internal/biz/project"
	"github.com/chovy-ai/batonai/daemon/internal/shared/rpc/reply"
	v1 "github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1"
	"github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1/daemonv1connect"
)

// ProjectService serves Connect RPCs for projects and project resources.
type ProjectService struct {
	projects *bizproject.Manager
}

var _ daemonv1connect.ProjectServiceHandler = (*ProjectService)(nil)

// NewProjectService constructs a ProjectService backed by the project Manager.
func NewProjectService(projects *bizproject.Manager) *ProjectService {
	return &ProjectService{projects: projects}
}

// Route mounts ProjectService on the Connect mux.
func (s *ProjectService) Route(opts ...connect.HandlerOption) (string, http.Handler) {
	return daemonv1connect.NewProjectServiceHandler(s, opts...)
}

// ListProjects returns active/all projects or incremental changes after after_list_seq.
func (s *ProjectService) ListProjects(ctx context.Context, req *connect.Request[v1.ListProjectsRequest]) (*connect.Response[v1.ListProjectsResponse], error) {
	list, err := s.projects.ListProjects(ctx, req.Msg.GetIncludeArchived(), req.Msg.GetAfterListSeq())
	items := make([]*v1.Project, 0, len(list.Projects))
	for i := range list.Projects {
		items = append(items, projectView(&list.Projects[i]))
	}
	return reply.Of(ctx, &v1.ListProjectsResponse{Data: &v1.ListProjectsData{ListSeq: list.ListSeq, Projects: items}}, err), nil
}

// GetProject returns one project and its bound resources.
func (s *ProjectService) GetProject(ctx context.Context, req *connect.Request[v1.GetProjectRequest]) (*connect.Response[v1.GetProjectResponse], error) {
	item, err := s.projects.GetProject(ctx, req.Msg.GetProjectId())
	return reply.Of(ctx, &v1.GetProjectResponse{Data: &v1.GetProjectData{Project: projectView(&item)}}, err), nil
}

// CreateProject creates a new project.
func (s *ProjectService) CreateProject(ctx context.Context, req *connect.Request[v1.CreateProjectRequest]) (*connect.Response[v1.CreateProjectResponse], error) {
	msg := req.Msg
	input := contract.CreateInput{
		Title:       msg.GetTitle(),
		Description: msg.GetDescription(),
		Icon:        msg.GetIcon(),
		StartAt:     protoTimePtr(msg.GetStartAt()),
		DueAt:       protoTimePtr(msg.GetDueAt()),
	}
	if msg.Status != nil {
		st := contract.Status(msg.GetStatus())
		input.Status = &st
	}
	if msg.Priority != nil {
		pr := contract.Priority(msg.GetPriority())
		input.Priority = &pr
	}
	if msg.LeadKind != nil {
		lk := contract.LeadKind(msg.GetLeadKind())
		input.LeadKind = &lk
	}
	if msg.LeadId != nil {
		id := msg.GetLeadId()
		input.LeadID = &id
	}
	item, err := s.projects.CreateProject(ctx, &input)
	return reply.Of(ctx, &v1.CreateProjectResponse{Data: &v1.CreateProjectData{Project: projectView(&item)}}, err), nil
}

// UpdateProject updates fields on an active project.
func (s *ProjectService) UpdateProject(ctx context.Context, req *connect.Request[v1.UpdateProjectRequest]) (*connect.Response[v1.UpdateProjectResponse], error) {
	msg := req.Msg
	patch := contract.UpdatePatch{
		Title:        msg.Title,
		Description:  msg.Description,
		Icon:         msg.Icon,
		ClearLead:    msg.GetClearLead(),
		StartAt:      protoTimePtr(msg.GetStartAt()),
		ClearStartAt: msg.GetClearStartAt(),
		DueAt:        protoTimePtr(msg.GetDueAt()),
		ClearDueAt:   msg.GetClearDueAt(),
	}
	if msg.Status != nil {
		st := contract.Status(msg.GetStatus())
		patch.Status = &st
	}
	if msg.Priority != nil {
		pr := contract.Priority(msg.GetPriority())
		patch.Priority = &pr
	}
	if msg.LeadKind != nil {
		lk := contract.LeadKind(msg.GetLeadKind())
		patch.LeadKind = &lk
	}
	if msg.LeadId != nil {
		id := msg.GetLeadId()
		patch.LeadID = &id
	}
	item, err := s.projects.UpdateProject(ctx, msg.GetProjectId(), &patch)
	return reply.Of(ctx, &v1.UpdateProjectResponse{Data: &v1.UpdateProjectData{Project: projectView(&item)}}, err), nil
}

// ArchiveProject archives a project.
func (s *ProjectService) ArchiveProject(ctx context.Context, req *connect.Request[v1.ArchiveProjectRequest]) (*connect.Response[v1.ArchiveProjectResponse], error) {
	item, err := s.projects.ArchiveProject(ctx, req.Msg.GetProjectId())
	return reply.Of(ctx, &v1.ArchiveProjectResponse{Data: &v1.ArchiveProjectData{Project: projectView(&item)}}, err), nil
}

// RestoreProject restores an archived project.
func (s *ProjectService) RestoreProject(ctx context.Context, req *connect.Request[v1.RestoreProjectRequest]) (*connect.Response[v1.RestoreProjectResponse], error) {
	item, err := s.projects.RestoreProject(ctx, req.Msg.GetProjectId())
	return reply.Of(ctx, &v1.RestoreProjectResponse{Data: &v1.RestoreProjectData{Project: projectView(&item)}}, err), nil
}

// DeleteProject deletes a project and triggers transactional cleanup hooks.
func (s *ProjectService) DeleteProject(ctx context.Context, req *connect.Request[v1.DeleteProjectRequest]) (*connect.Response[v1.DeleteProjectResponse], error) {
	err := s.projects.DeleteProject(ctx, req.Msg.GetProjectId())
	return reply.Of(ctx, &v1.DeleteProjectResponse{Data: &v1.DeleteProjectData{}}, err), nil
}

// AddProjectResource binds a local directory resource to a project.
func (s *ProjectService) AddProjectResource(ctx context.Context, req *connect.Request[v1.AddProjectResourceRequest]) (*connect.Response[v1.AddProjectResourceResponse], error) {
	msg := req.Msg
	input := contract.ResourceInput{
		Kind:  contract.ResourceKind(msg.GetKind()),
		Path:  msg.GetPath(),
		Label: msg.GetLabel(),
	}
	if msg.ExecutionMode != nil {
		mode := contract.ExecutionMode(msg.GetExecutionMode())
		input.ExecutionMode = &mode
	}
	res, err := s.projects.AddResource(ctx, msg.GetProjectId(), input)
	return reply.Of(ctx, &v1.AddProjectResourceResponse{Data: &v1.AddProjectResourceData{Resource: resourceView(&res)}}, err), nil
}

// UpdateProjectResource updates a bound project resource.
func (s *ProjectService) UpdateProjectResource(ctx context.Context, req *connect.Request[v1.UpdateProjectResourceRequest]) (*connect.Response[v1.UpdateProjectResourceResponse], error) {
	msg := req.Msg
	patch := contract.ResourcePatch{Label: msg.Label}
	if msg.ExecutionMode != nil {
		mode := contract.ExecutionMode(msg.GetExecutionMode())
		patch.ExecutionMode = &mode
	}
	if msg.Position != nil {
		pos := int(msg.GetPosition())
		patch.Position = &pos
	}
	res, err := s.projects.UpdateResource(ctx, msg.GetProjectId(), msg.GetResourceId(), patch)
	return reply.Of(ctx, &v1.UpdateProjectResourceResponse{Data: &v1.UpdateProjectResourceData{Resource: resourceView(&res)}}, err), nil
}

// DeleteProjectResource removes a resource from a project.
func (s *ProjectService) DeleteProjectResource(ctx context.Context, req *connect.Request[v1.DeleteProjectResourceRequest]) (*connect.Response[v1.DeleteProjectResourceResponse], error) {
	err := s.projects.DeleteResource(ctx, req.Msg.GetProjectId(), req.Msg.GetResourceId())
	return reply.Of(ctx, &v1.DeleteProjectResourceResponse{Data: &v1.DeleteProjectResourceData{}}, err), nil
}

// ProbeDirectory inspects a local directory for Git worktree support.
func (s *ProjectService) ProbeDirectory(ctx context.Context, req *connect.Request[v1.ProbeDirectoryRequest]) (*connect.Response[v1.ProbeDirectoryResponse], error) {
	probe, err := s.projects.ProbeDirectory(ctx, req.Msg.GetPath())
	return reply.Of(ctx, &v1.ProbeDirectoryResponse{Data: &v1.ProbeDirectoryData{Probe: &v1.DirectoryProbe{
		Path:                     probe.Path,
		IsGitRepo:                probe.IsGitRepo,
		GitRoot:                  probe.GitRoot,
		HasHead:                  probe.HasHead,
		SupportsWorktree:         probe.SupportsWorktree,
		RecommendedExecutionMode: string(probe.RecommendedExecutionMode),
	}}}, err), nil
}

func projectView(item *contract.Project) *v1.Project {
	out := &v1.Project{
		ProjectId:   item.ID,
		Title:       item.Title,
		Description: item.Description,
		Icon:        item.Icon,
		Status:      string(item.Status),
		Priority:    string(item.Priority),
		LeadKind:    optionalString(string(item.LeadKind)),
		LeadId:      optionalString(item.LeadID),
		ListSeq:     item.ListSeq,
		CreatedAt:   timestamppb.New(item.CreatedAt),
		UpdatedAt:   timestamppb.New(item.UpdatedAt),
	}
	if item.StartAt != nil {
		out.StartAt = timestamppb.New(*item.StartAt)
	}
	if item.DueAt != nil {
		out.DueAt = timestamppb.New(*item.DueAt)
	}
	if item.ArchivedAt != nil {
		out.ArchivedAt = timestamppb.New(*item.ArchivedAt)
	}
	for i := range item.Resources {
		out.Resources = append(out.Resources, resourceView(&item.Resources[i]))
	}
	return out
}

func resourceView(item *contract.Resource) *v1.ProjectResource {
	return &v1.ProjectResource{
		ResourceId:    item.ID,
		ProjectId:     item.ProjectID,
		Kind:          string(item.Kind),
		Path:          item.Path,
		Label:         item.Label,
		ExecutionMode: string(item.ExecutionMode),
		Position:      int32(min(max(item.Position, 0), math.MaxInt32)),
		CreatedAt:     timestamppb.New(item.CreatedAt),
		UpdatedAt:     timestamppb.New(item.UpdatedAt),
	}
}

func protoTimePtr(ts *timestamppb.Timestamp) *time.Time {
	if ts == nil {
		return nil
	}
	val := ts.AsTime().UTC()
	return &val
}

func optionalString(value string) *string {
	if value == "" {
		return nil
	}
	return &value
}
