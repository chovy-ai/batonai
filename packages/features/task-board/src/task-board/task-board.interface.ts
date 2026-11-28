import { type BrandedService, createServiceId } from '@batonai/bedrock/di';
import type { IDisposable } from '@batonai/bedrock/dispose';
import type {
  Agent,
  Answer,
  BatchUpdateIssuesInput,
  CreateCommentInput,
  CreateIssueInput,
  CreateLabelInput,
  CreateProjectInput,
  DirectoryProbe,
  FileEdit,
  FileRef,
  FileUploadOptions,
  Issue,
  IssueActivity,
  IssueActorKind,
  IssueAssigneeKind,
  IssueComment,
  IssueLabel,
  IssueStatus,
  IssueStatusCategory,
  IssueTask,
  IssueTaskStatus,
  IssueTaskTriggerKind,
  IssueWorktreeStatus,
  PathRef,
  Project,
  ProjectExecutionMode,
  ProjectIssueStats,
  ProjectLeadKind,
  ProjectResource,
  ProjectResourceInput,
  ProjectResourcePatch,
  ProjectStatus,
  TaskBoardOpenMode,
  TaskPriority,
  UpdateCommentPatch,
  UpdateIssuePatch,
  UpdateLabelPatch,
  UpdateProjectPatch,
} from '@batonai/data-service';
import type {
  IInteractionModel,
  IItemModel,
  IMessageModel,
  ITurnModel,
  TurnRow,
} from '@batonai/feature-agent-conversation';

export type {
  Agent,
  Answer,
  BatchUpdateIssuesInput,
  CreateCommentInput,
  CreateIssueInput,
  CreateLabelInput,
  CreateProjectInput,
  DirectoryProbe,
  FileEdit,
  FileRef,
  FileUploadOptions,
  IInteractionModel,
  IItemModel,
  IMessageModel,
  Issue,
  IssueActivity,
  IssueActorKind,
  IssueAssigneeKind,
  IssueComment,
  IssueLabel,
  IssueStatus,
  IssueStatusCategory,
  IssueTask,
  IssueTaskStatus,
  IssueTaskTriggerKind,
  IssueWorktreeStatus,
  ITurnModel,
  PathRef,
  Project,
  ProjectExecutionMode,
  ProjectIssueStats,
  ProjectLeadKind,
  ProjectResource,
  ProjectResourceInput,
  ProjectResourcePatch,
  ProjectStatus,
  TaskBoardOpenMode,
  TaskPriority,
  TurnRow,
  UpdateCommentPatch,
  UpdateIssuePatch,
  UpdateLabelPatch,
  UpdateProjectPatch,
};

export type LoadStatus = 'idle' | 'loading' | 'ready' | 'error';

export interface TaskBoardError {
  readonly code?: number;
  readonly message: string;
  readonly traceId?: string;
}

export type TaskBoardSyncState =
  | { readonly status: 'loading' | 'live' | 'catching_up' }
  | { readonly status: 'error'; readonly error: TaskBoardError };

export type BoardSortBy = 'position' | 'priority' | 'updated_at' | 'created_at';
export type BoardViewPreset = 'all' | 'my_issues' | 'my_agents' | 'unread';
export type BoardViewMode = 'board' | 'list';
export type BoardAssigneeFilter =
  | 'all'
  | 'unassigned'
  | 'agents'
  | `agent:${string}`
  | `user:${string}`;

export interface ChildIssueProgress {
  readonly completed: number;
  readonly total: number;
}

export interface BoardColumn {
  readonly status: IssueStatus;
  readonly issues: readonly Issue[];
  readonly count: number;
  readonly collapsed: boolean;
}

export interface CommentThread {
  readonly root: IssueComment;
  readonly replies: readonly IssueComment[];
}

export interface IProjectCatalogModel {
  readonly projects: ReadonlyMap<string, Project>;
  readonly stats: ReadonlyMap<string, ProjectIssueStats>;
  readonly listSeq: number;
  readonly status: LoadStatus;
  readonly error?: TaskBoardError;
  readonly includeArchived: boolean;
  readonly query: string;
  readonly statusFilter: ProjectStatus | 'all';
  readonly orderedProjects: readonly Project[];
  readonly activeProjects: readonly Project[];
  readonly archivedCount: number;
  readonly filteredProjects: readonly Project[];
}

