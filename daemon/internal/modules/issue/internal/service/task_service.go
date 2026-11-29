package service

import (
	"context"
	"net/http"

	"connectrpc.com/connect"

	"github.com/chovy-ai/batonai/daemon/internal/modules/issue/internal/biz/execution"
	"github.com/chovy-ai/batonai/daemon/internal/shared/rpc/reply"
	v1 "github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1"
	"github.com/chovy-ai/batonai/shared/gen/batonai/daemon/v1/daemonv1connect"
)

// TaskService serves Connect RPCs for issue tasks, transcripts, interactions, and worktrees.
type TaskService struct {
	engine *execution.Engine
}

var _ daemonv1connect.IssueTaskServiceHandler = (*TaskService)(nil)

// NewTaskService constructs a TaskService backed by the execution Engine.
func NewTaskService(engine *execution.Engine) *TaskService {
	return &TaskService{engine: engine}
}

// Route mounts IssueTaskService on the Connect mux.
func (s *TaskService) Route(opts ...connect.HandlerOption) (string, http.Handler) {
	return daemonv1connect.NewIssueTaskServiceHandler(s, opts...)
}

// ListIssueTasks returns execution tasks for an issue ordered newest-first.
func (s *TaskService) ListIssueTasks(ctx context.Context, req *connect.Request[v1.ListIssueTasksRequest]) (*connect.Response[v1.ListIssueTasksResponse], error) {
	items, err := s.engine.ListIssueTasks(ctx, req.Msg.GetIssueId())
	return reply.Of(ctx, &v1.ListIssueTasksResponse{Data: &v1.ListIssueTasksData{Tasks: mapSlice(items, taskView)}}, err), nil
}

// GetIssueTask returns one execution task by ID.
func (s *TaskService) GetIssueTask(ctx context.Context, req *connect.Request[v1.GetIssueTaskRequest]) (*connect.Response[v1.GetIssueTaskResponse], error) {
	item, err := s.engine.GetIssueTask(ctx, req.Msg.GetTaskId())
	return reply.Of(ctx, &v1.GetIssueTaskResponse{Data: &v1.GetIssueTaskData{Task: taskView(&item)}}, err), nil
}

// RunIssue manually enqueues an execution task for an assigned issue.
func (s *TaskService) RunIssue(ctx context.Context, req *connect.Request[v1.RunIssueRequest]) (*connect.Response[v1.RunIssueResponse], error) {
	item, err := s.engine.RunIssue(ctx, req.Msg.GetIssueId())
	return reply.Of(ctx, &v1.RunIssueResponse{Data: &v1.RunIssueData{Task: taskView(&item)}}, err), nil
}

// RerunIssue cancels active tasks and enqueues a new execution task.
func (s *TaskService) RerunIssue(ctx context.Context, req *connect.Request[v1.RerunIssueRequest]) (*connect.Response[v1.RerunIssueResponse], error) {
	msg := req.Msg
	item, err := s.engine.RerunIssue(ctx, msg.GetIssueId(), msg.GetFreshSession())
	return reply.Of(ctx, &v1.RerunIssueResponse{Data: &v1.RerunIssueData{Task: taskView(&item)}}, err), nil
}

// CancelIssueTask cancels a queued/preparing task or interrupts a running task.
func (s *TaskService) CancelIssueTask(ctx context.Context, req *connect.Request[v1.CancelIssueTaskRequest]) (*connect.Response[v1.CancelIssueTaskResponse], error) {
	item, err := s.engine.CancelIssueTask(ctx, req.Msg.GetTaskId())
	return reply.Of(ctx, &v1.CancelIssueTaskResponse{Data: &v1.CancelIssueTaskData{Task: taskView(&item)}}, err), nil
}

// ListTaskTurns returns paged turns for a task's runtime session.
func (s *TaskService) ListTaskTurns(ctx context.Context, req *connect.Request[v1.ListTaskTurnsRequest]) (*connect.Response[v1.ListTaskTurnsResponse], error) {
	msg := req.Msg
	page, err := s.engine.ListTaskTurns(ctx, msg.GetTaskId(), msg.GetBeforeIndex(), msg.GetLimit())
	return reply.Of(ctx, &v1.ListTaskTurnsResponse{Data: &v1.ListTaskTurnsData{
		Turns:         mapSlice(page.Turns, turnContentView),
		HasOlderTurns: page.HasOlderTurns,
		LastSeq:       page.LastSeq,
	}}, err), nil
}

