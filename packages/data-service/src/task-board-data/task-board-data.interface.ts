import { type BrandedService, createServiceId } from '@batonai/bedrock/di';
import type { IDaemonSubscription } from '@batonai/infra';
import type {
  Answer,
  ConversationEvent,
  FileEdit,
  FileRef,
  PathRef,
  TurnContent,
} from '../common/session-types';

export type ProjectStatus = 'backlog' | 'planned' | 'active' | 'paused' | 'completed' | 'cancelled';
export type TaskPriority = 'urgent' | 'high' | 'medium' | 'low' | 'none';
export type ProjectLeadKind = 'user' | 'agent';
export type ProjectResourceKind = 'local_directory';
export type ProjectExecutionMode = 'worktree' | 'in_place';

export interface ProjectResource {
  readonly resourceId: string;
  readonly projectId: string;
  readonly kind: ProjectResourceKind;
  readonly path: string;
  readonly label: string;
  readonly executionMode: ProjectExecutionMode;
  readonly position: number;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface Project {
  readonly projectId: string;
  readonly title: string;
  readonly description: string;
  readonly icon: string;
  readonly status: ProjectStatus;
  readonly priority: TaskPriority;
  readonly leadKind?: ProjectLeadKind;
  readonly leadId?: string;
  readonly startAt?: string;
  readonly dueAt?: string;
  readonly archivedAt?: string;
  readonly listSeq: number;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly resources: readonly ProjectResource[];
}

export interface DirectoryProbe {
  readonly path: string;
  readonly isGitRepo: boolean;
  readonly gitRoot: string;
  readonly hasHead: boolean;
  readonly supportsWorktree: boolean;
  readonly recommendedExecutionMode: ProjectExecutionMode;
}

export interface ProjectListSnapshot {
  readonly listSeq: number;
  readonly projects: readonly Project[];
}

export interface CreateProjectInput {
  readonly title: string;
  readonly description?: string;
  readonly icon?: string;
  readonly status?: ProjectStatus;
  readonly priority?: TaskPriority;
  readonly leadKind?: ProjectLeadKind;
  readonly leadId?: string;
  readonly startAt?: string;
  readonly dueAt?: string;
}

export interface UpdateProjectPatch {
  readonly title?: string;
  readonly description?: string;
  readonly icon?: string;
  readonly status?: ProjectStatus;
  readonly priority?: TaskPriority;
  readonly leadKind?: ProjectLeadKind;
  readonly leadId?: string;
  readonly clearLead?: boolean;
  readonly startAt?: string;
  readonly clearStartAt?: boolean;
  readonly dueAt?: string;
  readonly clearDueAt?: boolean;
}

export interface ProjectResourceInput {
  readonly kind?: ProjectResourceKind;
  readonly path: string;
  readonly label?: string;
  readonly executionMode?: ProjectExecutionMode;
}

export interface ProjectResourcePatch {
  readonly label?: string;
  readonly executionMode?: ProjectExecutionMode;
  readonly position?: number;
}

export type IssueStatusCategory = 'unstarted' | 'started' | 'done' | 'closed';
export type IssueActorKind = 'user' | 'agent' | 'system';
export type IssueAssigneeKind = 'user' | 'agent';
export type IssueTaskStatus =
  | 'queued'
  | 'preparing'
  | 'running'
  | 'completed'
  | 'failed'
  | 'cancelled';
export type IssueTaskTriggerKind = 'assign' | 'status' | 'comment' | 'manual' | 'rerun';

export interface IssueStatus {
  readonly key: string;
  readonly name: string;
  readonly description: string;
  readonly category: IssueStatusCategory;
  readonly color: string;
  readonly icon: string;
  readonly isSystem: boolean;
  readonly position: number;
  readonly archivedAt?: string;
}

export interface IssueLabel {
  readonly labelId: string;
  readonly projectId?: string;
  readonly name: string;
  readonly color: string;
  readonly description: string;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface Issue {
  readonly issueId: string;
  readonly number: number;
  readonly projectId?: string;
  readonly parentIssueId?: string;
  readonly title: string;
  readonly description: string;
  readonly paths: readonly PathRef[];
  readonly files: readonly FileRef[];
  readonly status: string;
  readonly priority: TaskPriority;
  readonly position: number;
  readonly cwd: string;
  readonly assigneeKind?: IssueAssigneeKind;
  readonly assigneeId?: string;
  readonly creatorKind: IssueActorKind;
  readonly creatorId?: string;
  readonly activeTaskId?: string;
  readonly pendingInteractions: number;
  readonly worktreePath: string;
  readonly branchName: string;
  readonly startAt?: string;
  readonly dueAt?: string;
  readonly pinnedAt?: string;
  readonly archivedAt?: string;
  readonly revision: number;
  readonly statusRevision: number;
  readonly listSeq: number;
  readonly lastActivityAt: string;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly labels: readonly IssueLabel[];
}

export interface IssueListSnapshot {
  readonly listSeq: number;
  readonly issues: readonly Issue[];
}

export interface IssueFilter {
  readonly projectId?: string;
  readonly parentIssueId?: string;
  readonly status?: string;
  readonly priority?: TaskPriority;
  readonly assigneeId?: string;
  readonly labelIds?: readonly string[];
  readonly includeArchived?: boolean;
  readonly afterListSeq?: number;
}

export interface CreateIssueInput {
  readonly projectId?: string;
  readonly parentIssueId?: string;
  readonly title: string;
  readonly description?: string;
  readonly fileIds?: readonly string[];
  readonly paths?: readonly PathRef[];
  readonly status?: string;
  readonly priority?: TaskPriority;
  readonly position?: number;
  readonly cwd?: string;
  readonly assigneeKind?: IssueAssigneeKind;
  readonly assigneeId?: string;
  readonly labelIds?: readonly string[];
  readonly startAt?: string;
  readonly dueAt?: string;
}

export interface UpdateIssuePatch {
  readonly expectedRevision?: number;
  readonly projectId?: string;
  readonly clearProject?: boolean;
  readonly parentIssueId?: string;
  readonly clearParent?: boolean;
  readonly title?: string;
  readonly description?: string;
  readonly fileIds?: readonly string[];
  readonly paths?: readonly PathRef[];
  readonly status?: string;
  readonly priority?: TaskPriority;
  readonly position?: number;
  readonly cwd?: string;
  readonly assigneeKind?: IssueAssigneeKind;
  readonly assigneeId?: string;
  readonly clearAssignee?: boolean;
  readonly labelIds?: readonly string[];
  readonly startAt?: string;
  readonly clearStartAt?: boolean;
  readonly dueAt?: string;
  readonly clearDueAt?: boolean;
  readonly pinned?: boolean;
}

export interface BatchUpdateIssuesInput {
  readonly issueIds: readonly string[];
  readonly status?: string;
  readonly priority?: TaskPriority;
  readonly projectId?: string;
  readonly clearProject?: boolean;
  readonly assigneeKind?: IssueAssigneeKind;
  readonly assigneeId?: string;
  readonly clearAssignee?: boolean;
}

export interface CreateLabelInput {
  readonly projectId?: string;
  readonly name: string;
  readonly color?: string;
  readonly description?: string;
}

export interface UpdateLabelPatch {
  readonly name?: string;
  readonly color?: string;
  readonly description?: string;
}

export interface IssueComment {
  readonly commentId: string;
  readonly issueId: string;
  readonly parentId?: string;
  readonly authorKind: IssueActorKind;
  readonly authorId?: string;
  readonly sourceTaskId?: string;
  readonly content: string;
  readonly files: readonly FileRef[];
  readonly paths: readonly PathRef[];
  readonly resolvedAt?: string;
  readonly deletedAt?: string;
  readonly revision: number;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface CreateCommentInput {
  readonly issueId: string;
  readonly parentId?: string;
  readonly content: string;
  readonly fileIds?: readonly string[];
  readonly paths?: readonly PathRef[];
}

export interface UpdateCommentPatch {
  readonly content: string;
  readonly fileIds?: readonly string[];
  readonly paths?: readonly PathRef[];
}

export interface IssueActivity {
  readonly activityId: string;
  readonly issueId: string;
  readonly actorKind: IssueActorKind;
  readonly actorId?: string;
  readonly action: string;
  readonly details: string;
  readonly createdAt: string;
}

export interface IssueTask {
  readonly taskId: string;
  readonly issueId: string;
  readonly agentId: string;
  readonly sessionId?: string;
  readonly turnId?: string;
  readonly startSeq: number;
  readonly status: IssueTaskStatus;
  readonly triggerKind: IssueTaskTriggerKind;
  readonly triggerCommentId?: string;
  readonly coalescedCommentIds: readonly string[];
  readonly forceFreshSession: boolean;
  readonly cwd: string;
  readonly worktreePath: string;
  readonly branchName: string;
  readonly resultSummary: string;
  readonly errorCode?: number;
  readonly errorMsg?: string;
  readonly queuedAt: string;
  readonly startedAt?: string;
  readonly endedAt?: string;
}

export interface ProjectIssueStats {
  readonly projectId: string;
  readonly total: number;
  readonly unstarted: number;
  readonly started: number;
  readonly done: number;
  readonly closed: number;
  readonly activeTasks: number;
}

export interface IssueWorktreeStatus {
  readonly exists: boolean;
  readonly worktreePath: string;
  readonly branchName: string;
  readonly dirtyFiles: number;
}

export interface TaskTurnPage {
  readonly turns: readonly TurnContent[];
  readonly hasOlderTurns: boolean;
  readonly lastSeq: number;
}

export interface TaskEventPage {
  readonly events: readonly ConversationEvent[];
  readonly lastSeq: number;
  readonly hasMore: boolean;
}

export class TaskBoardDataError extends Error {
  constructor(
    readonly kind: 'invalid-response',
    options?: ErrorOptions,
  ) {
    super('Invalid daemon task board response', options);
    this.name = 'TaskBoardDataError';
  }
}

type InvalidTaskBoardPush = { readonly type: 'invalid'; readonly error: TaskBoardDataError };

export type ProjectListPush =
  | {
      readonly type: 'project.summaries';
      readonly listSeq: number;
      readonly projects: readonly Project[];
    }
  | {
      readonly type: 'project.deleted';
      readonly listSeq: number;
      readonly projectId: string;
    }
  | InvalidTaskBoardPush;

export type IssueListPush =
  | {
      readonly type: 'issue.summaries';
      readonly listSeq: number;
      readonly issues: readonly Issue[];
    }
  | {
      readonly type: 'issue.deleted';
      readonly listSeq: number;
      readonly issueId: string;
    }
  | InvalidTaskBoardPush;

export type IssueDetailPush =
  | { readonly type: 'issue.updated'; readonly issue: Issue }
  | { readonly type: 'issue_comment.created'; readonly comment: IssueComment }
  | { readonly type: 'issue_comment.updated'; readonly comment: IssueComment }
  | { readonly type: 'issue_comment.deleted'; readonly issueId: string; readonly commentId: string }
  | { readonly type: 'issue_activity.created'; readonly activity: IssueActivity }
  | { readonly type: 'issue_task.updated'; readonly task: IssueTask }
  | InvalidTaskBoardPush;

export type IssueTaskEventsPush =
  | {
      readonly type: 'issue_task.events';
      readonly fromSeq: number;
      readonly toSeq: number;
      readonly taskId: string;
      readonly events: readonly ConversationEvent[];
    }
  | InvalidTaskBoardPush;

/** Communicates with the daemon's embedded project and issue RPCs and stream topics. */
export interface ITaskBoardDataService extends BrandedService {
  // Projects
  listProjects(
    includeArchived?: boolean,
    afterListSeq?: number,
    signal?: AbortSignal,
  ): Promise<ProjectListSnapshot>;
  getProject(projectId: string, signal?: AbortSignal): Promise<Project>;
  createProject(input: CreateProjectInput): Promise<Project>;
  updateProject(projectId: string, patch: UpdateProjectPatch): Promise<Project>;
  archiveProject(projectId: string): Promise<Project>;
  restoreProject(projectId: string): Promise<Project>;
  deleteProject(projectId: string): Promise<void>;
  addProjectResource(projectId: string, input: ProjectResourceInput): Promise<ProjectResource>;
  updateProjectResource(
    projectId: string,
    resourceId: string,
    patch: ProjectResourcePatch,
  ): Promise<ProjectResource>;
  deleteProjectResource(projectId: string, resourceId: string): Promise<void>;
  probeDirectory(path: string, signal?: AbortSignal): Promise<DirectoryProbe>;