export interface IBoardModel {
  readonly statuses: readonly IssueStatus[];
  readonly labels: ReadonlyMap<string, IssueLabel>;
  readonly agents: ReadonlyMap<string, Agent>;
  readonly orderedAgents: readonly Agent[];
  readonly issues: ReadonlyMap<string, Issue>;
  readonly listSeq: number;
  readonly status: LoadStatus;
  readonly error?: TaskBoardError;
  readonly projectId: string | 'all';
  readonly viewPreset: BoardViewPreset;
  readonly viewMode: BoardViewMode;
  readonly onlyActiveAgents: boolean;
  readonly openMode: TaskBoardOpenMode;
  readonly workPanelOpen: boolean;
  readonly query: string;
  readonly priorities: ReadonlySet<TaskPriority>;
  readonly assigneeFilter: BoardAssigneeFilter;
  readonly labelIds: ReadonlySet<string>;
  readonly includeArchived: boolean;
  readonly includeSubIssues: boolean;
  readonly sortBy: BoardSortBy;
  readonly collapsedStatuses: ReadonlySet<string>;
  readonly selectedIssueId?: string;
  readonly peekIssueId?: string;
  readonly selectedIds: ReadonlySet<string>;
  readonly movingIds: ReadonlySet<string>;
  readonly visibleStatuses: readonly IssueStatus[];
  readonly availableLabels: readonly IssueLabel[];
  readonly pinnedIssues: readonly Issue[];
  readonly childProgressByIssueId: ReadonlyMap<string, ChildIssueProgress>;
  readonly unreadIssueIds: ReadonlySet<string>;
  readonly unreadCount: number;
  readonly activeAgentCount: number;
  readonly filteredIssues: readonly Issue[];
  readonly filteredOrderedIssues: readonly Issue[];
  /** Visible, sorted issues in the previewed issue's status column. */
  readonly peekIssues: readonly Issue[];
  readonly columns: readonly BoardColumn[];
  readonly totalFilteredCount: number;
  readonly activeFilterCount: number;
}

export interface IIssueDetailModel {
  readonly issueId: string;
  readonly issue?: Issue;
  readonly subIssues: readonly Issue[];
  readonly comments: ReadonlyMap<string, IssueComment>;
  readonly activities: readonly IssueActivity[];
  readonly tasks: readonly IssueTask[];
  /** Chronological execution numbers from the complete newest-first task list, not turn indices. */
  readonly taskRunNumbers: ReadonlyMap<string, number>;
  readonly worktree?: IssueWorktreeStatus;
  readonly worktreeLoading: boolean;
  readonly worktreeRemoving: boolean;
  readonly worktreeOpening: boolean;
  readonly worktreeOpenError?: TaskBoardError;
  readonly status: LoadStatus;
  readonly sync: TaskBoardSyncState;
  readonly error?: TaskBoardError;
  readonly saving: boolean;
  readonly commentSubmitting: boolean;
  readonly uploadingFiles: boolean;
  readonly runningAction: boolean;
  readonly orderedComments: readonly IssueComment[];
  readonly commentThreads: readonly CommentThread[];
  readonly activeTask?: IssueTask;
  readonly latestTask?: IssueTask;
  readonly hasWorktree: boolean;
}

export interface IIssueTaskRunModel {
  readonly taskId: string;
  readonly task?: IssueTask;
  readonly seq: number;
  readonly turnIds: readonly string[];
  /** Latest loaded conversation turn; independent of the number of execution runs. */
  readonly latestTurn?: ITurnModel;
  readonly turns: ReadonlyMap<string, ITurnModel>;
  readonly items: ReadonlyMap<string, IItemModel>;
  readonly messages: ReadonlyMap<string, IMessageModel>;
  readonly interactions: ReadonlyMap<string, IInteractionModel>;
  readonly hasOlderTurns: boolean;
  readonly sync: TaskBoardSyncState;
  readonly error?: TaskBoardError;
  readonly olderError?: TaskBoardError;
  readonly loadingOlder: boolean;
  readonly pendingInteractionIds: readonly string[];
}

/** Uploads may overlap; completed files remain available after closing the create
 * dialog. Failures are exposed here, and clearing aborts pending work. */
export interface IIssueCreateFilesModel {
  readonly files: readonly FileRef[];
  readonly pendingCount: number;
  readonly error?: TaskBoardError;
}

/** Public logic-layer contract for BatonAI's task board, projects, issue detail, and live task runs. */
export interface ITaskBoardService extends BrandedService {
  readonly projects: IProjectCatalogModel;
  readonly board: IBoardModel;
  readonly createFiles: IIssueCreateFilesModel;
  addCreateFiles(files: readonly File[]): void;
  removeCreateFile(fileId: string): void;
  clearCreateFiles(): void;

  start(): void;
  refresh(): Promise<void>;
  describeError(error: unknown): TaskBoardError;

  // --- Projects ---
  setProjectQuery(query: string): void;
  setProjectStatusFilter(status: ProjectStatus | 'all'): void;
  setProjectIncludeArchived(include: boolean): Promise<void>;
  refreshProjectStats(projectIds?: readonly string[]): Promise<void>;
  createProject(input: CreateProjectInput): Promise<Project>;
  updateProject(projectId: string, patch: UpdateProjectPatch): Promise<Project>;
  archiveProject(projectId: string): Promise<Project>;
  restoreProject(projectId: string): Promise<Project>;
  deleteProject(projectId: string): Promise<void>;
  probeDirectory(path: string): Promise<DirectoryProbe>;
  chooseDirectory(): Promise<string | undefined>;
  refreshAgents(): Promise<void>;
  addProjectResource(projectId: string, input: ProjectResourceInput): Promise<ProjectResource>;
  updateProjectResource(
    projectId: string,
    resourceId: string,
    patch: ProjectResourcePatch,
  ): Promise<ProjectResource>;
  deleteProjectResource(projectId: string, resourceId: string): Promise<void>;

