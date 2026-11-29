import { getService, InstantiationService, ServiceRegistry } from '@batonai/bedrock/di';
import { Disposable, type IDisposable } from '@batonai/bedrock/dispose';
import { Emitter } from '@batonai/bedrock/event';
import {
  type Agent,
  type Answer,
  type BatchUpdateIssuesInput,
  type ConversationEvent,
  type CreateCommentInput,
  type CreateIssueInput,
  type CreateLabelInput,
  type CreateProjectInput,
  type DirectoryProbe,
  type FileEdit,
  type FileRef,
  type FileUploadOptions,
  IAgentDataService,
  IFileDataService,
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
  ITaskBoardDataService,
  ITaskBoardPresentationDataService,
  type Project,
  type ProjectIssueStats,
  type ProjectListPush,
  type ProjectListSnapshot,
  type ProjectResource,
  type ProjectResourceInput,
  type ProjectResourcePatch,
  type TaskBoardPresentationPreferences,
  type TaskEventPage,
  type TaskTurnPage,
  type TurnContent,
  type UpdateCommentPatch,
  type UpdateIssuePatch,
  type UpdateLabelPatch,
  type UpdateProjectPatch,
} from '@batonai/data-service';
import {
  type DaemonEvent,
  type DaemonStreamStatus,
  IDaemonStreamService,
  type IDaemonSubscription,
  IHostFileService,
} from '@batonai/infra';
import { configureSessionBase } from '@batonai/session-base/register';
import { configureTaskBoardFeature } from '../register';
import { ITaskBoardService } from '../task-board/task-board.interface';

export const NOW = '2026-11-26T10:00:00Z';

export const DEFAULT_STATUSES: IssueStatus[] = [
  {
    key: 'backlog',
    name: 'Backlog',
    description: '',
    category: 'unstarted',
    color: '#94a3b8',
    icon: 'circle-dashed',
    isSystem: true,
    position: 1000,
  },
  {
    key: 'todo',
    name: 'Todo',
    description: '',
    category: 'unstarted',
    color: '#64748b',
    icon: 'circle',
    isSystem: true,
    position: 2000,
  },
  {
    key: 'in_progress',
    name: 'In Progress',
    description: '',
    category: 'started',
    color: '#f59e0b',
    icon: 'loader',
    isSystem: true,
    position: 3000,
  },
  {
    key: 'in_review',
    name: 'In Review',
    description: '',
    category: 'started',
    color: '#3b82f6',
    icon: 'eye',
    isSystem: true,
    position: 4000,
  },
  {
    key: 'blocked',
    name: 'Blocked',
    description: '',
    category: 'started',
    color: '#ef4444',
    icon: 'ban',
    isSystem: true,
    position: 5000,
  },
  {
    key: 'done',
    name: 'Done',
    description: '',
    category: 'done',
    color: '#22c55e',
    icon: 'check-circle',
    isSystem: true,
    position: 6000,
  },
  {
    key: 'cancelled',
    name: 'Cancelled',
    description: '',
    category: 'closed',
    color: '#71717a',
    icon: 'x-circle',
    isSystem: true,
    position: 7000,
  },
];

export function makeProject(overrides: Partial<Project> = {}): Project {
  return {
    projectId: 'proj-1',
    title: 'Core Engine',
    description: '',
    icon: 'cpu',
    status: 'active',
    priority: 'medium',
    listSeq: 1,
    createdAt: NOW,
    updatedAt: NOW,
    resources: [],
    ...overrides,
  };
}

export function makeIssue(overrides: Partial<Issue> = {}): Issue {
  return {
    issueId: 'iss-1',
    number: 1,
    title: 'Fix startup crash',
    description: '',
    paths: [],
    files: [],
    status: 'todo',
    priority: 'medium',
    position: 1000,
    cwd: '',
    creatorKind: 'user',
    pendingInteractions: 0,
    worktreePath: '',
    branchName: '',
    revision: 1,
    statusRevision: 1,
    listSeq: 1,
    lastActivityAt: NOW,
    createdAt: NOW,
    updatedAt: NOW,
    labels: [],
    ...overrides,
  };
}

