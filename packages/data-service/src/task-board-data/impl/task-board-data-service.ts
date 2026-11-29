import { Disposable } from '@batonai/bedrock/dispose';
import {
  IDaemonStreamService,
  type IDaemonSubscription,
  IDaemonTransportService,
} from '@batonai/infra';
import {
  IssueCommentService,
  IssueService,
  IssueTaskService,
} from '@batonai/proto/daemon/v1/issue';
import { ProjectService } from '@batonai/proto/daemon/v1/project';
import type {
  Answer,
  FileEdit,
  TurnContent,
} from '../../agent-conversation-data/agent-conversation-data.interface';
import { encodeAnswer, mapEvent, mapTurnContent } from '../../common/agent-event-mapper';
import { fileEditKind } from '../../common/agent-event-schema';
import { encodeTimestamp } from '../../common/agent-response';
import {
  type BatchUpdateIssuesInput,
  type CreateCommentInput,
  type CreateIssueInput,
  type CreateLabelInput,
  type CreateProjectInput,
  type DirectoryProbe,
  type Issue,
  type IssueActivity,
  type IssueComment,
  type IssueDetailPush,
  type IssueFilter,
  type IssueLabel,
  type IssueListPush,
  type IssueListSnapshot,
  type IssueStatus,
  type IssueTask,
  type IssueTaskEventsPush,
  type IssueWorktreeStatus,
  type ITaskBoardDataService,
  type Project,
  type ProjectIssueStats,
  type ProjectListPush,
  type ProjectListSnapshot,
  type ProjectResource,
  type ProjectResourceInput,
  type ProjectResourcePatch,
  TaskBoardDataError,
  type TaskEventPage,
  type TaskTurnPage,
  type UpdateCommentPatch,
  type UpdateIssuePatch,
  type UpdateLabelPatch,
  type UpdateProjectPatch,
} from '../task-board-data.interface';
import {
  mapDirectoryProbe,
  mapIssue,
  mapIssueActivity,
  mapIssueComment,
  mapIssueLabel,
  mapIssueStatus,
  mapIssueTask,
  mapIssueWorktreeStatus,
  mapProject,
  mapProjectIssueStats,
  mapProjectResource,
} from './task-board-mapper';
import {
  decodeTaskBoardJson,
  issueDetailPushSchema,
  issueListPushSchema,
  issueTaskEventsPushSchema,
  parseTaskBoard,
  projectListPushSchema,
  requireField,
  toSeq,
} from './task-board-schema';

export class TaskBoardDataService extends Disposable implements ITaskBoardDataService {
  static readonly deps = [IDaemonTransportService, IDaemonStreamService] as const;
  declare readonly _serviceBrand: undefined;

  constructor(
    private readonly transport: IDaemonTransportService,
    private readonly stream: IDaemonStreamService,
  ) {
    super();
  }

  private projects() {
    return this.transport.createClient(ProjectService);
  }

  private issues() {
    return this.transport.createClient(IssueService);
  }

  private comments() {
    return this.transport.createClient(IssueCommentService);
  }

  private tasks() {
    return this.transport.createClient(IssueTaskService);
  }

  // --- Projects ---

  async listProjects(
    includeArchived = false,
    afterListSeq = 0,
    signal?: AbortSignal,
  ): Promise<ProjectListSnapshot> {
    const client = await this.projects();
    const { listSeq, projects } = requireField(
      await client.listProjects(
        { includeArchived, afterListSeq: BigInt(afterListSeq) },
        { signal },
      ),
    );
    return {
      listSeq: toSeq(listSeq),
      projects: projects.map(mapProject),
    };
  }

  async getProject(projectId: string, signal?: AbortSignal): Promise<Project> {
    const client = await this.projects();
    return mapProject(requireField(await client.getProject({ projectId }, { signal })).project);
  }

  async createProject(input: CreateProjectInput): Promise<Project> {
    const client = await this.projects();
    return mapProject(
      requireField(
        await client.createProject({
          title: input.title,
          description: input.description ?? '',
          icon: input.icon ?? '',
          status: input.status,
          priority: input.priority,
          leadKind: input.leadKind,
          leadId: input.leadId,
          startAt: encodeTimestamp(input.startAt),
          dueAt: encodeTimestamp(input.dueAt),
        }),
      ).project,
    );
  }