// ListTaskEvents returns durable runtime events after after_seq for a task.
func (s *TaskService) ListTaskEvents(ctx context.Context, req *connect.Request[v1.ListTaskEventsRequest]) (*connect.Response[v1.ListTaskEventsResponse], error) {
	msg := req.Msg
	page, err := s.engine.ListTaskEvents(ctx, msg.GetTaskId(), msg.GetAfterSeq(), msg.GetLimit())
	hasMore := len(page.Events) > 0 && page.Events[len(page.Events)-1].Seq < page.LastSeq
	return reply.Of(ctx, &v1.ListTaskEventsResponse{Data: &v1.ListTaskEventsData{
		Events:  mapSlice(page.Events, eventView),
		LastSeq: page.LastSeq,
		HasMore: hasMore,
	}}, err), nil
}

// ReadTaskTurn returns full turn content for a task.
func (s *TaskService) ReadTaskTurn(ctx context.Context, req *connect.Request[v1.ReadTaskTurnRequest]) (*connect.Response[v1.ReadTaskTurnResponse], error) {
	msg := req.Msg
	turn, err := s.engine.ReadTaskTurn(ctx, msg.GetTaskId(), msg.GetTurnId())
	return reply.Of(ctx, &v1.ReadTaskTurnResponse{Data: &v1.ReadTaskTurnData{Turn: turnContentView(&turn)}}, err), nil
}

// ReadTaskChange returns one file edit diff from a task event.
func (s *TaskService) ReadTaskChange(ctx context.Context, req *connect.Request[v1.ReadTaskChangeRequest]) (*connect.Response[v1.ReadTaskChangeResponse], error) {
	msg := req.Msg
	edit, err := s.engine.ReadTaskChange(ctx, msg.GetTaskId(), msg.GetSeq(), msg.GetIndex())
	return reply.Of(ctx, &v1.ReadTaskChangeResponse{Data: &v1.ReadTaskChangeData{
		Path:     edit.Path,
		MovePath: edit.MovePath,
		Kind:     string(edit.Kind),
		Diff:     edit.Diff,
	}}, err), nil
}

// AnswerIssueInteraction answers a pending approval or question on an issue's active/latest runtime session.
func (s *TaskService) AnswerIssueInteraction(ctx context.Context, req *connect.Request[v1.AnswerIssueInteractionRequest]) (*connect.Response[v1.AnswerIssueInteractionResponse], error) {
	msg := req.Msg
	err := s.engine.AnswerIssueInteraction(ctx, msg.GetIssueId(), msg.GetInteractionId(), msg.GetStatus(), msg.GetAnswer())
	return reply.Of(ctx, &v1.AnswerIssueInteractionResponse{Data: &v1.AnswerIssueInteractionData{}}, err), nil
}

// InspectIssueWorktree reports the live on-disk status of an issue's worktree.
func (s *TaskService) InspectIssueWorktree(ctx context.Context, req *connect.Request[v1.InspectIssueWorktreeRequest]) (*connect.Response[v1.InspectIssueWorktreeResponse], error) {
	st, err := s.engine.InspectIssueWorktree(ctx, req.Msg.GetIssueId())
	return reply.Of(ctx, &v1.InspectIssueWorktreeResponse{Data: &v1.InspectIssueWorktreeData{Status: worktreeStatusView(&st)}}, err), nil
}

// RemoveIssueWorktree removes an issue's worktree directory while preserving its branch.
func (s *TaskService) RemoveIssueWorktree(ctx context.Context, req *connect.Request[v1.RemoveIssueWorktreeRequest]) (*connect.Response[v1.RemoveIssueWorktreeResponse], error) {
	err := s.engine.RemoveIssueWorktree(ctx, req.Msg.GetIssueId())
	return reply.Of(ctx, &v1.RemoveIssueWorktreeResponse{Data: &v1.RemoveIssueWorktreeData{}}, err), nil
}