export function makeComment(overrides: Partial<IssueComment> = {}): IssueComment {
  return {
    commentId: 'c-1',
    issueId: 'iss-1',
    authorKind: 'user',
    content: 'Please check this',
    files: [],
    paths: [],
    revision: 1,
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
}

export function makeTask(overrides: Partial<IssueTask> = {}): IssueTask {
  return {
    taskId: 'task-1',
    issueId: 'iss-1',
    agentId: 'agent-1',
    sessionId: 'sess-1',
    turnId: 'turn-1',
    startSeq: 1,
    status: 'running',
    triggerKind: 'assign',
    coalescedCommentIds: [],
    forceFreshSession: false,
    cwd: '/tmp/wt/iss-1',
    worktreePath: '/tmp/wt/iss-1',
    branchName: 'baton/issue-1',
    resultSummary: '',
    queuedAt: NOW,
    startedAt: NOW,
    ...overrides,
  };
}

export class FakeDaemonStreamService extends Disposable implements IDaemonStreamService {
  declare readonly _serviceBrand: undefined;
  private readonly statusEmitter = this._register(new Emitter<[DaemonStreamStatus]>());
  private readonly resyncHandlers = new Set<(signal: AbortSignal) => Promise<void>>();
  status: DaemonStreamStatus = 'connected';
  readonly onDidChangeStatus = this.statusEmitter.event;

  start(): void {}

  subscribe(_topic: string, _receive: (event: DaemonEvent) => void): IDaemonSubscription {
    return { ready: Promise.resolve(true), dispose() {} };
  }

  onResync(refresh: (signal: AbortSignal) => Promise<void>): IDisposable {
    this.resyncHandlers.add(refresh);
    return { dispose: () => this.resyncHandlers.delete(refresh) };
  }

  async triggerResync(): Promise<void> {
    const controller = new AbortController();
    await Promise.all([...this.resyncHandlers].map((handler) => handler(controller.signal)));
  }
}

export class FakeFileDataService extends Disposable implements IFileDataService {
  declare readonly _serviceBrand: undefined;
  nextId = 1;

  async upload(_blob: Blob, options: FileUploadOptions): Promise<FileRef> {
    return {
      fileId: `file-${this.nextId++}`,
      name: options.name,
      mimeType: options.mimeType,
      size: 64,
    };
  }

  async importFile(path: string): Promise<FileRef> {
    return {
      fileId: `file-${this.nextId++}`,
      name: path.split('/').pop() ?? 'file',
      mimeType: 'text/plain',
      size: 64,
    };
  }

  fileUrl(fileId: string): string {
    return `baton://files/${fileId}`;
  }

  async readFile(): Promise<Blob> {
    return new Blob(['ok']);
  }

  async readImage(): Promise<Blob> {
    return new Blob(['img']);
  }
}

export class FakeTaskBoardDataService extends Disposable implements ITaskBoardDataService {
  declare readonly _serviceBrand: undefined;

  statuses: IssueStatus[] = [...DEFAULT_STATUSES];
  projects = new Map<string, Project>();
  labels = new Map<string, IssueLabel>();
  issues = new Map<string, Issue>();
  comments = new Map<string, IssueComment[]>();
  activities = new Map<string, IssueActivity[]>();
  tasks = new Map<string, IssueTask[]>();
  worktrees = new Map<string, IssueWorktreeStatus>();
  taskTurns = new Map<string, TurnContent[]>();
  taskOlderTurns = new Map<string, TurnContent[]>();
  taskEvents = new Map<string, ConversationEvent[]>();
  stats: ProjectIssueStats[] = [];

  projectSeq = 1;
  issueSeq = 1;

  moveIssueOverride?: (
    issueId: string,
    status: string,
    position: number,
    expectedRevision?: number,
  ) => Promise<Issue>;

  private readonly projectListeners = new Set<(push: ProjectListPush) => void>();
  private readonly issueListeners = new Set<(push: IssueListPush) => void>();
  private readonly detailListeners = new Map<string, Set<(push: IssueDetailPush) => void>>();
  private readonly taskListeners = new Map<string, Set<(push: IssueTaskEventsPush) => void>>();

  emitProjects(push: ProjectListPush): void {
    for (const listener of this.projectListeners) {
      listener(push);
    }
  }

  emitIssues(push: IssueListPush): void {
    for (const listener of this.issueListeners) {
      listener(push);
    }
  }

  emitIssueDetail(issueId: string, push: IssueDetailPush): void {
    for (const listener of this.detailListeners.get(issueId) ?? []) {
      listener(push);
    }
  }

  emitTaskEvents(taskId: string, push: IssueTaskEventsPush): void {
    for (const listener of this.taskListeners.get(taskId) ?? []) {
      listener(push);
    }
  }

  // --- Projects ---

  async listProjects(includeArchived = false, afterListSeq = 0): Promise<ProjectListSnapshot> {
    const items = [...this.projects.values()].filter(
      (project) => (includeArchived || !project.archivedAt) && project.listSeq > afterListSeq,
    );
    return { listSeq: this.projectSeq, projects: items };
  }

  async getProject(projectId: string): Promise<Project> {
    const project = this.projects.get(projectId);
    if (!project) {
      throw new Error(`Project ${projectId} not found`);
    }
    return project;
  }

  async createProject(input: CreateProjectInput): Promise<Project> {
    const seq = ++this.projectSeq;
    const project = makeProject({
      projectId: `proj-${seq}`,
      title: input.title,
      description: input.description ?? '',
      icon: input.icon ?? '',
      status: input.status ?? 'active',
      priority: input.priority ?? 'none',
      leadKind: input.leadKind,
      leadId: input.leadId,
      listSeq: seq,
    });
    this.projects.set(project.projectId, project);
    return project;
  }

  async updateProject(projectId: string, patch: UpdateProjectPatch): Promise<Project> {
    const cur = await this.getProject(projectId);
    const updated: Project = {
      ...cur,
      ...(patch.title !== undefined && { title: patch.title }),
      ...(patch.description !== undefined && { description: patch.description }),
      ...(patch.status !== undefined && { status: patch.status }),
      ...(patch.priority !== undefined && { priority: patch.priority }),
      listSeq: ++this.projectSeq,
    };
    this.projects.set(projectId, updated);
    return updated;
  }

  async archiveProject(projectId: string): Promise<Project> {
    const cur = await this.getProject(projectId);
    const updated: Project = { ...cur, archivedAt: NOW, listSeq: ++this.projectSeq };
    this.projects.set(projectId, updated);
    return updated;
  }

  async restoreProject(projectId: string): Promise<Project> {
    const cur = await this.getProject(projectId);
    const updated: Project = { ...cur, archivedAt: undefined, listSeq: ++this.projectSeq };
    this.projects.set(projectId, updated);
    return updated;
  }

  async deleteProject(projectId: string): Promise<void> {
    this.projects.delete(projectId);
    this.projectSeq++;
  }

  async addProjectResource(
    projectId: string,
    input: ProjectResourceInput,
  ): Promise<ProjectResource> {
    const cur = await this.getProject(projectId);
    const resource: ProjectResource = {
      resourceId: `res-${cur.resources.length + 1}`,
      projectId,
      kind: input.kind ?? 'local_directory',
      path: input.path,
      label: input.label ?? 'repo',
      executionMode: input.executionMode ?? 'worktree',
      position: cur.resources.length,
      createdAt: NOW,
      updatedAt: NOW,
    };
    this.projects.set(projectId, {
      ...cur,
      resources: [...cur.resources, resource],
      listSeq: ++this.projectSeq,
    });
    return resource;
  }

  async updateProjectResource(
    projectId: string,
    resourceId: string,
    patch: ProjectResourcePatch,
  ): Promise<ProjectResource> {
    const cur = await this.getProject(projectId);
    const found = cur.resources.find((item) => item.resourceId === resourceId);
    if (!found) {
      throw new Error('Resource not found');
    }
    const updated: ProjectResource = {
      ...found,
      ...(patch.label !== undefined && { label: patch.label }),
      ...(patch.executionMode !== undefined && { executionMode: patch.executionMode }),
      ...(patch.position !== undefined && { position: patch.position }),
    };
    this.projects.set(projectId, {
      ...cur,
      resources: cur.resources.map((item) => (item.resourceId === resourceId ? updated : item)),
      listSeq: ++this.projectSeq,
    });
    return updated;
  }

  async deleteProjectResource(projectId: string, resourceId: string): Promise<void> {
    const cur = await this.getProject(projectId);
    this.projects.set(projectId, {
      ...cur,
      resources: cur.resources.filter((item) => item.resourceId !== resourceId),
      listSeq: ++this.projectSeq,
    });
  }

  async probeDirectory(path: string): Promise<DirectoryProbe> {
    const isGitRepo = path.includes('git');
    return {
      path,
      isGitRepo,
      gitRoot: isGitRepo ? path : '',
      hasHead: isGitRepo,
      supportsWorktree: isGitRepo,
      recommendedExecutionMode: isGitRepo ? 'worktree' : 'in_place',
    };
  }

  // --- Issues ---

  async listStatuses(): Promise<IssueStatus[]> {
    return [...this.statuses];
  }

  async listIssues(filter: IssueFilter = {}): Promise<IssueListSnapshot> {
    const items = [...this.issues.values()].filter((issue) => {
      if (!filter.includeArchived && issue.archivedAt) {
        return false;
      }
      if (filter.parentIssueId && issue.parentIssueId !== filter.parentIssueId) {
        return false;
      }
      if (filter.afterListSeq && issue.listSeq <= filter.afterListSeq) {
        return false;
      }
      return true;
    });
    return { listSeq: this.issueSeq, issues: items };
  }

  async getIssue(issueId: string): Promise<Issue> {
    const issue = this.issues.get(issueId);
    if (!issue) {
      throw new Error(`Issue ${issueId} not found`);
    }
    return issue;
  }

  async createIssue(input: CreateIssueInput): Promise<Issue> {
    const seq = ++this.issueSeq;
    const issue = makeIssue({
      issueId: `iss-${seq}`,
      number: seq,
      projectId: input.projectId,
      parentIssueId: input.parentIssueId,
      title: input.title,
      description: input.description ?? '',
      status: input.status ?? 'todo',
      priority: input.priority ?? 'none',
      position: input.position ?? seq * 1000,
      assigneeKind: input.assigneeKind,
      assigneeId: input.assigneeId,
      listSeq: seq,
    });
    this.issues.set(issue.issueId, issue);
    return issue;
  }

  async updateIssue(issueId: string, patch: UpdateIssuePatch): Promise<Issue> {
    const cur = await this.getIssue(issueId);
    const updated: Issue = {
      ...cur,
      ...(patch.title !== undefined && { title: patch.title }),
      ...(patch.description !== undefined && { description: patch.description }),
      ...(patch.status !== undefined && { status: patch.status }),
      ...(patch.priority !== undefined && { priority: patch.priority }),
      ...(patch.position !== undefined && { position: patch.position }),
      ...(patch.clearProject && { projectId: undefined }),
      ...(patch.projectId !== undefined && { projectId: patch.projectId }),
      ...(patch.clearAssignee && { assigneeKind: undefined, assigneeId: undefined }),
      ...(patch.assigneeKind !== undefined && { assigneeKind: patch.assigneeKind }),
      ...(patch.assigneeId !== undefined && { assigneeId: patch.assigneeId }),
      ...(patch.pinned !== undefined && { pinnedAt: patch.pinned ? NOW : undefined }),
      revision: cur.revision + 1,
      listSeq: ++this.issueSeq,
    };
    this.issues.set(issueId, updated);
    return updated;
  }

  async moveIssue(
    issueId: string,
    status: string,
    position: number,
    expectedRevision?: number,
  ): Promise<Issue> {
    if (this.moveIssueOverride) {
      return this.moveIssueOverride(issueId, status, position, expectedRevision);
    }
    return this.updateIssue(issueId, { status, position });
  }

  async batchUpdateIssues(input: BatchUpdateIssuesInput): Promise<Issue[]> {
    const out: Issue[] = [];
    for (const id of input.issueIds) {
      out.push(
        await this.updateIssue(id, {
          status: input.status,
          priority: input.priority,
          projectId: input.projectId,
          clearProject: input.clearProject,
          assigneeKind: input.assigneeKind,
          assigneeId: input.assigneeId,
          clearAssignee: input.clearAssignee,
        }),
      );
    }
    return out;
  }

  async archiveIssue(issueId: string): Promise<Issue> {
    const cur = await this.getIssue(issueId);
    const updated: Issue = {
      ...cur,
      archivedAt: NOW,
      revision: cur.revision + 1,
      listSeq: ++this.issueSeq,
    };
    this.issues.set(issueId, updated);
    return updated;
  }

  async restoreIssue(issueId: string): Promise<Issue> {
    const cur = await this.getIssue(issueId);
    const updated: Issue = {
      ...cur,
      archivedAt: undefined,
      revision: cur.revision + 1,
      listSeq: ++this.issueSeq,
    };
    this.issues.set(issueId, updated);
    return updated;
  }

  async deleteIssue(issueId: string): Promise<void> {
    this.issues.delete(issueId);
    this.issueSeq++;
  }

  async getProjectIssueStats(): Promise<ProjectIssueStats[]> {
    return [...this.stats];
  }

  async listLabels(): Promise<IssueLabel[]> {
    return [...this.labels.values()];
  }

  async createLabel(input: CreateLabelInput): Promise<IssueLabel> {
    const label: IssueLabel = {
      labelId: `lbl-${this.labels.size + 1}`,
      projectId: input.projectId,
      name: input.name,
      color: input.color ?? '#6366f1',
      description: input.description ?? '',
      createdAt: NOW,
      updatedAt: NOW,
    };
    this.labels.set(label.labelId, label);
    return label;
  }

  async updateLabel(labelId: string, patch: UpdateLabelPatch): Promise<IssueLabel> {
    const cur = this.labels.get(labelId);
    if (!cur) {
      throw new Error('Label not found');
    }
    const updated: IssueLabel = {
      ...cur,
      ...(patch.name !== undefined && { name: patch.name }),
      ...(patch.color !== undefined && { color: patch.color }),
      ...(patch.description !== undefined && { description: patch.description }),
    };
    this.labels.set(labelId, updated);
    return updated;
  }

  async deleteLabel(labelId: string): Promise<void> {
    this.labels.delete(labelId);
  }

  async setIssueLabels(issueId: string, labelIds: readonly string[]): Promise<Issue> {
    const cur = await this.getIssue(issueId);
    const nextLabels = labelIds
      .map((id) => this.labels.get(id))
      .filter((item): item is IssueLabel => item !== undefined);
    const updated: Issue = { ...cur, labels: nextLabels, listSeq: ++this.issueSeq };
    this.issues.set(issueId, updated);
    return updated;
  }

  // --- Comments & Activities ---

  async listComments(issueId: string): Promise<IssueComment[]> {
    return [...(this.comments.get(issueId) ?? [])];
  }

  async createComment(input: CreateCommentInput): Promise<IssueComment> {
    const list = this.comments.get(input.issueId) ?? [];
    const created = makeComment({
      commentId: `c-${list.length + 1}`,
      issueId: input.issueId,
      parentId: input.parentId,
      content: input.content,
    });
    this.comments.set(input.issueId, [...list, created]);
    return created;
  }

  async updateComment(commentId: string, patch: UpdateCommentPatch): Promise<IssueComment> {
    for (const [issueId, list] of this.comments) {
      const idx = list.findIndex((item) => item.commentId === commentId);
      const existing = idx >= 0 ? list[idx] : undefined;
      if (existing) {
        const updated: IssueComment = {
          ...existing,
          content: patch.content,
          revision: existing.revision + 1,
        };
        const copy = [...list];
        copy[idx] = updated;
        this.comments.set(issueId, copy);
        return updated;
      }
    }
    throw new Error('Comment not found');
  }

  async deleteComment(commentId: string): Promise<void> {
    for (const [issueId, list] of this.comments) {
      this.comments.set(
        issueId,
        list.filter((item) => item.commentId !== commentId),
      );
    }
  }

  async resolveComment(commentId: string, resolved: boolean): Promise<IssueComment> {
    for (const [issueId, list] of this.comments) {
      const idx = list.findIndex((item) => item.commentId === commentId);
      const existing = idx >= 0 ? list[idx] : undefined;
      if (existing) {
        const updated: IssueComment = { ...existing, resolvedAt: resolved ? NOW : undefined };
        const copy = [...list];
        copy[idx] = updated;
        this.comments.set(issueId, copy);
        return updated;
      }
    }
    throw new Error('Comment not found');
  }

  async listActivities(issueId: string): Promise<IssueActivity[]> {
    return [...(this.activities.get(issueId) ?? [])];
  }

  // --- Tasks & Worktree ---

  async listIssueTasks(issueId: string): Promise<IssueTask[]> {
    return [...(this.tasks.get(issueId) ?? [])];
  }

  async getIssueTask(taskId: string): Promise<IssueTask> {
    for (const list of this.tasks.values()) {
      const found = list.find((item) => item.taskId === taskId);
      if (found) {
        return found;
      }
    }
    return makeTask({ taskId });
  }

  async runIssue(issueId: string): Promise<IssueTask> {
    const task = makeTask({ taskId: `task-run-${Date.now()}`, issueId, triggerKind: 'manual' });
    this.tasks.set(issueId, [task, ...(this.tasks.get(issueId) ?? [])]);
    return task;
  }

  async rerunIssue(issueId: string, freshSession = false): Promise<IssueTask> {
    const task = makeTask({
      taskId: `task-rerun-${Date.now()}`,
      issueId,
      triggerKind: 'rerun',
      forceFreshSession: freshSession,
    });
    this.tasks.set(issueId, [task, ...(this.tasks.get(issueId) ?? [])]);
    return task;
  }

  async cancelIssueTask(taskId: string): Promise<IssueTask> {
    const task = await this.getIssueTask(taskId);
    const cancelled: IssueTask = { ...task, status: 'cancelled', endedAt: NOW };
    this.tasks.set(
      task.issueId,
      (this.tasks.get(task.issueId) ?? []).map((item) =>
        item.taskId === taskId ? cancelled : item,
      ),
    );
    return cancelled;
  }

  async listTaskTurns(taskId: string, beforeIndex = 0): Promise<TaskTurnPage> {
    if (beforeIndex > 0) {
      return { turns: this.taskOlderTurns.get(taskId) ?? [], lastSeq: 0, hasOlderTurns: false };
    }
    const turns = (this.taskTurns.get(taskId) ?? []).map((content) => ({
      ...content,
      events: [
        ...content.events,
        ...(this.taskEvents.get(taskId) ?? []).filter(
          (event) => event.turnId === content.turn.turnId,
        ),
      ],
    }));
    const hasOlder = (this.taskOlderTurns.get(taskId)?.length ?? 0) > 0;
    return {
      turns,
      hasOlderTurns: hasOlder,
      lastSeq: this.taskEvents.get(taskId)?.at(-1)?.seq ?? 0,
    };
  }

  async listTaskEvents(taskId: string, afterSeq = 0): Promise<TaskEventPage> {
    const events = (this.taskEvents.get(taskId) ?? []).filter((e) => e.seq > afterSeq);
    const lastSeq = events.at(-1)?.seq ?? afterSeq;
    return { events, lastSeq, hasMore: false };
  }

  async readTaskTurn(taskId: string, turnId: string): Promise<TurnContent> {
    const found = (this.taskTurns.get(taskId) ?? []).find((t) => t.turn.turnId === turnId);
    if (!found) {
      throw new Error('Turn not found');
    }
    return found;
  }

  async readTaskChange(): Promise<FileEdit> {
    return { path: 'daemon/main.go', kind: 'update', diff: '@@ -1 +1 @@\n-a\n+b' };
  }

  async answerIssueInteraction(
    _issueId: string,
    _interactionId: string,
    _answer: Answer,
  ): Promise<void> {}

  async inspectIssueWorktree(issueId: string): Promise<IssueWorktreeStatus> {
    return (
      this.worktrees.get(issueId) ?? {
        exists: false,
        worktreePath: '',
        branchName: '',
        dirtyFiles: 0,
      }
    );
  }

  async removeIssueWorktree(issueId: string): Promise<void> {
    this.worktrees.set(issueId, { exists: false, worktreePath: '', branchName: '', dirtyFiles: 0 });
  }

  // --- Streams ---

  subscribeProjects(receive: (push: ProjectListPush) => void): IDaemonSubscription {
    this.projectListeners.add(receive);
    return {
      ready: Promise.resolve(true),
      dispose: () => this.projectListeners.delete(receive),
    };
  }

  subscribeIssues(receive: (push: IssueListPush) => void): IDaemonSubscription {
    this.issueListeners.add(receive);
    return {
      ready: Promise.resolve(true),
      dispose: () => this.issueListeners.delete(receive),
    };
  }

  subscribeIssue(issueId: string, receive: (push: IssueDetailPush) => void): IDaemonSubscription {
    const set = this.detailListeners.get(issueId) ?? new Set();
    set.add(receive);
    this.detailListeners.set(issueId, set);
    return {
      ready: Promise.resolve(true),
      dispose: () => set.delete(receive),
    };
  }

  subscribeIssueTask(
    taskId: string,
    receive: (push: IssueTaskEventsPush) => void,
  ): IDaemonSubscription {
    const set = this.taskListeners.get(taskId) ?? new Set();
    set.add(receive);
    this.taskListeners.set(taskId, set);
    return {
      ready: Promise.resolve(true),
      dispose: () => set.delete(receive),
    };
  }
}

export class FakeTaskBoardPresentationDataService
  extends Disposable
  implements ITaskBoardPresentationDataService
{
  declare readonly _serviceBrand: undefined;
  prefs: TaskBoardPresentationPreferences = {
    openMode: 'peek',
    workPanelOpen: true,
    collapsedStatuses: [],
    lastReadAtByIssue: {},
  };

  readPreferences(): TaskBoardPresentationPreferences {
    return this.prefs;
  }

  savePreferences(preferences: TaskBoardPresentationPreferences): void {
    this.prefs = preferences;
  }
}

export function createTestTaskBoard() {
  const data = new FakeTaskBoardDataService();
  const presentation = new FakeTaskBoardPresentationDataService();
  const files = new FakeFileDataService();
  const stream = new FakeDaemonStreamService();
  const agents: Agent[] = [];
  const agentData: IAgentDataService = {
    _serviceBrand: undefined,
    listAgents: async () => agents,
    getAgent: async (id) => {
      const found = agents.find((a) => a.agentId === id);
      if (!found) {
        throw new Error('Agent not found');
      }
      return found;
    },
    createAgent: async () => {
      throw new Error('Not implemented');
    },
    updateAgent: async () => {
      throw new Error('Not implemented');
    },
    archiveAgent: async () => {
      throw new Error('Not implemented');
    },
    restoreAgent: async () => {
      throw new Error('Not implemented');
    },
  };
  const hostFiles: IHostFileService = {
    _serviceBrand: undefined,
    chooseDirectory: async () => undefined,
    chooseWorkspaceResource: async () => undefined,
    openDirectoryInEditor: async () => undefined,
    getPathForFile: () => undefined,
  };
  const registry = configureTaskBoardFeature(
    configureSessionBase(
      new ServiceRegistry()
        .registerInstance(ITaskBoardDataService, data)
        .registerInstance(ITaskBoardPresentationDataService, presentation)
        .registerInstance(IAgentDataService, agentData)
        .registerInstance(IFileDataService, files)
        .registerInstance(IHostFileService, hostFiles)
        .registerInstance(IDaemonStreamService, stream),
    ),
  );
  const container = new InstantiationService(registry.makeCollection());
  const service = getService(container, ITaskBoardService);
  return {
    service,
    container,
    agents,
    data,
    presentation,
    hostFiles,
    files,
    stream,
    dispose() {
      container.dispose();
    },
  };
}

export async function flushMicrotasks(): Promise<void> {
  for (let i = 0; i < 10; i++) {
    await Promise.resolve();
  }
}