  async updateProject(projectId: string, patch: UpdateProjectPatch): Promise<Project> {
    const client = await this.projects();
    return mapProject(
      requireField(
        await client.updateProject({
          projectId,
          title: patch.title,
          description: patch.description,
          icon: patch.icon,
          status: patch.status,
          priority: patch.priority,
          leadKind: patch.leadKind,
          leadId: patch.leadId,
          clearLead: patch.clearLead ?? false,
          startAt: encodeTimestamp(patch.startAt),
          clearStartAt: patch.clearStartAt ?? false,
          dueAt: encodeTimestamp(patch.dueAt),
          clearDueAt: patch.clearDueAt ?? false,
        }),
      ).project,
    );
  }

  async archiveProject(projectId: string): Promise<Project> {
    const client = await this.projects();
    return mapProject(requireField(await client.archiveProject({ projectId })).project);
  }

  async restoreProject(projectId: string): Promise<Project> {
    const client = await this.projects();
    return mapProject(requireField(await client.restoreProject({ projectId })).project);
  }

  async deleteProject(projectId: string): Promise<void> {
    const client = await this.projects();
    await client.deleteProject({ projectId });
  }

  async addProjectResource(
    projectId: string,
    input: ProjectResourceInput,
  ): Promise<ProjectResource> {
    const client = await this.projects();
    return mapProjectResource(
      requireField(
        await client.addProjectResource({
          projectId,
          kind: input.kind ?? 'local_directory',
          path: input.path,
          label: input.label ?? '',
          executionMode: input.executionMode,
        }),
      ).resource,
    );
  }

  async updateProjectResource(
    projectId: string,
    resourceId: string,
    patch: ProjectResourcePatch,
  ): Promise<ProjectResource> {
    const client = await this.projects();
    return mapProjectResource(
      requireField(
        await client.updateProjectResource({
          projectId,
          resourceId,
          label: patch.label,
          executionMode: patch.executionMode,
          position: patch.position,
        }),
      ).resource,
    );
  }

  async deleteProjectResource(projectId: string, resourceId: string): Promise<void> {
    const client = await this.projects();
    await client.deleteProjectResource({ projectId, resourceId });
  }

  async probeDirectory(path: string, signal?: AbortSignal): Promise<DirectoryProbe> {
    const client = await this.projects();
    return mapDirectoryProbe(requireField(await client.probeDirectory({ path }, { signal })).probe);
  }

  // --- Issues & Labels ---

  async listStatuses(includeArchived = false, signal?: AbortSignal): Promise<IssueStatus[]> {
    const client = await this.issues();
    return requireField(await client.listStatuses({ includeArchived }, { signal })).statuses.map(
      mapIssueStatus,
    );
  }

  async listIssues(filter: IssueFilter = {}, signal?: AbortSignal): Promise<IssueListSnapshot> {
    const client = await this.issues();
    const { listSeq, issues } = requireField(
      await client.listIssues(
        {
          projectId: filter.projectId,
          parentIssueId: filter.parentIssueId,
          status: filter.status,
          priority: filter.priority,
          assigneeId: filter.assigneeId,
          labelIds: filter.labelIds ? [...filter.labelIds] : [],
          includeArchived: filter.includeArchived ?? false,
          afterListSeq: BigInt(filter.afterListSeq ?? 0),
        },
        { signal },
      ),
    );
    return {
      listSeq: toSeq(listSeq),
      issues: issues.map(mapIssue),
    };
  }

  async getIssue(issueId: string, signal?: AbortSignal): Promise<Issue> {
    const client = await this.issues();
    return mapIssue(requireField(await client.getIssue({ issueId }, { signal })).issue);
  }