  // Issues & Labels
  listStatuses(includeArchived?: boolean, signal?: AbortSignal): Promise<IssueStatus[]>;
  listIssues(filter?: IssueFilter, signal?: AbortSignal): Promise<IssueListSnapshot>;
  getIssue(issueId: string, signal?: AbortSignal): Promise<Issue>;
  createIssue(input: CreateIssueInput): Promise<Issue>;
  updateIssue(issueId: string, patch: UpdateIssuePatch): Promise<Issue>;
  moveIssue(
    issueId: string,
    status: string,
    position: number,
    expectedRevision?: number,
  ): Promise<Issue>;
  batchUpdateIssues(input: BatchUpdateIssuesInput): Promise<Issue[]>;
  archiveIssue(issueId: string): Promise<Issue>;
  restoreIssue(issueId: string): Promise<Issue>;
  deleteIssue(issueId: string): Promise<void>;
  getProjectIssueStats(
    projectIds: readonly string[],
    signal?: AbortSignal,
  ): Promise<ProjectIssueStats[]>;
  listLabels(projectId?: string, signal?: AbortSignal): Promise<IssueLabel[]>;
  createLabel(input: CreateLabelInput): Promise<IssueLabel>;
  updateLabel(labelId: string, patch: UpdateLabelPatch): Promise<IssueLabel>;
  deleteLabel(labelId: string): Promise<void>;
  setIssueLabels(issueId: string, labelIds: readonly string[]): Promise<Issue>;