  // --- Board filters, selection & CRUD ---
  setBoardProjectScope(projectId: string | 'all'): void;
  setBoardViewPreset(preset: BoardViewPreset): void;
  setBoardViewMode(mode: BoardViewMode): void;
  setBoardOnlyActiveAgents(onlyActive: boolean): void;
  setBoardOpenMode(mode: TaskBoardOpenMode): void;
  setWorkPanelOpen(open: boolean): void;
  toggleWorkPanel(): void;
  setBoardQuery(query: string): void;
  toggleBoardPriority(priority: TaskPriority): void;
  setBoardAssigneeFilter(filter: BoardAssigneeFilter): void;
  toggleBoardLabel(labelId: string): void;
  setBoardIncludeArchived(include: boolean): Promise<void>;
  setBoardIncludeSubIssues(include: boolean): void;
  setBoardSortBy(sortBy: BoardSortBy): void;
  clearBoardFilters(): void;
  toggleColumnCollapsed(statusKey: string): void;
  selectIssue(issueId?: string): void;
  openPeek(issueId: string): void;
  closePeek(): void;
  navigatePeek(direction: 'previous' | 'next' | 'left' | 'right'): void;
  markIssueRead(issueId: string): void;
  isIssueUnread(issueId: string): boolean;
  setIssuePinned(issueId: string, pinned: boolean): Promise<Issue>;
  toggleIssueSelection(issueId: string): void;
  clearIssueSelection(): void;
  createIssue(input: CreateIssueInput): Promise<Issue>;
  updateIssue(issueId: string, patch: UpdateIssuePatch): Promise<Issue>;
  moveIssue(issueId: string, targetStatus: string, targetIndex: number): Promise<Issue>;
  batchUpdateIssues(input: BatchUpdateIssuesInput): Promise<Issue[]>;
  archiveIssue(issueId: string): Promise<Issue>;
  restoreIssue(issueId: string): Promise<Issue>;
  deleteIssue(issueId: string): Promise<void>;

  // --- Labels ---
  createLabel(input: CreateLabelInput): Promise<IssueLabel>;
  updateLabel(labelId: string, patch: UpdateLabelPatch): Promise<IssueLabel>;
  deleteLabel(labelId: string): Promise<void>;
  setIssueLabels(issueId: string, labelIds: readonly string[]): Promise<Issue>;

  // --- Issue Detail (LRU-retained, ref-counted) ---
  openIssue(issueId: string): IDisposable;
  issueDetail(issueId: string): IIssueDetailModel | undefined;
  refreshIssueDetail(issueId: string): Promise<void>;
  createSubIssue(
    parentIssueId: string,
    input: Omit<CreateIssueInput, 'parentIssueId'>,
  ): Promise<Issue>;
  addComment(input: CreateCommentInput): Promise<IssueComment>;
  updateComment(
    issueId: string,
    commentId: string,
    patch: UpdateCommentPatch,
  ): Promise<IssueComment>;
  deleteComment(issueId: string, commentId: string): Promise<void>;
  resolveComment(issueId: string, commentId: string, resolved: boolean): Promise<IssueComment>;
  uploadIssueFile(blob: Blob, options: FileUploadOptions): Promise<FileRef>;
  importIssueFile(path: string): Promise<FileRef>;
  fileUrl(fileId: string): string;
  runIssue(issueId: string): Promise<IssueTask>;
  rerunIssue(issueId: string, freshSession?: boolean): Promise<IssueTask>;
  cancelIssueTask(issueId: string, taskId: string): Promise<IssueTask>;
  answerIssueInteraction(issueId: string, interactionId: string, answer: Answer): Promise<void>;
  inspectIssueWorktree(issueId: string): Promise<IssueWorktreeStatus>;
  removeIssueWorktree(issueId: string): Promise<void>;
  /** Opens the retained issue worktree; progress and failures are reported on its detail model. */
  openIssueWorktree(issueId: string): void;

  // --- Live Task Run Transcripts (ref-counted, reusing agent-conversation projection) ---
  openTaskRun(taskId: string, task?: IssueTask): IDisposable;
  taskRun(taskId: string): IIssueTaskRunModel | undefined;
  loadOlderTaskTurns(taskId: string): Promise<void>;
  retryTaskRun(taskId: string): void;
  readTaskChange(taskId: string, seq: number, index: number): Promise<FileEdit>;
}

export const ITaskBoardService = createServiceId<ITaskBoardService>()('taskBoardService');