  async createIssue(input: CreateIssueInput): Promise<Issue> {
    const client = await this.issues();
    return mapIssue(
      requireField(
        await client.createIssue({
          projectId: input.projectId,
          parentIssueId: input.parentIssueId,
          title: input.title,
          description: input.description ?? '',
          fileIds: input.fileIds ? [...input.fileIds] : [],
          paths: input.paths ? input.paths.map((item) => ({ ...item })) : [],
          status: input.status,
          priority: input.priority,
          position: input.position,
          cwd: input.cwd ?? '',
          assigneeKind: input.assigneeKind,
          assigneeId: input.assigneeId,
          labelIds: input.labelIds ? [...input.labelIds] : [],
          startAt: encodeTimestamp(input.startAt),
          dueAt: encodeTimestamp(input.dueAt),
        }),
      ).issue,
    );
  }

  async updateIssue(issueId: string, patch: UpdateIssuePatch): Promise<Issue> {
    const client = await this.issues();
    return mapIssue(
      requireField(
        await client.updateIssue({
          issueId,
          expectedRevision:
            patch.expectedRevision === undefined ? undefined : BigInt(patch.expectedRevision),
          projectId: patch.projectId,
          clearProject: patch.clearProject ?? false,
          parentIssueId: patch.parentIssueId,
          clearParent: patch.clearParent ?? false,
          title: patch.title,
          description: patch.description,
          fileIds: patch.fileIds === undefined ? undefined : { values: [...patch.fileIds] },
          paths:
            patch.paths === undefined
              ? undefined
              : { values: patch.paths.map((item) => ({ ...item })) },
          status: patch.status,
          priority: patch.priority,
          position: patch.position,
          cwd: patch.cwd,
          assigneeKind: patch.assigneeKind,
          assigneeId: patch.assigneeId,
          clearAssignee: patch.clearAssignee ?? false,
          labelIds: patch.labelIds === undefined ? undefined : { values: [...patch.labelIds] },
          startAt: encodeTimestamp(patch.startAt),
          clearStartAt: patch.clearStartAt ?? false,
          dueAt: encodeTimestamp(patch.dueAt),
          clearDueAt: patch.clearDueAt ?? false,
          pinned: patch.pinned,
        }),
      ).issue,
    );
  }

  async moveIssue(
    issueId: string,
    status: string,
    position: number,
    expectedRevision?: number,
  ): Promise<Issue> {
    const client = await this.issues();
    return mapIssue(
      requireField(
        await client.moveIssue({
          issueId,
          status,
          position,
          expectedRevision: expectedRevision === undefined ? undefined : BigInt(expectedRevision),
        }),
      ).issue,
    );
  }

  async batchUpdateIssues(input: BatchUpdateIssuesInput): Promise<Issue[]> {
    const client = await this.issues();
    return requireField(
      await client.batchUpdateIssues({
        issueIds: [...input.issueIds],
        status: input.status,
        priority: input.priority,
        projectId: input.projectId,
        clearProject: input.clearProject ?? false,
        assigneeKind: input.assigneeKind,
        assigneeId: input.assigneeId,
        clearAssignee: input.clearAssignee ?? false,
      }),
    ).issues.map(mapIssue);
  }

  async archiveIssue(issueId: string): Promise<Issue> {
    const client = await this.issues();
    return mapIssue(requireField(await client.archiveIssue({ issueId })).issue);
  }

  async restoreIssue(issueId: string): Promise<Issue> {
    const client = await this.issues();
    return mapIssue(requireField(await client.restoreIssue({ issueId })).issue);
  }

  async deleteIssue(issueId: string): Promise<void> {
    const client = await this.issues();
    await client.deleteIssue({ issueId });
  }

  async getProjectIssueStats(
    projectIds: readonly string[],
    signal?: AbortSignal,
  ): Promise<ProjectIssueStats[]> {
    const client = await this.issues();
    return requireField(
      await client.getProjectIssueStats({ projectIds: [...projectIds] }, { signal }),
    ).stats.map(mapProjectIssueStats);
  }

  async listLabels(projectId?: string, signal?: AbortSignal): Promise<IssueLabel[]> {
    const client = await this.issues();
    return requireField(await client.listLabels({ projectId }, { signal })).labels.map(
      mapIssueLabel,
    );
  }