  // Comments & Activities
  listComments(issueId: string, signal?: AbortSignal): Promise<IssueComment[]>;
  createComment(input: CreateCommentInput): Promise<IssueComment>;
  updateComment(commentId: string, patch: UpdateCommentPatch): Promise<IssueComment>;
  deleteComment(commentId: string): Promise<void>;
  resolveComment(commentId: string, resolved: boolean): Promise<IssueComment>;
  listActivities(issueId: string, signal?: AbortSignal): Promise<IssueActivity[]>;

  // Tasks, Transcripts & Worktree
  listIssueTasks(issueId: string, signal?: AbortSignal): Promise<IssueTask[]>;
  getIssueTask(taskId: string, signal?: AbortSignal): Promise<IssueTask>;
  runIssue(issueId: string): Promise<IssueTask>;
  rerunIssue(issueId: string, freshSession?: boolean): Promise<IssueTask>;
  cancelIssueTask(taskId: string): Promise<IssueTask>;
  listTaskTurns(
    taskId: string,
    beforeIndex?: number,
    limit?: number,
    signal?: AbortSignal,
  ): Promise<TaskTurnPage>;
  listTaskEvents(
    taskId: string,
    afterSeq?: number,
    limit?: number,
    signal?: AbortSignal,
  ): Promise<TaskEventPage>;
  readTaskTurn(taskId: string, turnId: string, signal?: AbortSignal): Promise<TurnContent>;
  readTaskChange(
    taskId: string,
    seq: number,
    index: number,
    signal?: AbortSignal,
  ): Promise<FileEdit>;
  answerIssueInteraction(issueId: string, interactionId: string, answer: Answer): Promise<void>;
  inspectIssueWorktree(issueId: string, signal?: AbortSignal): Promise<IssueWorktreeStatus>;
  removeIssueWorktree(issueId: string): Promise<void>;

  // Stream subscriptions
  subscribeProjects(receive: (push: ProjectListPush) => void): IDaemonSubscription;
  subscribeIssues(receive: (push: IssueListPush) => void): IDaemonSubscription;
  subscribeIssue(issueId: string, receive: (push: IssueDetailPush) => void): IDaemonSubscription;
  subscribeIssueTask(
    taskId: string,
    receive: (push: IssueTaskEventsPush) => void,
  ): IDaemonSubscription;
}

export const ITaskBoardDataService =
  createServiceId<ITaskBoardDataService>()('taskBoardDataService');