  async createLabel(input: CreateLabelInput): Promise<IssueLabel> {
    const client = await this.issues();
    return mapIssueLabel(
      requireField(
        await client.createLabel({
          projectId: input.projectId,
          name: input.name,
          color: input.color ?? '',
          description: input.description ?? '',
        }),
      ).label,
    );
  }

  async updateLabel(labelId: string, patch: UpdateLabelPatch): Promise<IssueLabel> {
    const client = await this.issues();
    return mapIssueLabel(
      requireField(
        await client.updateLabel({
          labelId,
          name: patch.name,
          color: patch.color,
          description: patch.description,
        }),
      ).label,
    );
  }

  async deleteLabel(labelId: string): Promise<void> {
    const client = await this.issues();
    await client.deleteLabel({ labelId });
  }

  async setIssueLabels(issueId: string, labelIds: readonly string[]): Promise<Issue> {
    const client = await this.issues();
    return mapIssue(
      requireField(await client.setIssueLabels({ issueId, labelIds: [...labelIds] })).issue,
    );
  }

  // --- Comments & Activities ---

  async listComments(issueId: string, signal?: AbortSignal): Promise<IssueComment[]> {
    const client = await this.comments();
    return requireField(await client.listComments({ issueId }, { signal })).comments.map(
      mapIssueComment,
    );
  }

  async createComment(input: CreateCommentInput): Promise<IssueComment> {
    const client = await this.comments();
    return mapIssueComment(
      requireField(
        await client.createComment({
          issueId: input.issueId,
          parentId: input.parentId,
          content: input.content,
          fileIds: input.fileIds ? [...input.fileIds] : [],
          paths: input.paths ? input.paths.map((item) => ({ ...item })) : [],
        }),
      ).comment,
    );
  }

  async updateComment(commentId: string, patch: UpdateCommentPatch): Promise<IssueComment> {
    const client = await this.comments();
    return mapIssueComment(
      requireField(
        await client.updateComment({
          commentId,
          content: patch.content,
          fileIds: patch.fileIds === undefined ? undefined : { values: [...patch.fileIds] },
          paths:
            patch.paths === undefined
              ? undefined
              : { values: patch.paths.map((item) => ({ ...item })) },
        }),
      ).comment,
    );
  }

  async deleteComment(commentId: string): Promise<void> {
    const client = await this.comments();
    await client.deleteComment({ commentId });
  }

  async resolveComment(commentId: string, resolved: boolean): Promise<IssueComment> {
    const client = await this.comments();
    return mapIssueComment(
      requireField(await client.resolveComment({ commentId, resolved })).comment,
    );
  }

  async listActivities(issueId: string, signal?: AbortSignal): Promise<IssueActivity[]> {
    const client = await this.comments();
    return requireField(await client.listActivities({ issueId }, { signal })).activities.map(
      mapIssueActivity,
    );
  }

  // --- Tasks, Transcripts & Worktree ---

  async listIssueTasks(issueId: string, signal?: AbortSignal): Promise<IssueTask[]> {
    const client = await this.tasks();
    return requireField(await client.listIssueTasks({ issueId }, { signal })).tasks.map(
      mapIssueTask,
    );
  }

  async getIssueTask(taskId: string, signal?: AbortSignal): Promise<IssueTask> {
    const client = await this.tasks();
    return mapIssueTask(requireField(await client.getIssueTask({ taskId }, { signal })).task);
  }

  async runIssue(issueId: string): Promise<IssueTask> {
    const client = await this.tasks();
    return mapIssueTask(requireField(await client.runIssue({ issueId })).task);
  }

  async rerunIssue(issueId: string, freshSession = false): Promise<IssueTask> {
    const client = await this.tasks();
    return mapIssueTask(requireField(await client.rerunIssue({ issueId, freshSession })).task);
  }

  async cancelIssueTask(taskId: string): Promise<IssueTask> {
    const client = await this.tasks();
    return mapIssueTask(requireField(await client.cancelIssueTask({ taskId })).task);
  }

  async listTaskTurns(
    taskId: string,
    beforeIndex = 0,
    limit = 20,
    signal?: AbortSignal,
  ): Promise<TaskTurnPage> {
    const client = await this.tasks();
    const { turns, hasOlderTurns, lastSeq } = requireField(
      await client.listTaskTurns({ taskId, beforeIndex: BigInt(beforeIndex), limit }, { signal }),
    );
    return {
      turns: turns.map(mapTurnContent),
      hasOlderTurns,
      lastSeq: Number(lastSeq),
    };
  }

  async listTaskEvents(
    taskId: string,
    afterSeq = 0,
    limit = 200,
    signal?: AbortSignal,
  ): Promise<TaskEventPage> {
    const client = await this.tasks();
    const { events, lastSeq, hasMore } = requireField(
      await client.listTaskEvents({ taskId, afterSeq: BigInt(afterSeq), limit }, { signal }),
    );
    return {
      events: events.map(mapEvent),
      lastSeq: toSeq(lastSeq),
      hasMore,
    };
  }

  async readTaskTurn(taskId: string, turnId: string, signal?: AbortSignal): Promise<TurnContent> {
    const client = await this.tasks();
    return mapTurnContent(
      requireField(requireField(await client.readTaskTurn({ taskId, turnId }, { signal })).turn),
    );
  }

  async readTaskChange(
    taskId: string,
    seq: number,
    index: number,
    signal?: AbortSignal,
  ): Promise<FileEdit> {
    const client = await this.tasks();
    const { path, movePath, kind, diff } = requireField(
      await client.readTaskChange({ taskId, seq: BigInt(seq), index }, { signal }),
    );
    return {
      path,
      movePath: movePath || undefined,
      kind: parseTaskBoard(fileEditKind, kind),
      diff: diff || undefined,
    };
  }

  async answerIssueInteraction(
    issueId: string,
    interactionId: string,
    answer: Answer,
  ): Promise<void> {
    const client = await this.tasks();
    await client.answerIssueInteraction({
      issueId,
      interactionId,
      status: answer.status,
      answer: encodeAnswer(answer),
    });
  }

  async inspectIssueWorktree(issueId: string, signal?: AbortSignal): Promise<IssueWorktreeStatus> {
    const client = await this.tasks();
    return mapIssueWorktreeStatus(
      requireField(await client.inspectIssueWorktree({ issueId }, { signal })).status,
    );
  }

  async removeIssueWorktree(issueId: string): Promise<void> {
    const client = await this.tasks();
    await client.removeIssueWorktree({ issueId });
  }

  // --- Stream Subscriptions ---

  subscribeProjects(receive: (push: ProjectListPush) => void): IDaemonSubscription {
    return this.stream.subscribe('projects', ({ payload }) => {
      receive(
        readTaskBoardPush(() =>
          parseTaskBoard(projectListPushSchema, decodeTaskBoardJson(payload)),
        ),
      );
    });
  }

  subscribeIssues(receive: (push: IssueListPush) => void): IDaemonSubscription {
    return this.stream.subscribe('issues', ({ payload }) => {
      receive(
        readTaskBoardPush(() => parseTaskBoard(issueListPushSchema, decodeTaskBoardJson(payload))),
      );
    });
  }

  subscribeIssue(issueId: string, receive: (push: IssueDetailPush) => void): IDaemonSubscription {
    return this.stream.subscribe(`issue:${issueId}`, ({ payload }) => {
      receive(
        readTaskBoardPush(() =>
          parseTaskBoard(issueDetailPushSchema, decodeTaskBoardJson(payload)),
        ),
      );
    });
  }

  subscribeIssueTask(
    taskId: string,
    receive: (push: IssueTaskEventsPush) => void,
  ): IDaemonSubscription {
    return this.stream.subscribe(`issue_task:${taskId}`, ({ payload }) => {
      receive(
        readTaskBoardPush(() =>
          parseTaskBoard(issueTaskEventsPushSchema, decodeTaskBoardJson(payload)),
        ),
      );
    });
  }
}

function readTaskBoardPush<T>(
  decode: () => T,
): T | { readonly type: 'invalid'; readonly error: TaskBoardDataError } {
  try {
    return decode();
  } catch (cause) {
    const error =
      cause instanceof TaskBoardDataError
        ? cause
        : new TaskBoardDataError('invalid-response', { cause });
    return { type: 'invalid', error };
  }
}
